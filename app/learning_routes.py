from datetime import datetime, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .db import get_db
from .models.learning import LearningSession
from .models.core import User
from .r1_routes import current_user

router = APIRouter(prefix="/learning", tags=["learning-analytics"])
MAX_HEARTBEAT_DELTA_SECONDS = 30


class SessionStart(BaseModel):
    session_id: UUID
    content_id: str = Field(min_length=1, max_length=180, pattern=r"^[a-zA-Z0-9._:-]+$")
    content_title: str = Field(min_length=1, max_length=240)
    mode: str = Field(default="scroll", pattern=r"^(scroll|book)$")


class SessionHeartbeat(BaseModel):
    sequence: int = Field(ge=1)
    active_seconds_delta: int = Field(ge=0, le=MAX_HEARTBEAT_DELTA_SECONDS)
    progress: float = Field(ge=0, le=1)
    interaction_count: int = Field(ge=0, le=100000)


class SessionCompletion(BaseModel):
    reflection_char_count: int = Field(ge=55, le=10000)
    self_checked: bool


def _owned_session(db: Session, user: User, session_id: UUID) -> LearningSession:
    row = db.scalar(select(LearningSession).where(
        LearningSession.id == session_id, LearningSession.user_id == user.id
    ).with_for_update())
    if not row:
        raise HTTPException(status_code=404, detail="Learning session not found.")
    return row


@router.post("/sessions/start", status_code=201)
def start_session(payload: SessionStart, request: Request, db: Session = Depends(get_db)):
    user = current_user(request, db)
    row = db.get(LearningSession, payload.session_id)
    if row:
        if row.user_id != user.id or row.content_id != payload.content_id:
            raise HTTPException(status_code=409, detail="Session identifier is already in use.")
        row.last_seen_at = datetime.now(timezone.utc)
        db.commit()
        return {"session_id": str(row.id), "created": False}
    row = LearningSession(
        id=payload.session_id, user_id=user.id, content_id=payload.content_id,
        content_title=payload.content_title.strip(), mode=payload.mode,
    )
    db.add(row)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        existing = db.get(LearningSession, payload.session_id)
        if existing and existing.user_id == user.id and existing.content_id == payload.content_id:
            return {"session_id": str(existing.id), "created": False}
        raise HTTPException(status_code=409, detail="Session identifier is already in use.")
    return {"session_id": str(row.id), "created": True}


@router.post("/sessions/{session_id}/heartbeat")
def heartbeat(session_id: UUID, payload: SessionHeartbeat, request: Request, db: Session = Depends(get_db)):
    user = current_user(request, db)
    row = _owned_session(db, user, session_id)
    # Sequence makes retries idempotent. A single report can add at most 30 seconds.
    if payload.sequence > row.last_heartbeat_seq and not row.completed:
        now = datetime.now(timezone.utc)
        elapsed_since_last = max(0, int((now - row.last_seen_at).total_seconds()))
        server_allowance = min(MAX_HEARTBEAT_DELTA_SECONDS, elapsed_since_last + 3)
        row.active_seconds += min(payload.active_seconds_delta, server_allowance)
        row.progress = max(float(row.progress), payload.progress)
        row.interaction_count = max(row.interaction_count, payload.interaction_count)
        row.last_heartbeat_seq = payload.sequence
        row.last_seen_at = now
        db.commit()
    return {"accepted_sequence": row.last_heartbeat_seq, "active_seconds": row.active_seconds,
            "progress": float(row.progress), "completed": row.completed}


@router.post("/sessions/{session_id}/complete")
def complete_session(session_id: UUID, payload: SessionCompletion, request: Request, db: Session = Depends(get_db)):
    user = current_user(request, db)
    row = _owned_session(db, user, session_id)
    if not payload.self_checked:
        raise HTTPException(status_code=422, detail="A learner self-check is required.")
    if row.active_seconds < 30 or float(row.progress) < 0.70:
        raise HTTPException(status_code=409, detail="The minimum engagement threshold has not been reached.")
    if not row.completed:
        row.completed = True
        row.completed_at = datetime.now(timezone.utc)
        row.reflection_char_count = payload.reflection_char_count
        row.last_seen_at = datetime.now(timezone.utc)
        db.commit()
    return {"completed": row.completed, "completed_at": row.completed_at.isoformat(),
            "active_seconds": row.active_seconds, "progress": float(row.progress)}


@router.get("/analytics/me")
def my_learning_analytics(request: Request, db: Session = Depends(get_db)):
    user = current_user(request, db)
    totals = db.execute(select(
        func.count(LearningSession.id),
        func.coalesce(func.sum(LearningSession.active_seconds), 0),
        func.count(LearningSession.id).filter(LearningSession.completed.is_(True)),
        func.count(func.distinct(LearningSession.content_id)),
        func.avg(LearningSession.active_seconds),
        func.percentile_cont(0.5).within_group(LearningSession.active_seconds),
    ).where(LearningSession.user_id == user.id)).one()
    rows = db.execute(select(
        LearningSession.content_id, func.max(LearningSession.content_title),
        func.count(LearningSession.id), func.coalesce(func.sum(LearningSession.active_seconds), 0),
        func.avg(LearningSession.active_seconds),
        func.percentile_cont(0.5).within_group(LearningSession.active_seconds),
        func.count(LearningSession.id).filter(LearningSession.completed.is_(True)),
        func.max(LearningSession.last_seen_at),
    ).where(LearningSession.user_id == user.id).group_by(LearningSession.content_id)
      .order_by(func.max(LearningSession.last_seen_at).desc()).limit(50)).all()
    return {
        "summary": {
            "views": int(totals[0] or 0), "active_seconds": int(totals[1] or 0),
            "completed_sessions": int(totals[2] or 0), "unique_topics": int(totals[3] or 0),
            "average_seconds_per_view": round(float(totals[4] or 0), 1),
            "median_seconds_per_view": round(float(totals[5] or 0), 1),
        },
        "topics": [{
            "content_id": r[0], "title": r[1], "views": int(r[2]),
            "active_seconds": int(r[3]), "average_seconds_per_view": round(float(r[4] or 0), 1),
            "median_seconds_per_view": round(float(r[5] or 0), 1),
            "completed_sessions": int(r[6]), "last_viewed_at": r[7].isoformat() if r[7] else None,
        } for r in rows],
    }
