"""Support explicit cross-resume career fact reconciliation.

Revision ID: 0010_r1_multi_resume_reconciliation
Revises: 0009_r1_evidence_review
"""
from alembic import op
import sqlalchemy as sa

revision = "0010_r1_multi_resume_reconciliation"
down_revision = "0009_r1_evidence_review"
branch_labels = None
depends_on = None

TABLES = ("experiences", "education", "projects", "certifications")


def upgrade():
    for table in TABLES:
        op.add_column(
            table,
            sa.Column("is_superseded", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        )
        op.create_index(
            f"ix_{table}_user_superseded",
            table,
            ["user_id", "is_superseded"],
        )


def downgrade():
    for table in reversed(TABLES):
        op.drop_index(f"ix_{table}_user_superseded", table_name=table)
        op.drop_column(table, "is_superseded")
