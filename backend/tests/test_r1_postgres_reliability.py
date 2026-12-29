"""PostgreSQL-backed reliability tests for the R1 worker/outbox boundary.

These tests run only when R1_INTEGRATION_DATABASE_URL is explicitly configured.
CI runs them after applying Alembic migrations to its disposable PostgreSQL service.
"""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
import os
from uuid import uuid4

import pytest
from sqlalchemy import delete, select, func
from sqlalchemy.orm import sessionmaker
from sqlalchemy import create_engine

from app.education_persistence import ensure_education_persisted
from app.job_claims import claim_processing_job
from app.models.career import Education, ResumeExtraction
from app.models.core import OutboxEvent, ProcessingJob, Resume, User
from app.outbox import enqueue_processing_job


DATABASE_URL = os.getenv("R1_INTEGRATION_DATABASE_URL")
pytestmark = pytest.mark.skipif(not DATABASE_URL, reason="R1_INTEGRATION_DATABASE_URL is not configured")


@pytest.fixture
def postgres():
    engine = create_engine(DATABASE_URL, pool_pre_ping=True)
    factory = sessionmaker(bind=engine, autoflush=False, autocommit=False)
    created = {}
    db = factory()
    try:
        suffix = uuid4().hex
        user = User(
            username=f"r1int_{suffix}",
            email=f"r1int_{suffix}@example.test",
            auth_provider="local",
            auth_subject=f"r1int_{suffix}",
        )
        db.add(user)
        db.flush()
        resume = Resume(
            user_id=user.id,
            original_filename="r1-integration.pdf",
            content_type="application/pdf",
            file_size_bytes=128,
            storage_key=f"r1-integration/{suffix}.pdf",
            checksum_sha256="a" * 64,
        )
        db.add(resume)
        db.flush()
        job = ProcessingJob(
            user_id=user.id,
            resume_id=resume.id,
            job_type="r1_integration",
            status="queued",
        )
        db.add(job)
        db.commit()
        created.update(user_id=user.id, resume_id=resume.id, job_id=job.id)
    except Exception:
        db.rollback()
        db.close()
        engine.dispose()
        raise
    finally:
        db.close()

    try:
        yield factory, created
    finally:
        cleanup = factory()
        try:
            cleanup.execute(
                delete(OutboxEvent).where(
                    OutboxEvent.event_key.like(f"resume.process:{created['job_id']}:%")
                )
            )
            cleanup.execute(delete(ProcessingJob).where(ProcessingJob.id == created["job_id"]))
            cleanup.execute(delete(Resume).where(Resume.id == created["resume_id"]))
            cleanup.execute(delete(User).where(User.id == created["user_id"]))
            cleanup.commit()
        finally:
            cleanup.close()
            engine.dispose()


def test_outbox_enqueue_is_idempotent_for_one_generation(postgres):
    factory, ids = postgres
    db = factory()
    try:
        job = db.get(ProcessingJob, ids["job_id"])
        first = enqueue_processing_job(db, job)
        second = enqueue_processing_job(db, job)
        db.commit()

        assert first.id == second.id
        assert first.event_key == f"resume.process:{job.id}:0"
        assert db.scalar(
            select(func.count()).select_from(OutboxEvent).where(OutboxEvent.event_key == first.event_key)
        ) == 1
    finally:
        db.close()


def test_postgres_atomic_claim_has_exactly_one_winner(postgres):
    factory, ids = postgres

    def attempt(token):
        db = factory()
        try:
            result = claim_processing_job(db, ids["job_id"], token)
            db.commit()
            return result
        finally:
            db.close()

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(attempt, [uuid4(), uuid4()]))

    assert results.count(True) == 1
    assert results.count(False) == 1

    verify = factory()
    try:
        job = verify.get(ProcessingJob, ids["job_id"])
        assert job.status == "running"
        assert job.attempt_count == 1
        assert job.claim_token is not None
        assert job.lease_expires_at is not None
    finally:
        verify.close()


def test_duplicate_worker_delivery_processes_job_once(postgres, monkeypatch):
    from app import tasks

    factory, ids = postgres
    monkeypatch.setattr(tasks, "SessionLocal", factory)
    def fake_process_resume(db, job):
        resume = db.get(Resume, job.resume_id)
        db.add(
            ResumeExtraction(
                resume_id=resume.id,
                run_number=1,
                extractor_version="r1-test",
                status="succeeded",
                extracted_data={"skills": [{"name": "PostgreSQL"}]},
                source_checksum=resume.checksum_sha256,
                completed_at=datetime.now(timezone.utc),
            )
        )

    monkeypatch.setattr(tasks, "process_resume", fake_process_resume)

    first = tasks.process_resume_job.run(str(ids["job_id"]))
    duplicate = tasks.process_resume_job.run(str(ids["job_id"]))

    verify = factory()
    try:
        job = verify.get(ProcessingJob, ids["job_id"])
        assert first["status"] == "succeeded"
        assert duplicate["status"] == "not_claimed"
        assert job.status == "succeeded"
        assert job.attempt_count == 1
        assert job.claim_token is None
        assert job.lease_expires_at is None
        assert verify.scalar(
            select(func.count()).select_from(ResumeExtraction).where(
                ResumeExtraction.resume_id == ids["resume_id"]
            )
        ) == 1
    finally:
        verify.close()


