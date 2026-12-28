from datetime import datetime, timezone, timedelta

from sqlalchemy import select, or_

from .celery_app import celery_app
from .db.session import SessionLocal
from .education_persistence import ensure_education_persisted
from .education_recovery import recover_education_from_text
from .models.core import OutboxEvent, ProcessingJob, Resume
from .outbox import enqueue_processing_job
from .models.career import CareerProfile, Certification, Education, Experience, Project, ResumeExtraction, UserSkill
from .resume_processing import create_extraction_run, deterministic_extract, llm_extract, process_resume, persist_extraction
from .document_ingestion import extract_document_text
from .storage import resume_storage


@celery_app.task(bind=True, name="app.tasks.process_resume_job")
def process_resume_job(self, job_id: str):
    db = SessionLocal()
    try:
        job = db.scalar(select(ProcessingJob).where(ProcessingJob.id == job_id).with_for_update())
        if not job or job.status in {"succeeded", "cancelled", "running"}:
            return
        job.status = "running"
        job.attempt_count += 1
        job.started_at = datetime.now(timezone.utc)
        db.commit()
        try:
            # A confirmed profile is user-owned. New resume submissions still
            # get a fresh extraction/evidence record, but must not overwrite
            # anything the user has already confirmed.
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
                # Preserve a populated, user-confirmed profile. The extraction is
                # retained for later review/import rather than silently replacing
                # user-approved facts.
                content = resume_storage.read(resume.storage_key)
                text = extract_document_text(content, resume.original_filename, resume.content_type)
                data = llm_extract(text)
                extraction = create_extraction_run(db, resume, data)
                extraction.extracted_data = data
                extraction.status = "succeeded"
                extraction.completed_at = datetime.now(timezone.utc)
                extraction.error_code = None
                extraction.error_message = None
            else:
                process_resume(db, job)

                # R1 postcondition: if extraction contains education, at least one
                # corresponding education row must exist before the job succeeds.
                resume = db.get(Resume, job.resume_id) if job.resume_id else None
                if resume:
                    extraction = db.scalar(
                        select(ResumeExtraction).where(
                            ResumeExtraction.resume_id == resume.id,
                        ).order_by(ResumeExtraction.run_number.desc()).limit(1)
                    )
                    if extraction and extraction.extracted_data:
                        ensure_education_persisted(db, resume, extraction.extracted_data)

            job.status = "succeeded"
            job.finished_at = datetime.now(timezone.utc)
            job.error_code = None
            job.error_message = None
            db.commit()
        except Exception as exc:
            db.rollback()

            # Recover malformed education from the same stored PDF rather than
            # burning Celery retries on a deterministic provider-shape problem.
            if isinstance(exc, ValueError) and str(exc).startswith("R1 education item could not be normalized"):
                try:
                    job = db.get(ProcessingJob, job.id)
                    resume = db.get(Resume, job.resume_id) if job.resume_id else None
                    profile = db.scalar(select(CareerProfile).where(CareerProfile.user_id == job.user_id))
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
                            db.commit()
                            return
                except Exception:
                    db.rollback()

            job = db.get(ProcessingJob, job.id)
            job.error_code = "PROCESSING_FAILED"
            job.error_message = str(exc)[:500]
            if job.attempt_count < job.max_attempts:
                job.status = "queued"
                db.commit()
                raise self.retry(exc=exc, countdown=min(60 * (2 ** (job.attempt_count - 1)), 900))
            job.status = "failed"
            job.finished_at = datetime.now(timezone.utc)
            db.commit()
            raise
    finally:
        db.close()



@celery_app.task(name="app.tasks.dispatch_outbox")
def dispatch_outbox():
    """Publish pending outbox events; duplicate publication is safe at the job claim boundary."""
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
    """Recover jobs stranded by worker death or a lost broker delivery."""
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
                ProcessingJob.started_at < stale_running_before,
            )
            .with_for_update(skip_locked=True)
        ).all()
        for job in stale_running:
            if job.attempt_count < job.max_attempts:
                job.status = "queued"
                job.started_at = None
                job.available_at = now
                job.error_code = "WORKER_LEASE_EXPIRED"
                job.error_message = "Worker did not complete within the recovery window; job re-queued."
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
                ProcessingJob.created_at < stale_queued_before,
            )
            .with_for_update(skip_locked=True)
        ).all()
        for job in stale_queued:
            recent_event = db.scalar(
                select(OutboxEvent.id).where(
                    OutboxEvent.event_key.like(f"resume.process:{job.id}:%"),
                    or_(
                        OutboxEvent.status == "pending",
                        OutboxEvent.dispatched_at >= now - timedelta(minutes=5),
                    ),
                ).limit(1)
            )
            if not recent_event:
                enqueue_processing_job(db, job)
                recovered += 1
        db.commit()
        return {"recovered": recovered}
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()
