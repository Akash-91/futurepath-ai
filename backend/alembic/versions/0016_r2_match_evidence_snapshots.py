"""Persist matched R1 profile evidence for immutable R2 assessments.

Revision ID: 0016_r2_match_evidence_snapshots
Revises: 0015_r2_assessment_snapshots
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0016_r2_match_evidence_snapshots"
down_revision = "0015_r2_assessment_snapshots"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column(
        "requirement_matches",
        sa.Column(
            "matched_evidence_snapshot",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=True,
        ),
    )
    # Backfill evidence for existing matches where the referenced user skill
    # still exists. Rows whose source skill was already deleted remain NULL;
    # their original match rationale and profile snapshot hash are preserved.
    op.execute(
        """
        UPDATE requirement_matches AS rm
        SET matched_evidence_snapshot = jsonb_build_object(
            'user_skill_id', us.id::text,
            'skill_name', s.name,
            'skill_category', s.category,
            'proficiency_level', us.proficiency_level,
            'years_experience', us.years_experience,
            'last_used_date', us.last_used_date,
            'evidence_notes', us.evidence_notes,
            'source_resume_id', us.source_resume_id::text
        )
        FROM user_skills AS us
        JOIN skills AS s ON s.id = us.skill_id
        WHERE rm.matched_user_skill_id = us.id
        """
    )


def downgrade():
    op.drop_column("requirement_matches", "matched_evidence_snapshot")
