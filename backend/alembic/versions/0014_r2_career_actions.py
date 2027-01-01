"""Add confirmed job requirements and actionable career plans.

Revision ID: 0014_r2_career_actions
Revises: 0013_r2_source_lifecycle
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0014_r2_career_actions"
down_revision = "0013_r2_source_lifecycle"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column(
        "role_sources",
        sa.Column("requirements_confirmed_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_table(
        "career_actions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("assessment_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("gap_assessments.id", ondelete="CASCADE"), nullable=False),
        sa.Column("requirement_match_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("requirement_matches.id", ondelete="SET NULL"), nullable=True),
        sa.Column("action_type", sa.String(length=30), nullable=False),
        sa.Column("skill", sa.String(length=120), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("priority", sa.String(length=20), nullable=False),
        sa.Column("status", sa.String(length=20), server_default="not_started", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_career_actions_assessment", "career_actions", ["assessment_id"])
    op.create_index("ix_career_actions_user_status", "career_actions", ["user_id", "status"])


def downgrade():
    op.drop_index("ix_career_actions_user_status", table_name="career_actions")
    op.drop_index("ix_career_actions_assessment", table_name="career_actions")
    op.drop_table("career_actions")
    op.drop_column("role_sources", "requirements_confirmed_at")
