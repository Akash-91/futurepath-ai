from datetime import datetime, timezone, timedelta
from uuid import uuid4

from sqlalchemy import select, or_

from .celery_app import celery_app
from .db.session import SessionLocal
from .education_persistence import ensure_education_persisted
from .education_recovery import recover_education_from_text
from .job_claims import claim_processing_job
from .models.core import OutboxEvent, ProcessingJob, Resume
from .outbox import enqueue_processing_job
from .models.career import CareerProfile, Certification, Education, Experience, Project, ResumeExtraction, UserSkill
from .resume_processing import create_extraction_run, deterministic_extract, llm_extract, process_resume, persist_extraction
from .document_ingestion import extract_document_text
from .storage import resume_storage


@celery_app.task(name="app.tasks.process_resume_job")
def process_resume_job(job_id: str):
    """Process a job with an atomic claim and a database-fenced execution lease."""
    db = SessionLocal()
    claim_token = uuid4()
    try:
        if not claim_processing_job(db, job_id, claim_token):
            db.rollback()
            return {"status": "not_claimed", "job_id": str(job_id)}
        db.commit()

        # Keep this row lock for the complete extraction transaction. A recovery
        # scan cannot re-queue a worker that is still making progress.
        job = db.scalar(
            select(ProcessingJob)
            .where(ProcessingJob.id == job_id, ProcessingJob.claim_token == claim_token)
            .with_for_update()
        )
        if not job:
            db.rollback()
            return {"status": "lease_lost", "job_id": str(job_id)}

        try:
            resume = db.get(Resume, job.resume_id) if job.resume_id else None
            profile = db.scalar(select(CareerProfile).where(CareerProfile.user_id == job.user_id))
            confirmed_profile_has_content = bool(
                profile
                and profile.is_user_confirmed
                and (
                    profile.headline
                    or profile.professional_summary
                    or profile.current_location
                    or db.scalar(select(Experience.id).where(Experience.user_id == job.user_id).limit(1))
                    or db.scalar(select(Education.id).where(Education.user_id == job.user_id).limit(1))
                    or db.scalar(select(Project.id).where(Project.user_id == job.user_id).limit(1))
                    or db.scalar(select(Certification.id).where(Certification.user_id == job.user_id).limit(1))
                    or db.scalar(select(UserSkill.id).where(UserSkill.user_id == job.user_id).limit(1))
                )
            )
            if confirmed_profile_has_content and resume:
                # A confirmed profile is user-owned. Keep a new extraction run
                # for review without silently overwriting accepted profile facts.
                content = resume_storage.read(resume.storage_key)
                text = extract_document_text(content, resume.original_filename, resume.content_type)
                data = llm_extract(text)
                if not isinstance(data, dict):
                    raise ValueError("Resume extractor returned an invalid result")
                extraction = create_extraction_run(db, resume, data)
                extraction.extracted_data = data
                extraction.status = "succeeded"
                extraction.completed_at = datetime.now(timezone.utc)
                extraction.error_code = None
                extraction.error_message = None
            else:
                process_resume(db, job)
                resume = db.get(Resume, job.resume_id) if job.resume_id else None
                if resume:
                    extraction = db.scalar(
                        select(ResumeExtraction)
                        .where(ResumeExtraction.resume_id == resume.id)
                        .order_by(ResumeExtraction.run_number.desc())
                        .limit(1)
                    )
                    if extraction and extraction.extracted_data:
                        ensure_education_persisted(db, resume, extraction.extracted_data)

            job.status = "succeeded"
            job.finished_at = datetime.now(timezone.utc)
            job.error_code = None
            job.error_message = None
            job.claim_token = None
            job.lease_expires_at = None
            db.commit()
            return {"status": "succeeded", "job_id": str(job_id)}

        except Exception as exc:
            db.rollback()

            # Keep the existing deterministic education-recovery path, but run
            # it under the same claim token and transaction fence.
            if isinstance(exc, ValueError) and str(exc).startswith("R1 education item could not be normalized"):
                try:
                    job = db.scalar(
                        select(ProcessingJob)
                        .where(ProcessingJob.id == job_id, ProcessingJob.claim_token == claim_token)
                        .with_for_update()
                    )
                    resume = db.get(Resume, job.resume_id) if job and job.resume_id else None
                    profile = db.scalar(select(CareerProfile).where(CareerProfile.user_id == job.user_id)) if job else None
                    if resume and not (profile and profile.is_user_confirmed):
                        content = resume_storage.read(resume.storage_key)
                        text = extract_document_text(content, resume.original_filename, resume.content_type)
                        recovered_education = recover_education_from_text(text)
                        if not recovered_education:
                            recovered_education = deterministic_extract(text).get("education", [])
                        if recovered_education:
                            extraction_data = llm_extract(text)
                            if not isinstance(extraction_data, dict):
                                extraction_data = deterministic_extract(text)
                            extraction_data["education"] = recovered_education
                            persist_extraction(db, resume, extraction_data)
                            extraction = create_extraction_run(db, resume, extraction_data)
                            extraction.extracted_data = extraction_data
                            extraction.status = "succeeded"
                            extraction.completed_at = datetime.now(timezone.utc)
                            extraction.error_code = None
                            extraction.error_message = None
                            job.status = "succeeded"
                            job.finished_at = datetime.now(timezone.utc)
                            job.error_code = None
                            job.error_message = None
                            job.claim_token = None
                            job.lease_expires_at = None
                            db.commit()
                            return {"status": "succeeded", "job_id": str(job_id), "recovered_education": True}
                except Exception:
                    db.rollback()

            db.rollback()
            job = db.scalar(
                select(ProcessingJob)
                .where(ProcessingJob.id == job_id, ProcessingJob.claim_token == claim_token)
                .with_for_update()
            )
            if not job:
                return {"status": "lease_lost", "job_id": str(job_id)}

            now = datetime.now(timezone.utc)
            job.error_code = "PROCESSING_FAILED"
            job.error_message = str(exc)[:500]
            job.claim_token = None
            job.lease_expires_at = None
            if job.attempt_count < job.max_attempts:
                job.status = "queued"
                job.started_at = None
                job.available_at = now + timedelta(
                    seconds=min(60 * (2 ** max(job.attempt_count - 1, 0)), 900)
                )
                job.dispatch_generation += 1
                enqueue_processing_job(db, job)
            else:
                job.status = "failed"
                job.finished_at = now
            db.commit()
            return {"status": job.status, "job_id": str(job_id), "error_code": job.error_code}
    finally:
        db.close()


