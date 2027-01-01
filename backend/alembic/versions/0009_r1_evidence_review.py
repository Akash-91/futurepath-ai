"""Add explicit career fact review decisions and typed entity references.

Revision ID: 0009_r1_evidence_review
Revises: 0008_r1_user_managed_facts
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0009_r1_evidence_review"
down_revision = "0008_r1_user_managed_facts"
branch_labels = None
depends_on = None


def upgrade():
    op.drop_constraint(
        "ck_career_fact_evidence_review_status",
        "career_fact_evidence",
        type_="check",
    )
    op.create_check_constraint(
        "ck_career_fact_evidence_review_status",
        "career_fact_evidence",
        "review_status IN ('pending','accepted','rejected','merged','corrected')",
    )
    op.add_column(
        "career_fact_evidence",
        sa.Column("fact_entity_type", sa.String(30), nullable=True),
    )
    op.add_column(
        "career_fact_evidence",
        sa.Column("corrected_fact", postgresql.JSONB(), nullable=True),
    )
    op.add_column(
        "career_fact_evidence",
        sa.Column("review_note", sa.Text(), nullable=True),
    )
    op.add_column(
        "career_fact_evidence",
        sa.Column(
            "reviewed_by",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
    )
    op.create_check_constraint(
        "ck_career_fact_evidence_entity_type",
        "career_fact_evidence",
        "fact_entity_type IS NULL OR fact_entity_type IN "
        "('experience','education','user_skill','project','certification')",
    )


def downgrade():
    op.drop_constraint(
        "ck_career_fact_evidence_entity_type",
        "career_fact_evidence",
        type_="check",
    )
    op.drop_column("career_fact_evidence", "reviewed_by")
    op.drop_column("career_fact_evidence", "review_note")
    op.drop_column("career_fact_evidence", "corrected_fact")
    op.drop_column("career_fact_evidence", "fact_entity_type")
    op.drop_constraint(
        "ck_career_fact_evidence_review_status",
        "career_fact_evidence",
        type_="check",
    )
    op.create_check_constraint(
        "ck_career_fact_evidence_review_status",
        "career_fact_evidence",
        "review_status IN ('pending','accepted','rejected','merged')",
    )
