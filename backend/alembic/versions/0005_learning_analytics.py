"""Persist privacy-conscious learning visits and aggregated engagement.

Revision ID: 0005_learning_analytics
Revises: 0004_r2_target_role_gap
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0005_learning_analytics"
down_revision = "0004_r2_target_role_gap"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "learning_sessions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("content_id", sa.String(length=180), nullable=False),
        sa.Column("content_title", sa.String(length=240), nullable=False),
        sa.Column("mode", sa.String(length=20), server_default="scroll", nullable=False),
        sa.Column("started_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("last_seen_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("active_seconds", sa.Integer(), server_default="0", nullable=False),
        sa.Column("progress", sa.Numeric(5, 4), server_default="0", nullable=False),
        sa.Column("interaction_count", sa.Integer(), server_default="0", nullable=False),
        sa.Column("last_heartbeat_seq", sa.Integer(), server_default="0", nullable=False),
        sa.Column("completed", sa.Boolean(), server_default=sa.false(), nullable=False),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("reflection_char_count", sa.Integer(), server_default="0", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("active_seconds >= 0", name="ck_learning_sessions_active_seconds"),
        sa.CheckConstraint("progress >= 0 AND progress <= 1", name="ck_learning_sessions_progress"),
        sa.CheckConstraint("interaction_count >= 0", name="ck_learning_sessions_interactions"),
        sa.CheckConstraint("last_heartbeat_seq >= 0", name="ck_learning_sessions_heartbeat_seq"),
        sa.CheckConstraint("reflection_char_count >= 0", name="ck_learning_sessions_reflection_chars"),
        sa.UniqueConstraint("user_id", "id", name="uq_learning_sessions_user_id_id"),
    )
    op.create_index("ix_learning_sessions_user_last_seen", "learning_sessions", ["user_id", "last_seen_at"])
    op.create_index("ix_learning_sessions_user_content_last_seen", "learning_sessions", ["user_id", "content_id", "last_seen_at"])


def downgrade():
    op.drop_index("ix_learning_sessions_user_content_last_seen", table_name="learning_sessions")
    op.drop_index("ix_learning_sessions_user_last_seen", table_name="learning_sessions")
    op.drop_table("learning_sessions")
