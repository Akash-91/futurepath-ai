"""Resume Library lifecycle metadata.

Revision ID: 0004_resume_library_lifecycle
Revises: 0003_r1_schema_reconciliation
"""
from alembic import op
import sqlalchemy as sa

revision = "0004_resume_library_lifecycle"
down_revision = "0003_r1_schema_reconciliation"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("resumes", sa.Column("is_primary", sa.Boolean(), nullable=False, server_default=sa.text("false")))
    op.add_column("resumes", sa.Column("is_archived", sa.Boolean(), nullable=False, server_default=sa.text("false")))
    op.create_index(
        "uq_resumes_one_primary_per_user",
        "resumes",
        ["user_id"],
        unique=True,
        postgresql_where=sa.text("is_primary = true"),
    )
    op.create_index("ix_resumes_user_archived_created", "resumes", ["user_id", "is_archived", "created_at"])


def downgrade():
    op.drop_index("ix_resumes_user_archived_created", table_name="resumes")
    op.drop_index("uq_resumes_one_primary_per_user", table_name="resumes")
    op.drop_column("resumes", "is_archived")
    op.drop_column("resumes", "is_primary")
