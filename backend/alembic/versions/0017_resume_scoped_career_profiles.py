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
    op.create_foreign_key(
        "fk_career_profiles_resume_id_resumes", "career_profiles", "resumes",
        ["resume_id"], ["id"], ondelete="CASCADE",
    )

    # Keep the existing canonical profile and legacy unscoped facts with the
    # current primary resume. Nothing is copied to every resume.
    op.execute("""
        UPDATE career_profiles cp
        SET resume_id = (
            SELECT r.id FROM resumes r
            WHERE r.user_id = cp.user_id AND r.is_archived IS FALSE
            ORDER BY r.is_primary DESC, r.created_at DESC
            LIMIT 1
        )
        WHERE EXISTS (
            SELECT 1 FROM resumes r
            WHERE r.user_id = cp.user_id AND r.is_archived IS FALSE
        )
    """)
    for table, alias in (
        ("experiences", "e"), ("education", "e"), ("projects", "p"),
        ("certifications", "c"), ("user_skills", "us"),
    ):
        op.execute(f"""
            UPDATE {table} AS {alias}
            SET source_resume_id = (
                SELECT r.id FROM resumes r
                WHERE r.user_id = {alias}.user_id AND r.is_archived IS FALSE
                ORDER BY r.is_primary DESC, r.created_at DESC
                LIMIT 1
            )
            WHERE {alias}.source_resume_id IS NULL
              AND EXISTS (
                  SELECT 1 FROM resumes r
                  WHERE r.user_id = {alias}.user_id AND r.is_archived IS FALSE
              )
        """)

    # Evidence may have been linked to a user-global fact originating in a
    # different resume. Keep the immutable extracted evidence, but detach the
    # foreign canonical pointer so a later review imports into its own profile.
    op.execute("""
        UPDATE career_fact_evidence e
        SET fact_entity_id = NULL, fact_entity_type = NULL
        WHERE e.fact_entity_id IS NOT NULL
          AND (
            (e.fact_entity_type = 'experience' AND NOT EXISTS (
                SELECT 1 FROM experiences f
                WHERE f.id = e.fact_entity_id AND f.source_resume_id = e.resume_id
            ))
            OR (e.fact_entity_type = 'education' AND NOT EXISTS (
                SELECT 1 FROM education f
                WHERE f.id = e.fact_entity_id AND f.source_resume_id = e.resume_id
            ))
            OR (e.fact_entity_type = 'project' AND NOT EXISTS (
                SELECT 1 FROM projects f
                WHERE f.id = e.fact_entity_id AND f.source_resume_id = e.resume_id
            ))
            OR (e.fact_entity_type = 'certification' AND NOT EXISTS (
                SELECT 1 FROM certifications f
                WHERE f.id = e.fact_entity_id AND f.source_resume_id = e.resume_id
            ))
            OR (e.fact_entity_type = 'user_skill' AND NOT EXISTS (
                SELECT 1 FROM user_skills f
                WHERE f.id = e.fact_entity_id AND f.source_resume_id = e.resume_id
            ))
          )
    """)

    op.drop_constraint("uq_career_profiles_user_id", "career_profiles", type_="unique")
    op.create_unique_constraint(
        "uq_career_profiles_user_resume", "career_profiles", ["user_id", "resume_id"]
    )

    # Create independent profiles for non-primary resumes from each resume's
    # own latest successful extraction. The existing primary profile is kept.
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
                WHEN e.extracted_data->>'years_experience' ~ '^[0-9]+([.][0-9]+)?$'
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

    # A skill may occur in multiple independent resume profiles.
    op.drop_constraint("uq_user_skills_user_skill", "user_skills", type_="unique")
    op.create_unique_constraint(
        "uq_user_skills_user_skill_resume", "user_skills",
        ["user_id", "skill_id", "source_resume_id"],
    )

    # Before this migration UserSkill was unique per user, so extracting a
    # second resume could overwrite/reuse the first resume's skill row. Rebuild
    # per-resume skill rows from each resume's own immutable latest extraction.
    op.execute("""
        WITH extracted AS (
            SELECT
                r.user_id,
                r.id AS resume_id,
                trim(item->>'name') AS name,
                left(lower(regexp_replace(trim(item->>'name'), '\\s+', ' ', 'g')), 120) AS normalized_name,
                NULLIF(item->>'category', '') AS category
            FROM resumes r
            JOIN LATERAL (
                SELECT re.extracted_data
                FROM resume_extractions re
                WHERE re.resume_id = r.id AND re.status = 'succeeded'
                ORDER BY re.run_number DESC
                LIMIT 1
            ) run ON TRUE
            CROSS JOIN LATERAL jsonb_array_elements(
                CASE WHEN jsonb_typeof(run.extracted_data->'skills') = 'array'
                     THEN run.extracted_data->'skills' ELSE '[]'::jsonb END
            ) item
            WHERE trim(coalesce(item->>'name', '')) <> ''
        )
        INSERT INTO skills (id, name, normalized_name, category, created_at)
        SELECT DISTINCT ON (normalized_name)
            gen_random_uuid(), left(name, 120), normalized_name, category, now()
        FROM extracted
        ORDER BY normalized_name
        ON CONFLICT (normalized_name) DO NOTHING
    """)
    op.execute("""
        WITH extracted AS (
            SELECT
                r.user_id,
                r.id AS resume_id,
                trim(item->>'name') AS name,
                left(lower(regexp_replace(trim(item->>'name'), '\\s+', ' ', 'g')), 120) AS normalized_name,
                CASE WHEN item->>'proficiency_level' ~ '^[1-5]
    # Career facts belong to their source resume. Physical resume deletion
    # cascades to its profile facts instead of leaving unscoped records behind.
    for table in ("experiences", "education", "projects", "certifications", "user_skills"):
        op.drop_constraint(f"{table}_source_resume_id_fkey", table, type_="foreignkey")
        op.create_foreign_key(
            f"fk_{table}_source_resume_id_resumes",
            table, "resumes", ["source_resume_id"], ["id"], ondelete="CASCADE",
        )


def downgrade():
    op.execute("""
        DO $$ BEGIN
            IF EXISTS (
                SELECT user_id FROM career_profiles
                GROUP BY user_id HAVING COUNT(*) > 1
            ) THEN
                RAISE EXCEPTION 'Cannot downgrade: multiple resume-scoped career profiles exist';
            END IF;
            IF EXISTS (
                SELECT user_id, skill_id FROM user_skills
                GROUP BY user_id, skill_id HAVING COUNT(*) > 1
            ) THEN
                RAISE EXCEPTION 'Cannot downgrade: duplicate skills exist across resume profiles';
            END IF;
        END $$;
    """)
    for table in ("experiences", "education", "projects", "certifications", "user_skills"):
        op.drop_constraint(f"fk_{table}_source_resume_id_resumes", table, type_="foreignkey")
        op.create_foreign_key(
            f"{table}_source_resume_id_fkey", table, "resumes",
            ["source_resume_id"], ["id"], ondelete="SET NULL",
        )
    op.drop_constraint("uq_user_skills_user_skill_resume", "user_skills", type_="unique")
    op.create_unique_constraint("uq_user_skills_user_skill", "user_skills", ["user_id", "skill_id"])
    op.drop_index("ix_career_profiles_resume_id", table_name="career_profiles")
    op.drop_constraint("uq_career_profiles_user_resume", "career_profiles", type_="unique")
    op.create_unique_constraint("uq_career_profiles_user_id", "career_profiles", ["user_id"])
    op.drop_constraint("fk_career_profiles_resume_id_resumes", "career_profiles", type_="foreignkey")
    op.drop_column("career_profiles", "resume_id")

                     THEN (item->>'proficiency_level')::integer ELSE NULL END AS proficiency_level,
                CASE WHEN item->>'years_experience' ~ '^[0-9]+([.][0-9]+)?
    # Career facts belong to their source resume. Physical resume deletion
    # cascades to its profile facts instead of leaving unscoped records behind.
    for table in ("experiences", "education", "projects", "certifications", "user_skills"):
        op.drop_constraint(f"{table}_source_resume_id_fkey", table, type_="foreignkey")
        op.create_foreign_key(
            f"fk_{table}_source_resume_id_resumes",
            table, "resumes", ["source_resume_id"], ["id"], ondelete="CASCADE",
        )


def downgrade():
    op.execute("""
        DO $$ BEGIN
            IF EXISTS (
                SELECT user_id FROM career_profiles
                GROUP BY user_id HAVING COUNT(*) > 1
            ) THEN
                RAISE EXCEPTION 'Cannot downgrade: multiple resume-scoped career profiles exist';
            END IF;
            IF EXISTS (
                SELECT user_id, skill_id FROM user_skills
                GROUP BY user_id, skill_id HAVING COUNT(*) > 1
            ) THEN
                RAISE EXCEPTION 'Cannot downgrade: duplicate skills exist across resume profiles';
            END IF;
        END $$;
    """)
    for table in ("experiences", "education", "projects", "certifications", "user_skills"):
        op.drop_constraint(f"fk_{table}_source_resume_id_resumes", table, type_="foreignkey")
        op.create_foreign_key(
            f"{table}_source_resume_id_fkey", table, "resumes",
            ["source_resume_id"], ["id"], ondelete="SET NULL",
        )
    op.drop_constraint("uq_user_skills_user_skill_resume", "user_skills", type_="unique")
    op.create_unique_constraint("uq_user_skills_user_skill", "user_skills", ["user_id", "skill_id"])
    op.drop_index("ix_career_profiles_resume_id", table_name="career_profiles")
    op.drop_constraint("uq_career_profiles_user_resume", "career_profiles", type_="unique")
    op.create_unique_constraint("uq_career_profiles_user_id", "career_profiles", ["user_id"])
    op.drop_constraint("fk_career_profiles_resume_id_resumes", "career_profiles", type_="foreignkey")
    op.drop_column("career_profiles", "resume_id")

                     THEN (item->>'years_experience')::numeric(4,1) ELSE NULL END AS years_experience,
                CASE WHEN item->>'last_used_date' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}'
                     THEN (item->>'last_used_date')::date ELSE NULL END AS last_used_date,
                NULLIF(item->>'evidence_notes', '') AS evidence_notes
            FROM resumes r
            JOIN LATERAL (
                SELECT re.extracted_data
                FROM resume_extractions re
                WHERE re.resume_id = r.id AND re.status = 'succeeded'
                ORDER BY re.run_number DESC
                LIMIT 1
            ) run ON TRUE
            CROSS JOIN LATERAL jsonb_array_elements(
                CASE WHEN jsonb_typeof(run.extracted_data->'skills') = 'array'
                     THEN run.extracted_data->'skills' ELSE '[]'::jsonb END
            ) item
            WHERE trim(coalesce(item->>'name', '')) <> ''
        )
        INSERT INTO user_skills (
            id, user_id, skill_id, source_resume_id, proficiency_level,
            years_experience, last_used_date, evidence_notes,
            is_user_confirmed, is_user_managed, created_at, updated_at
        )
        SELECT
            gen_random_uuid(), e.user_id, s.id, e.resume_id, e.proficiency_level,
            e.years_experience, e.last_used_date, e.evidence_notes,
            FALSE, FALSE, now(), now()
        FROM extracted e
        JOIN skills s ON s.normalized_name = e.normalized_name
        ON CONFLICT (user_id, skill_id, source_resume_id) DO NOTHING
    """)

    # Career facts belong to their source resume. Physical resume deletion
    # cascades to its profile facts instead of leaving unscoped records behind.
    for table in ("experiences", "education", "projects", "certifications", "user_skills"):
        op.drop_constraint(f"{table}_source_resume_id_fkey", table, type_="foreignkey")
        op.create_foreign_key(
            f"fk_{table}_source_resume_id_resumes",
            table, "resumes", ["source_resume_id"], ["id"], ondelete="CASCADE",
        )


