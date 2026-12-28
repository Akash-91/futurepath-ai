from datetime import datetime, timedelta, timezone
from uuid import UUID

from sqlalchemy import update
from sqlalchemy.orm import Session

from .models.core import ProcessingJob


def claim_processing_job(
    db: Session,
    job_id: UUID | str,
    claim_token: UUID,
    lease_seconds: int = 1800,
) -> bool:
    """Atomically claim a queued job; only one concurrent delivery can win."""
    now = datetime.now(timezone.utc)
    claimed_id = db.scalar(
        update(ProcessingJob)
        .where(
            ProcessingJob.id == job_id,
            ProcessingJob.status == "queued",
            ProcessingJob.available_at <= now,
        )
        .values(
            status="running",
            attempt_count=ProcessingJob.attempt_count + 1,
            started_at=now,
            claim_token=claim_token,
            lease_expires_at=now + timedelta(seconds=lease_seconds),
        )
        .returning(ProcessingJob.id)
    )
    return claimed_id is not None
