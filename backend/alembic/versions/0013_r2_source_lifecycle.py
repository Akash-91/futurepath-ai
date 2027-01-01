"""Add safe R2 role and job-description lifecycle metadata.

Revision ID: 0013_r2_source_lifecycle
Revises: 0012_r1_worker_leases
"""
from alembic import op
import sqlalchemy as sa

revision = "0013_r2_source_lifecycle"
down_revision = "0012_r1_worker_leases"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("target_roles", sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("role_sources", sa.Column("original_filename", sa.String(length=255), nullable=True))
    op.add_column("role_sources", sa.Column("content_type", sa.String(length=120), nullable=True))
    op.add_column("role_sources", sa.Column("file_size_bytes", sa.Integer(), nullable=True))
    op.add_column("role_sources", sa.Column("is_active", sa.Boolean(), server_default=sa.true(), nullable=False))
    op.create_index("ix_role_sources_user_active_created", "role_sources", ["user_id", "is_active", "created_at"])


def downgrade():
    op.drop_index("ix_role_sources_user_active_created", table_name="role_sources")
    op.drop_column("role_sources", "is_active")
    op.drop_column("role_sources", "file_size_bytes")
    op.drop_column("role_sources", "content_type")
    op.drop_column("role_sources", "original_filename")
    op.drop_column("target_roles", "deleted_at")
