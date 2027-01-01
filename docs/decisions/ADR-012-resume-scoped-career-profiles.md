# ADR-012: Resume-scoped career profiles

- **Status:** Accepted
- **Date:** 2026-12-29
- **Scope:** R1 Career Profile, Resume Library, R2 Target Roles and gap assessments

## Context

A single user-level career profile causes facts from multiple uploaded resumes to become mixed. It also makes primary-resume selection misleading: the visible source document can change while the career record and R2 inputs remain global.

## Decision

Each resume owns one independent career profile.

- `career_profiles` is unique by `(user_id, resume_id)`.
- Experience, education, projects, certifications and skills are scoped by `source_resume_id`.
- Extraction for one resume only reads or updates facts sourced from that resume.
- Career Profile displays the profile belonging to the current primary, non-archived resume.
- Editing and confirming a profile affect only its owning resume.
- Target-role suggestions and new R2 gap assessments use the active primary resume's profile and confirmed facts.
- Switching the primary resume changes the active profile; it does not merge, copy or overwrite profiles.
- Deleting a resume cascades to its profile, career facts, extraction runs and resume-owned evidence. Existing R2 assessment snapshots remain available through their persisted snapshot fields.
- Cross-resume fact reconciliation is not permitted because it would violate profile isolation.

## Legacy data migration

Migration `0017_resume_scoped_career_profiles` preserves the former user-level profile by assigning it to the primary active resume, or the most recently created active resume if no primary is set. Legacy facts without source attribution are assigned to that same resume. Additional resume profiles are seeded from each resume's latest successful extraction. No facts are copied to every resume.

## Consequences

- Users can maintain separate role-specific resumes and career profiles.
- R2 comparisons are deterministic against the currently active confirmed profile.
- Profile embeddings remain a user-level cache and must be refreshed from the active profile before any future semantic retrieval uses them.
- Historical assessments must continue to rely on immutable profile and evidence snapshots, not live profile rows.
