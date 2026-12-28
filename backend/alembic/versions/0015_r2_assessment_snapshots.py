"""Persist immutable requirement snapshots for each R2 assessment.

Revision ID: 0015_r2_assessment_snapshots
Revises: 0014_r2_career_actions
"""
from alembic import op
import sqlalchemy as sa

revision = "0015_r2_assessment_snapshots"
down_revision = "0014_r2_career_actions"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column(
        "gap_assessments",
        sa.Column("requirements_snapshot_hash", sa.String(length=64), nullable=True),
    )
    op.add_column(
        "requirement_matches",
        sa.Column("requirement_text", sa.Text(), nullable=True),
    )
    op.add_column(
        "requirement_matches",
        sa.Column("normalized_skill", sa.String(length=120), nullable=True),
    )
    op.add_column(
        "requirement_matches",
        sa.Column("importance", sa.String(length=20), nullable=True),
    )
    op.execute(
        """
        UPDATE requirement_matches AS match
        SET requirement_text = requirement.requirement_text,
            normalized_skill = requirement.normalized_skill,
            importance = requirement.importance
        FROM role_requirements AS requirement
        WHERE match.requirement_id = requirement.id
        """
    )
    op.alter_column("requirement_matches", "requirement_text", nullable=False)
    op.alter_column("requirement_matches", "importance", nullable=False)


def downgrade():
    op.drop_column("requirement_matches", "importance")
    op.drop_column("requirement_matches", "normalized_skill")
    op.drop_column("requirement_matches", "requirement_text")
    op.drop_column("gap_assessments", "requirements_snapshot_hash")
