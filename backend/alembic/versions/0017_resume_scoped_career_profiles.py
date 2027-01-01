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
    op.add_column(
        "career_profiles",
        sa.Column("resume_id", postgresql.UUID(as_uuid=True), nullable=True),
    )
    op.create_foreign_key(
        "fk_career_profiles_resume_id_resumes", "career_profiles", "resumes",
        ["resume_id"], ["id"], ondelete="CASCADE",
    )

    # Keep the existing canonical profile and legacy unscoped facts on one
    # resume. Prefer primary; otherwise use the most recently created active one.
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

    # Keep evidence snapshots, but remove canonical pointers that would cross
    # resume ownership after facts are partitioned.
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

    # Preserve the old profile on its assigned resume; seed other resumes from
    # their own latest successful extraction, never from another resume.
    op.execute("""
        INSERT INTO career_profiles (
            id, user_id, resume_id, headline, professional_summary,
            current_location, years_experience, is_user_confirmed,
            is_user_managed, is_open_to_opportunities, created_at, updated_at
        )
        SELECT
            gen_random_uuid(), r.user_id, r.id,
            NULLIF(x.extracted_data->>'headline', ''),
            NULLIF(x.extracted_data->>'summary', ''),
            NULLIF(x.extracted_data->>'current_location', ''),
            CASE
                WHEN x.extracted_data->>'years_experience' ~ '^[0-9]+([.][0-9]+)?$'
                THEN (x.extracted_data->>'years_experience')::numeric(4,1)
                ELSE NULL
            END,
            FALSE, FALSE, FALSE, now(), now()
        FROM resumes r
        JOIN LATERAL (
            SELECT re.extracted_data
            FROM resume_extractions re
            WHERE re.resume_id = r.id AND re.status = 'succeeded'
            ORDER BY re.run_number DESC
            LIMIT 1
        ) x ON TRUE
        WHERE NOT EXISTS (
            SELECT 1 FROM career_profiles cp
            WHERE cp.user_id = r.user_id AND cp.resume_id = r.id
        )
    """)
    op.create_index("ix_career_profiles_resume_id", "career_profiles", ["resume_id"])

    # Skills are global dictionary entries but user-skill associations are
    # per resume. Recreate missing associations from each resume's extraction.
    op.drop_constraint("uq_user_skills_user_skill", "user_skills", type_="unique")
    op.create_unique_constraint(
        "uq_user_skills_user_skill_resume", "user_skills",
        ["user_id", "skill_id", "source_resume_id"],
    )
    op.execute("""
        WITH extracted AS (
            SELECT r.user_id, r.id AS resume_id,
                   trim(item->>'name') AS name,
                   left(lower(regexp_replace(trim(item->>'name'), '[[:space:]]+', ' ', 'g')), 120) AS normalized_name,
                   NULLIF(item->>'category', '') AS category
            FROM resumes r
            JOIN LATERAL (
                SELECT re.extracted_data
                FROM resume_extractions re
                WHERE re.resume_id = r.id AND re.status = 'succeeded'
                ORDER BY re.run_number DESC
                LIMIT 1
            ) x ON TRUE
            CROSS JOIN LATERAL jsonb_array_elements(
                CASE WHEN jsonb_typeof(x.extracted_data->'skills') = 'array'
                     THEN x.extracted_data->'skills' ELSE '[]'::jsonb END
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
            SELECT r.user_id, r.id AS resume_id,
                   trim(item->>'name') AS name,
                   left(lower(regexp_replace(trim(item->>'name'), '[[:space:]]+', ' ', 'g')), 120) AS normalized_name,
                   CASE WHEN item->>'proficiency_level' ~ '^[1-5]$'
                        THEN (item->>'proficiency_level')::integer ELSE NULL END AS proficiency_level,
                   CASE WHEN item->>'years_experience' ~ '^[0-9]+([.][0-9]+)?$'
                        THEN (item->>'years_experience')::numeric(4,1) ELSE NULL END AS years_experience,
                   NULLIF(item->>'evidence_notes', '') AS evidence_notes
            FROM resumes r
            JOIN LATERAL (
                SELECT re.extracted_data
                FROM resume_extractions re
                WHERE re.resume_id = r.id AND re.status = 'succeeded'
                ORDER BY re.run_number DESC
                LIMIT 1
            ) x ON TRUE
            CROSS JOIN LATERAL jsonb_array_elements(
                CASE WHEN jsonb_typeof(x.extracted_data->'skills') = 'array'
                     THEN x.extracted_data->'skills' ELSE '[]'::jsonb END
            ) item
            WHERE trim(coalesce(item->>'name', '')) <> ''
        )
        INSERT INTO user_skills (
            id, user_id, skill_id, source_resume_id, proficiency_level,
            years_experience, evidence_notes, is_user_confirmed,
            is_user_managed, created_at, updated_at
        )
        SELECT gen_random_uuid(), x.user_id, s.id, x.resume_id,
               x.proficiency_level, x.years_experience, x.evidence_notes,
               FALSE, FALSE, now(), now()
        FROM extracted x
        JOIN skills s ON s.normalized_name = x.normalized_name
        ON CONFLICT (user_id, skill_id, source_resume_id) DO NOTHING
    """)

    # Physical resume deletion also removes facts owned by that resume.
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
