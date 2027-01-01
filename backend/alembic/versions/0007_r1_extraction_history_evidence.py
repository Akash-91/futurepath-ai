"""Add immutable R1 extraction runs and fact-level evidence ledger.

Revision ID: 0007_r1_extraction_history_evidence
Revises: 0006_merge_r2_resume_library
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0007_r1_extraction_history_evidence"
down_revision = "0006_merge_r2_resume_library"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("resume_extractions", sa.Column("run_number", sa.Integer(), nullable=True))
    op.add_column("resume_extractions", sa.Column("source_checksum", sa.String(64), nullable=True))

    op.execute("""
        WITH numbered AS (
            SELECT id,
                   ROW_NUMBER() OVER (
                       PARTITION BY resume_id
                       ORDER BY created_at, id
                   ) AS run_number
            FROM resume_extractions
        )
        UPDATE resume_extractions AS target
        SET run_number = numbered.run_number
        FROM numbered
        WHERE target.id = numbered.id
    """)
    op.alter_column("resume_extractions", "run_number", nullable=False)
    op.drop_constraint("uq_resume_extractions_resume_version", "resume_extractions", type_="unique")
    op.create_unique_constraint(
        "uq_resume_extractions_resume_run",
        "resume_extractions",
        ["resume_id", "run_number"],
    )
    op.create_check_constraint(
        "ck_resume_extractions_run_number",
        "resume_extractions",
        "run_number > 0",
    )

    op.create_table(
        "career_fact_evidence",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("resume_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("resumes.id", ondelete="CASCADE"), nullable=False),
        sa.Column("extraction_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("resume_extractions.id", ondelete="CASCADE"), nullable=False),
        sa.Column("fact_type", sa.String(30), nullable=False),
        sa.Column("fact_index", sa.Integer(), nullable=False),
        sa.Column("fact_key", sa.String(500), nullable=False),
        sa.Column("fact_entity_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("extracted_fact", postgresql.JSONB(), nullable=False),
        sa.Column("evidence_text", sa.Text(), nullable=True),
        sa.Column("confidence", sa.Numeric(5, 4), nullable=True),
        sa.Column("source_match_status", sa.String(20), nullable=False),
        sa.Column("review_status", sa.String(20), server_default="pending", nullable=False),
        sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("extraction_id", "fact_type", "fact_index", name="uq_career_fact_evidence_run_fact"),
        sa.CheckConstraint("fact_type IN ('experience','education','skill','project','certification')", name="ck_career_fact_evidence_type"),
        sa.CheckConstraint("source_match_status IN ('missing','not_checked','source_match','no_source_match')", name="ck_career_fact_evidence_source_status"),
        sa.CheckConstraint("review_status IN ('pending','accepted','rejected','merged')", name="ck_career_fact_evidence_review_status"),
        sa.CheckConstraint("confidence IS NULL OR confidence BETWEEN 0 AND 1", name="ck_career_fact_evidence_confidence"),
    )
    op.create_index("ix_career_fact_evidence_user_review", "career_fact_evidence", ["user_id", "review_status", "created_at"])
    op.create_index("ix_career_fact_evidence_entity", "career_fact_evidence", ["fact_type", "fact_entity_id"])


def downgrade():
    op.drop_index("ix_career_fact_evidence_entity", table_name="career_fact_evidence")
    op.drop_index("ix_career_fact_evidence_user_review", table_name="career_fact_evidence")
    op.drop_table("career_fact_evidence")
    op.drop_constraint("ck_resume_extractions_run_number", "resume_extractions", type_="check")
    op.drop_constraint("uq_resume_extractions_resume_run", "resume_extractions", type_="unique")
    op.create_unique_constraint(
        "uq_resume_extractions_resume_version",
        "resume_extractions",
        ["resume_id", "extractor_version"],
    )
    op.drop_column("resume_extractions", "source_checksum")
    op.drop_column("resume_extractions", "run_number")
