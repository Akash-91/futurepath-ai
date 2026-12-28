from sqlalchemy import select
from sqlalchemy.orm import Session

from .models.core import OutboxEvent, ProcessingJob


def enqueue_processing_job(db: Session, job: ProcessingJob) -> OutboxEvent:
    """Persist one stable dispatch intent for the current job generation.

    The caller owns the transaction. Repeated calls for the same generation
    return the existing event instead of creating another dispatch intent.
    """
    db.flush()
    generation = int(job.dispatch_generation or 0)
    event_key = f"resume.process:{job.id}:{generation}"
    existing = db.scalar(select(OutboxEvent).where(OutboxEvent.event_key == event_key))
    if existing:
        return existing

    event = OutboxEvent(
        event_type="resume.process",
        event_key=event_key,
        payload={"job_id": str(job.id), "generation": generation},
        status="pending",
        available_at=job.available_at,
    )
    db.add(event)
    db.flush()
    return event