@celery_app.task(name="app.tasks.dispatch_outbox")
def dispatch_outbox():
    """Publish pending outbox events; duplicate delivery is fenced by job claim."""
    db = SessionLocal()
    dispatched = 0
    try:
        now = datetime.now(timezone.utc)
        events = db.scalars(
            select(OutboxEvent)
            .where(OutboxEvent.status == "pending", OutboxEvent.available_at <= now)
            .order_by(OutboxEvent.created_at)
            .limit(50)
            .with_for_update(skip_locked=True)
        ).all()
        for event in events:
            try:
                job_id = event.payload.get("job_id")
                if not job_id:
                    raise ValueError("Outbox event is missing job_id")
                # A repeated publish is possible if Redis accepts the message
                # and the DB commit later fails. The consumer claim is idempotent.
                process_resume_job.apply_async(args=[job_id], task_id=str(event.id))
                event.status = "dispatched"
                event.dispatched_at = datetime.now(timezone.utc)
                event.attempts += 1
                event.last_error = None
                dispatched += 1
            except Exception as exc:
                event.attempts += 1
                event.last_error = str(exc)[:1000]
                event.available_at = datetime.now(timezone.utc) + timedelta(
                    seconds=min(15 * (2 ** min(event.attempts - 1, 8)), 3600)
                )
        db.commit()
        return {"dispatched": dispatched}
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


@celery_app.task(name="app.tasks.recover_processing_jobs")
def recover_processing_jobs():
    """Recover expired worker leases and queued jobs with lost broker delivery."""
    db = SessionLocal()
    recovered = 0
    try:
        now = datetime.now(timezone.utc)
        stale_running_before = now - timedelta(minutes=30)
        stale_queued_before = now - timedelta(minutes=5)

        stale_running = db.scalars(
            select(ProcessingJob)
            .where(
                ProcessingJob.status == "running",
                or_(
                    ProcessingJob.lease_expires_at <= now,
                    (ProcessingJob.lease_expires_at.is_(None) & (ProcessingJob.started_at <= stale_running_before)),
                ),
            )
            .with_for_update(skip_locked=True)
        ).all()
        for job in stale_running:
            job.claim_token = None
            job.lease_expires_at = None
            if job.attempt_count < job.max_attempts:
                job.status = "queued"
                job.started_at = None
                job.available_at = now
                job.error_code = "WORKER_LEASE_EXPIRED"
                job.error_message = "Worker lease expired; job re-queued."
                job.dispatch_generation += 1
                enqueue_processing_job(db, job)
            else:
                job.status = "failed"
                job.finished_at = now
                job.error_code = "WORKER_LEASE_EXPIRED"
                job.error_message = "Maximum attempts reached after worker lease expiry."
            recovered += 1

        stale_queued = db.scalars(
            select(ProcessingJob)
            .where(
                ProcessingJob.status == "queued",
                ProcessingJob.available_at <= stale_queued_before,
            )
            .with_for_update(skip_locked=True)
        ).all()
        for job in stale_queued:
            event_key = f"resume.process:{job.id}:{int(job.dispatch_generation or 0)}"
            event = db.scalar(select(OutboxEvent).where(OutboxEvent.event_key == event_key))
            if event is None:
                enqueue_processing_job(db, job)
                recovered += 1
            elif (
                event.status == "dispatched"
                and event.dispatched_at is not None
                and event.dispatched_at <= stale_queued_before
            ):
                job.dispatch_generation += 1
                enqueue_processing_job(db, job)
                recovered += 1

        db.commit()
        return {"recovered": recovered}
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()
