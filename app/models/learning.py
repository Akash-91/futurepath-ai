import uuid
from datetime import datetime

from sqlalchemy import Boolean, CheckConstraint, DateTime, ForeignKey, Index, Integer, Numeric, String, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class LearningSession(Base):
    """Aggregated per-visit learning telemetry; never stores raw keystrokes or reflection text."""
    __tablename__ = "learning_sessions"
    __table_args__ = (
        UniqueConstraint("user_id", "id", name="uq_learning_sessions_user_id_id"),
        CheckConstraint("active_seconds >= 0", name="ck_learning_sessions_active_seconds"),
        CheckConstraint("progress >= 0 AND progress <= 1", name="ck_learning_sessions_progress"),
        CheckConstraint("interaction_count >= 0", name="ck_learning_sessions_interactions"),
        CheckConstraint("last_heartbeat_seq >= 0", name="ck_learning_sessions_heartbeat_seq"),
        CheckConstraint("reflection_char_count >= 0", name="ck_learning_sessions_reflection_chars"),
        Index("ix_learning_sessions_user_last_seen", "user_id", "last_seen_at"),
        Index("ix_learning_sessions_user_content_last_seen", "user_id", "content_id", "last_seen_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    content_id: Mapped[str] = mapped_column(String(180), nullable=False)
    content_title: Mapped[str] = mapped_column(String(240), nullable=False)
    mode: Mapped[str] = mapped_column(String(20), nullable=False, default="scroll", server_default="scroll")
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    last_seen_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    active_seconds: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    progress: Mapped[float] = mapped_column(Numeric(5, 4), nullable=False, default=0.0, server_default="0")
    interaction_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    last_heartbeat_seq: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    completed: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="false")
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    reflection_char_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
