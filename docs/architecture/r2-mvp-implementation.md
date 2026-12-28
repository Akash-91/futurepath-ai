# R2 Target Role & Career Intelligence — Implementation Record

**Release:** R2 — Career Intelligence MVP  
**Branch:** `feature/development-phase-1-2`  
**Status:** R2 implementation updated; latest migration, API, browser and local Docker validation pending.  
**Scope authority:** `docs/PRODUCT_ROADMAP_AND_EXECUTION_AGREEMENT.md`

## Delivered implementation surface

### Target roles and job-description sources

- Authenticated, user-owned target-role create, list, read, update, archive, soft-delete and restore.
- Job descriptions accepted as pasted text or PDF/DOCX uploads.
- Input and extracted-text size limits, source metadata and SHA-256 content hashes.
- Source listing, archive and restore.
- Deterministic, versioned starter skill taxonomy. Unmapped requirements remain unknown rather than being guessed.

### Requirement review and confirmation

- Extracted requirements have stable IDs and retain source linkage and importance.
- Users can load saved requirements, edit requirement wording, correct the normalized skill, and set required/preferred importance.
- Assessment is blocked until the user explicitly confirms the reviewed requirements.
- The frontend passes the exact active source ID being reviewed; the API validates that it belongs to the selected role and current user and is active. It no longer silently assesses a different, newer posting when several sources exist.
- The confirmed timestamp is persisted on the source record.

### Evidence-backed gap assessment

- Assessment requires an explicitly confirmed R1 career profile and confirmed job requirements.
- Matching uses confirmed R1 skills and evidence only.
- Public classifications are `matched`, `partial`, `missing`, and `unknown`.
- Unknown requirements are excluded from the known-requirement score and counted separately.
- Required requirements carry more weight than preferred requirements.
- Assessment records preserve source-content hash, confirmed-profile snapshot hash, reviewed-requirements snapshot hash, scoring version, match classifications and explanations. Each RequirementMatch stores the requirement text, normalized skill and importance as assessed, plus a JSONB snapshot of the matched confirmed R1 skill (skill name/category, proficiency, years, last-used date, evidence notes and source-resume reference). Later edits or deletion of the live profile skill cannot erase the evidence shown by an old assessment.
- Each assessment is immutable; subsequent assessments create new history entries.

### Actionable career plan

- Missing skills generate learning and practical-project actions.
- Partial matches generate skill-strengthening actions.
- Priority is derived from required/preferred importance.
- Actions persist with `not_started`, `in_progress`, and `completed` states.
- The target-role workspace displays the action plan, progress and previous assessment history.

## Main API surface

- `POST /r2/target-roles`, `GET /r2/target-roles`, `GET /r2/target-roles/{role_id}`, `PATCH /r2/target-roles/{role_id}`
- `DELETE /r2/target-roles/{role_id}`, `POST /r2/target-roles/{role_id}/restore`
- `POST /r2/target-roles/{role_id}/sources`, `POST /r2/target-roles/{role_id}/sources/upload`
- `GET /r2/target-roles/{role_id}/sources`, source archive/restore endpoints
- `GET /r2/target-roles/{role_id}/sources/{source_id}/requirements`
- `POST /r2/target-roles/{role_id}/sources/{source_id}/confirm-requirements`
- `POST /r2/target-roles/{role_id}/assessments`
- `GET /r2/target-roles/{role_id}/assessments`
- `GET /r2/assessments/{assessment_id}`, `GET /r2/assessments/{assessment_id}/actions`
- `PATCH /r2/actions/{action_id}`

Every resource operation must remain scoped to the authenticated user. Cross-user access should return 404.

## Database change

Migration `0014_r2_career_actions` follows `0013_r2_source_lifecycle`. It adds the job-source requirement-confirmation timestamp and the persisted `career_actions` table with ownership, assessment, requirement-match references, priority and progress status. Migration `0015_r2_assessment_snapshots` adds immutable requirement fields to each assessment match and a reviewed-requirements snapshot hash. Migration `0016_r2_match_evidence_snapshots` adds and backfills the matched R1 evidence snapshot as JSONB; existing matches are backfilled where the referenced user-skill row still exists.

## Deliberate MVP limits

- Requirement extraction and matching are deterministic, transparent starter implementations—not a complete occupational taxonomy.
- No semantic embedding search, vector database, RAG, autonomous agent or job-market crawling is part of R2.
- Job-description URLs are metadata only; remote page fetching is not implemented.
- Generated actions are baseline learning/project prompts, not personalized LLM recommendations.
- The score is a known-requirement fit indicator, never a hiring probability.

## Validation still required

The latest previously available CI run passed frontend lint/build, backend unit tests, fresh PostgreSQL migrations and PostgreSQL reliability tests. Its browser smoke test failed because it expected the old navigation label `Target role analysis` instead of `Target roles`; the full R1 API/worker acceptance step was skipped. The selector has been corrected, and the browser/E2E tests have been extended for requirement confirmation and action-plan behavior.

**Do not mark R2 accepted until** the latest branch passes the clean-database migration, backend integration, browser workflow and local Docker acceptance checks. Code presence and test additions are not execution evidence.
