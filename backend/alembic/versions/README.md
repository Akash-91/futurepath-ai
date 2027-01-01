# Alembic migration notes

The migration history is linear through `0017_resume_scoped_career_profiles`.

Apply migrations with:
`alembic -c backend/alembic.ini upgrade head`

Migration `0017_resume_scoped_career_profiles` makes each resume own an independent career profile and scopes career facts and skills to their source resume. It preserves the existing user-level profile by assigning it to the primary active resume, or the most recently created active resume when no primary is set. Other resumes are initialized from their own latest successful extraction. It does not merge facts between resumes.

Before applying to an existing database:
- Take a database backup using the normal PostgreSQL backup procedure.
- Verify the current Alembic revision and schema state.
- Apply the migration without dropping volumes, stamping revisions, or resetting data.
- Verify profile/fact counts per resume and test primary-resume switching.

The downgrade intentionally refuses to collapse multiple independent profiles or duplicate resume-scoped skills because doing so would lose user data.

If the database already has tables but Alembic is not tracking them, stop and reconcile the schema/revision state before applying a migration.