def test_expired_worker_lease_requeues_with_new_dispatch_generation(postgres, monkeypatch):
    from app import tasks

    factory, ids = postgres
    db = factory()
    try:
        job = db.get(ProcessingJob, ids["job_id"])
        job.status = "running"
        job.attempt_count = 1
        job.started_at = datetime.now(timezone.utc) - timedelta(minutes=45)
        job.claim_token = uuid4()
        job.lease_expires_at = datetime.now(timezone.utc) - timedelta(minutes=1)
        db.commit()
    finally:
        db.close()

    monkeypatch.setattr(tasks, "SessionLocal", factory)
    result = tasks.recover_processing_jobs.run()

    verify = factory()
    try:
        job = verify.get(ProcessingJob, ids["job_id"])
        event = verify.scalar(
            select(OutboxEvent).where(
                OutboxEvent.event_key == f"resume.process:{job.id}:1"
            )
        )
        assert result["recovered"] == 1
        assert job.status == "queued"
        assert job.dispatch_generation == 1
        assert job.claim_token is None
        assert event is not None
        assert event.status == "pending"
    finally:
        verify.close()


def test_education_postcondition_does_not_delete_user_managed_facts(postgres):
    factory, ids = postgres
    db = factory()
    try:
        resume = db.get(Resume, ids["resume_id"])
        education = Education(
            user_id=ids["user_id"],
            institution="User-managed university",
            source_resume_id=resume.id,
            is_user_managed=True,
            is_user_confirmed=True,
        )
        db.add(education)
        db.commit()

        count = ensure_education_persisted(
            db,
            resume,
            {"education": [{"institution": "User-managed university"}]},
        )
        db.commit()

        persisted = db.get(Education, education.id)
        assert count == 1
        assert persisted is not None
        assert persisted.is_user_managed is True
        assert persisted.is_user_confirmed is True
    finally:
        db.close()



def test_outbox_publish_failure_remains_pending_with_backoff(postgres, monkeypatch):
    from app import tasks

    factory, ids = postgres
    db = factory()
    try:
        job = db.get(ProcessingJob, ids["job_id"])
        event = enqueue_processing_job(db, job)
        db.commit()
        event_id = event.id
    finally:
        db.close()

    monkeypatch.setattr(tasks, "SessionLocal", factory)

    def fail_publish(*args, **kwargs):
        raise ConnectionError("simulated Redis outage")

    monkeypatch.setattr(tasks.process_resume_job, "apply_async", fail_publish)
    result = tasks.dispatch_outbox.run()

    verify = factory()
    try:
        event = verify.get(OutboxEvent, event_id)
        assert result["dispatched"] == 0
        assert event.status == "pending"
        assert event.attempts == 1
        assert "simulated Redis outage" in event.last_error
        assert event.available_at > datetime.now(timezone.utc)
    finally:
        verify.close()


def test_outbox_publish_success_marks_event_dispatched(postgres, monkeypatch):
    from app import tasks

    factory, ids = postgres
    db = factory()
    try:
        job = db.get(ProcessingJob, ids["job_id"])
        event = enqueue_processing_job(db, job)
        db.commit()
        event_id = event.id
    finally:
        db.close()

    published = []
    monkeypatch.setattr(tasks, "SessionLocal", factory)
    monkeypatch.setattr(
        tasks.process_resume_job,
        "apply_async",
        lambda *args, **kwargs: published.append((args, kwargs)),
    )
    result = tasks.dispatch_outbox.run()

    verify = factory()
    try:
        event = verify.get(OutboxEvent, event_id)
        assert result["dispatched"] == 1
        assert len(published) == 1
        assert event.status == "dispatched"
        assert event.attempts == 1
        assert event.dispatched_at is not None
    finally:
        verify.close()



