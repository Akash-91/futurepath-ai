"""Add isolated companion conversations and messages.

Revision ID: 0018_companion_conversations
Revises: 0017_resume_scoped_career_profiles
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision = "0018_companion_conversations"
down_revision = "0017_resume_scoped_career_profiles"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "companion_conversations",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("title", sa.String(length=120), nullable=False, server_default="New conversation"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
    )
    op.create_index("ix_companion_conversations_user_updated", "companion_conversations", ["user_id", "updated_at"])

    op.create_table(
        "companion_messages",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("conversation_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("role", sa.String(length=20), nullable=False),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False, server_default="completed"),
        sa.Column("sources", postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default=sa.text("'[]'::jsonb")),
        sa.Column("model", sa.String(length=120), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("role IN ('user','assistant')", name="ck_companion_messages_role"),
        sa.CheckConstraint("status IN ('completed','failed')", name="ck_companion_messages_status"),
        sa.ForeignKeyConstraint(["conversation_id"], ["companion_conversations.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
    )
    op.create_index("ix_companion_messages_conversation_created", "companion_messages", ["conversation_id", "created_at"])
    op.create_index("ix_companion_messages_user_created", "companion_messages", ["user_id", "created_at"])


def downgrade():
    op.drop_index("ix_companion_messages_user_created", table_name="companion_messages")
    op.drop_index("ix_companion_messages_conversation_created", table_name="companion_messages")
    op.drop_table("companion_messages")
    op.drop_index("ix_companion_conversations_user_updated", table_name="companion_conversations")
    op.drop_table("companion_conversations")
