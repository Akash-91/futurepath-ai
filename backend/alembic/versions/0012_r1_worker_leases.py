"""Add worker leases and dispatch generations for R1 recovery.

Revision ID: 0012_r1_worker_leases
Revises: 0011_r1_transactional_outbox
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0012_r1_worker_leases"
down_revision = "0011_r1_transactional_outbox"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column(
        "processing_jobs",
        sa.Column("dispatch_generation", sa.Integer(), nullable=False, server_default="0"),
    )
    op.add_column(
        "processing_jobs",
        sa.Column("claim_token", postgresql.UUID(as_uuid=True), nullable=True),
    )
    op.add_column(
        "processing_jobs",
        sa.Column("lease_expires_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_check_constraint(
        "ck_processing_jobs_dispatch_generation",
        "processing_jobs",
        "dispatch_generation >= 0",
    )
    op.create_index(
        "ix_processing_jobs_status_lease",
        "processing_jobs",
        ["status", "lease_expires_at"],
    )


def downgrade():
    op.drop_index("ix_processing_jobs_status_lease", table_name="processing_jobs")
    op.drop_constraint(
        "ck_processing_jobs_dispatch_generation",
        "processing_jobs",
        type_="check",
    )
    op.drop_column("processing_jobs", "lease_expires_at")
    op.drop_column("processing_jobs", "claim_token")
    op.drop_column("processing_jobs", "dispatch_generation")
