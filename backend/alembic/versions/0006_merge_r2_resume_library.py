"""Merge the R2 and Resume Library migration branches.

Revision ID: 0006_merge_r2_resume_library
Revises: 0005_learning_analytics, 0004_resume_library_lifecycle
"""

revision = "0006_merge_r2_resume_library"
down_revision = ("0005_learning_analytics", "0004_resume_library_lifecycle")
branch_labels = None
depends_on = None


def upgrade():
    # Merge-only revision: both parent branches contain their own schema changes.
    pass


def downgrade():
    # No schema changes are introduced by this merge revision.
    pass
