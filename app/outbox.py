from uuid import uuid4

from sqlalchemy.orm import Session

from .models.core import OutboxEvent, ProcessingJob


def enqueue_processing_job(db: Session, job: ProcessingJob) -> OutboxEvent:
    """Persist a dispatch request in the same transaction as its processing job."""
    db.flush()  # Materialize the ProcessingJob UUID before constructing the outbox payload.
    event = OutboxEvent(
        event_type="resume.process",
        event_key=f"resume.process:{job.id}:{uuid4()}",
        payload={"job_id": str(job.id)},
        status="pending",
    )
    db.add(event)
    db.flush()
    return event
