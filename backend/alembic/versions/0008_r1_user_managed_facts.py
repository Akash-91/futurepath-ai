"""Track user-managed career facts and protect them from re-extraction.

Revision ID: 0008_r1_user_managed_facts
Revises: 0007_r1_extraction_history_evidence
"""
from alembic import op
import sqlalchemy as sa

revision = "0008_r1_user_managed_facts"
down_revision = "0007_r1_extraction_history_evidence"
branch_labels = None
depends_on = None

TABLES = (
    "career_profiles",
    "experiences",
    "education",
    "projects",
    "certifications",
    "user_skills",
)


def upgrade():
    for table in TABLES:
        op.add_column(
            table,
            sa.Column("is_user_managed", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        )


def downgrade():
    for table in reversed(TABLES):
        op.drop_column(table, "is_user_managed")