def test_resume_extraction_snapshot_reconciles_all_resume_scoped_facts(postgres):
    """A profile read can safely backfill missing facts from its own extraction."""
    from app.models.career import CareerProfile, Experience, Project, Certification, UserSkill, Skill
    from app.resume_processing import persist_extraction
    from app.r1_profile import profile_snapshot

    factory, ids = postgres
    db = factory()
    try:
        resume = db.get(Resume, ids["resume_id"])
        extraction_data = {
            "headline": "Platform Engineer",
            "summary": "Builds resilient distributed systems.",
            "current_location": "Warsaw",
            "years_experience": 9,
            "experiences": [{
                "company_name": "Example Corp",
                "job_title": "Senior Engineer",
                "description": "Built cloud-native services.",
                "achievements": ["Reduced deployment time by 40%"],
            }],
            "education": [{
                "institution": "Example University",
                "qualification": "MSc",
                "field_of_study": "Computer Science",
            }],
            "projects": [{
                "name": "Event Platform",
                "description": "Distributed event processing.",
                "technologies": ["Java", "Kafka"],
            }],
            "certifications": [{
                "name": "Cloud Certification",
                "issuing_organization": "Example Cloud",
            }],
            "skills": [{"name": "Kubernetes"}, {"name": "Spring Boot"}],
        }
        db.add(ResumeExtraction(
            resume_id=resume.id,
            run_number=1,
            extractor_version="r1-backfill-test",
            status="succeeded",
            extracted_data=extraction_data,
            source_checksum=resume.checksum_sha256,
            completed_at=datetime.now(timezone.utc),
        ))
        db.flush()

        # Simulate the legacy state: extraction snapshot exists but profile facts do not.
        persist_extraction(db, resume, extraction_data)
        persist_extraction(db, resume, extraction_data)  # reconciliation is idempotent
        db.commit()

        snapshot = profile_snapshot(db, ids["user_id"], resume.id)
        assert snapshot["profile"].headline == "Platform Engineer"
        assert len(snapshot["experiences"]) == 1
        assert len(snapshot["education"]) == 1
        assert len(snapshot["projects"]) == 1
        assert len(snapshot["certifications"]) == 1
        assert {item["name"] for item in snapshot["skills"]} == {"Kubernetes", "Spring Boot"}

        # User-managed edits survive a subsequent reconciliation.
        snapshot["experiences"][0].description = "My corrected description."
        snapshot["experiences"][0].is_user_managed = True
        db.commit()
        persist_extraction(db, resume, extraction_data)
        db.commit()
        refreshed = profile_snapshot(db, ids["user_id"], resume.id)
        assert refreshed["experiences"][0].description == "My corrected description."
    finally:
        db.close()


def test_career_profiles_and_facts_are_isolated_per_resume_and_cascade_on_delete(postgres):
    from app.models.career import CareerProfile, Experience
    from app.r1_profile import profile_snapshot, save_user_corrections, confirm_profile

    factory, ids = postgres
    db = factory()
    try:
        first = db.get(Resume, ids["resume_id"])
        second = Resume(
            user_id=ids["user_id"],
            original_filename="alternate-resume.pdf",
            content_type="application/pdf",
            file_size_bytes=256,
            storage_key=f"r1-integration/{uuid4().hex}.pdf",
            checksum_sha256="b" * 64,
        )
        db.add(second)
        db.flush()

        from app.resume_processing import persist_extraction
        persist_extraction(db, first, {"skills": [{"name": "Kafka"}]})
        persist_extraction(db, second, {"skills": [{"name": "Kafka"}]})

        save_user_corrections(db, ids["user_id"], first.id, {
            "profile": {"headline": "Java Backend Engineer"},
            "experiences": [{
                "company_name": "Company One", "job_title": "Backend Engineer",
                "description": "Built Java services",
            }],
        })
        save_user_corrections(db, ids["user_id"], second.id, {
            "profile": {"headline": "Cloud Architect"},
            "experiences": [{
                "company_name": "Company Two", "job_title": "Cloud Architect",
                "description": "Designed cloud platforms",
            }],
        })
        db.commit()

        first_snapshot = profile_snapshot(db, ids["user_id"], first.id)
        second_snapshot = profile_snapshot(db, ids["user_id"], second.id)
        assert first_snapshot["profile"].headline == "Java Backend Engineer"
        assert second_snapshot["profile"].headline == "Cloud Architect"
        assert [x.company_name for x in first_snapshot["experiences"]] == ["Company One"]
        assert [x.company_name for x in second_snapshot["experiences"]] == ["Company Two"]
        assert [x["name"] for x in first_snapshot["skills"]] == ["Kafka"]
        assert [x["name"] for x in second_snapshot["skills"]] == ["Kafka"]
        assert first_snapshot["skills"][0]["id"] != second_snapshot["skills"][0]["id"]

        confirm_profile(db, ids["user_id"], second.id)
        assert profile_snapshot(db, ids["user_id"], second.id)["profile"].is_user_confirmed is True
        assert profile_snapshot(db, ids["user_id"], first.id)["profile"].is_user_confirmed is False

        second_id = second.id
        db.delete(first)
        db.commit()
        assert db.scalar(select(CareerProfile).where(CareerProfile.resume_id == ids["resume_id"])) is None
        assert db.scalar(select(Experience).where(Experience.source_resume_id == ids["resume_id"])) is None
        assert db.scalar(select(CareerProfile).where(CareerProfile.resume_id == second_id)) is not None
        assert db.scalar(select(Experience).where(Experience.source_resume_id == second_id)) is not None
    finally:
        db.close()
