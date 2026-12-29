"""Make R1 career profiles independent per resume.

Revision ID: 0017_resume_scoped_career_profiles
Revises: 0016_r2_match_evidence_snapshots
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0017_resume_scoped_career_profiles"
down_revision = "0016_r2_match_evidence_snapshots"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("career_profiles", sa.Column("resume_id", postgresql.UUID(as_uuid=True), nullable=True))
    op.create_foreign_key("fk_career_profiles_resume_id_resumes", "career_profiles", "resumes", ["resume_id"], ["id"], ondelete="CASCADE")
    # Keep legacy profile and unscoped facts with the current primary resume.
    op.execute("""
        UPDATE career_profiles cp SET resume_id = r.id
        FROM resumes r WHERE r.user_id = cp.user_id
          AND r.is_primary IS TRUE AND r.is_archived IS FALSE
    """)
    for table, alias in (("experiences", "e"), ("education", "e"), ("projects", "p"), ("certifications", "c"), ("user_skills", "us")):
        op.execute(f"""
            UPDATE {table} AS {alias} SET source_resume_id = r.id
            FROM resumes r
            WHERE {alias}.user_id = r.user_id
              AND {alias}.source_resume_id IS NULL
              AND r.is_primary IS TRUE AND r.is_archived IS FALSE
        """)
    op.drop_constraint("uq_career_profiles_user_id", "career_profiles", type_="unique")
    op.create_unique_constraint("uq_career_profiles_user_resume", "career_profiles", ["user_id", "resume_id"])
    op.execute("""
        INSERT INTO career_profiles (
            id, user_id, resume_id, headline, professional_summary,
            current_location, years_experience, is_user_confirmed,
            is_user_managed, created_at, updated_at
        )
        SELECT
            gen_random_uuid(), r.user_id, r.id,
            NULLIF(e.extracted_data->>'headline', ''),
            NULLIF(e.extracted_data->>'summary', ''),
            NULLIF(e.extracted_data->>'current_location', ''),
            CASE
                WHEN e.extracted_data->>'years_experience' ~ '^[0-9]+(\\.[0-9]+)?
    op.drop_constraint("uq_user_skills_user_skill", "user_skills", type_="unique")
    op.create_unique_constraint("uq_user_skills_user_skill_resume", "user_skills", ["user_id", "skill_id", "source_resume_id"])
    # Career facts belong to their source resume. Physical resume deletion must
    # remove those facts instead of leaving orphaned, unscoped profile content.
    for table in ("experiences", "education", "projects", "certifications", "user_skills"):
        constraint = f"{table}_source_resume_id_fkey"
        op.drop_constraint(constraint, table, type_="foreignkey")
        op.create_foreign_key(
            f"fk_{table}_source_resume_id_resumes",
            table, "resumes", ["source_resume_id"], ["id"], ondelete="CASCADE",
        )


def downgrade():
    op.execute("""
        DO $$ BEGIN
            IF EXISTS (SELECT user_id FROM career_profiles GROUP BY user_id HAVING COUNT(*) > 1) THEN
                RAISE EXCEPTION 'Cannot downgrade: multiple resume-scoped career profiles exist';
            END IF;
        END $$;
    """)
    op.drop_constraint("uq_user_skills_user_skill_resume", "user_skills", type_="unique")
    op.create_unique_constraint("uq_user_skills_user_skill", "user_skills", ["user_id", "skill_id"])
    op.drop_index("ix_career_profiles_resume_id", table_name="career_profiles")
    op.drop_constraint("uq_career_profiles_user_resume", "career_profiles", type_="unique")
    op.create_unique_constraint("uq_career_profiles_user_id", "career_profiles", ["user_id"])
    op.drop_constraint("fk_career_profiles_resume_id_resumes", "career_profiles", type_="foreignkey")
    op.drop_column("career_profiles", "resume_id")

                THEN (e.extracted_data->>'years_experience')::numeric(4,1)
                ELSE NULL
            END,
            FALSE, FALSE, now(), now()
        FROM resumes r
        JOIN LATERAL (
            SELECT re.extracted_data
            FROM resume_extractions re
            WHERE re.resume_id = r.id AND re.status = 'succeeded'
            ORDER BY re.run_number DESC
            LIMIT 1
        ) e ON TRUE
        WHERE NOT EXISTS (
            SELECT 1 FROM career_profiles cp
            WHERE cp.user_id = r.user_id AND cp.resume_id = r.id
        )
    """)
    op.create_index("ix_career_profiles_resume_id", "career_profiles", ["resume_id"])
    op.drop_constraint("uq_user_skills_user_skill", "user_skills", type_="unique")
    op.create_unique_constraint("uq_user_skills_user_skill_resume", "user_skills", ["user_id", "skill_id", "source_resume_id"])
    # Career facts belong to their source resume. Physical resume deletion must
    # remove those facts instead of leaving orphaned, unscoped profile content.
    for table in ("experiences", "education", "projects", "certifications", "user_skills"):
        constraint = f"{table}_source_resume_id_fkey"
        op.drop_constraint(constraint, table, type_="foreignkey")
        op.create_foreign_key(
            f"fk_{table}_source_resume_id_resumes",
            table, "resumes", ["source_resume_id"], ["id"], ondelete="CASCADE",
        )


def downgrade():
    op.execute("""
        DO $$ BEGIN
            IF EXISTS (SELECT user_id FROM career_profiles GROUP BY user_id HAVING COUNT(*) > 1) THEN
                RAISE EXCEPTION 'Cannot downgrade: multiple resume-scoped career profiles exist';
            END IF;
        END $$;
    """)
    op.drop_constraint("uq_user_skills_user_skill_resume", "user_skills", type_="unique")
    op.create_unique_constraint("uq_user_skills_user_skill", "user_skills", ["user_id", "skill_id"])
    op.drop_index("ix_career_profiles_resume_id", table_name="career_profiles")
    op.drop_constraint("uq_career_profiles_user_resume", "career_profiles", type_="unique")
    op.create_unique_constraint("uq_career_profiles_user_id", "career_profiles", ["user_id"])
    op.drop_constraint("fk_career_profiles_resume_id_resumes", "career_profiles", type_="foreignkey")
    op.drop_column("career_profiles", "resume_id")