def downgrade():
    op.execute("""
        DO $$ BEGIN
            IF EXISTS (
                SELECT user_id FROM career_profiles
                GROUP BY user_id HAVING COUNT(*) > 1
            ) THEN
                RAISE EXCEPTION 'Cannot downgrade: multiple resume-scoped career profiles exist';
            END IF;
            IF EXISTS (
                SELECT user_id, skill_id FROM user_skills
                GROUP BY user_id, skill_id HAVING COUNT(*) > 1
            ) THEN
                RAISE EXCEPTION 'Cannot downgrade: duplicate skills exist across resume profiles';
            END IF;
        END $$;
    """)
    for table in ("experiences", "education", "projects", "certifications", "user_skills"):
        op.drop_constraint(f"fk_{table}_source_resume_id_resumes", table, type_="foreignkey")
        op.create_foreign_key(
            f"{table}_source_resume_id_fkey", table, "resumes",
            ["source_resume_id"], ["id"], ondelete="SET NULL",
        )
    op.drop_constraint("uq_user_skills_user_skill_resume", "user_skills", type_="unique")
    op.create_unique_constraint("uq_user_skills_user_skill", "user_skills", ["user_id", "skill_id"])
    op.drop_index("ix_career_profiles_resume_id", table_name="career_profiles")
    op.drop_constraint("uq_career_profiles_user_resume", "career_profiles", type_="unique")
    op.create_unique_constraint("uq_career_profiles_user_id", "career_profiles", ["user_id"])
    op.drop_constraint("fk_career_profiles_resume_id_resumes", "career_profiles", type_="foreignkey")
    op.drop_column("career_profiles", "resume_id")
