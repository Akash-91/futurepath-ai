# R2 — Career Gap & Target Role Intelligence

**Release:** R2  
**Status:** Active implementation; automated and local validation pending  
**Depends on:** R1 confirmed career profile and successful R1 acceptance gate

## 1. Goal

Answer: **Which target role am I aiming for, which requirements do I already demonstrate, what is missing, and why?**

R2 consumes the user-owned R1 profile. It must not re-run resume ingestion or treat unconfirmed extraction as authoritative.

## 2. First vertical slice

1. A signed-in user creates or updates a target role.
2. The user supplies a job description (pasted text initially; URL ingestion is deferred until source fetching and safety rules are defined).
3. The system extracts role requirements into normalized skill requirements.
4. Requirements are matched against the user's confirmed R1 skills and evidence.
5. The system persists a deterministic assessment with an explanation and source evidence.
6. The user can review and correct the assessment without changing their confirmed R1 profile.

## 3. Domain boundaries

- **TargetRole:** user-owned target title, optional seniority, location/work-mode preferences, and active state.
- **RoleSource:** user-provided job-description text, source label/URL when supplied, content hash, ingestion timestamp.
- **RoleRequirement:** normalized requirement text, canonical skill mapping when resolved, importance, minimum/optional status, and source position.
- **GapAssessment:** immutable assessment run tied to a target role, source revision, and R1 profile snapshot/version.
- **RequirementMatch:** one row per requirement with classification, deterministic score, matched R1 skill IDs, and explanation.

All user-owned rows must carry an owner relationship and every read/write must scope through the authenticated user. Do not accept a caller-supplied owner ID.

## 4. Matching contract

User-facing classifications:

| Classification | Meaning |
|---|---|
| matched | A confirmed R1 skill directly demonstrates the requirement |
| partial | Related or overlapping confirmed skill evidence exists, but does not fully demonstrate the requirement |
| missing | No confirmed R1 skill demonstrates the mapped requirement |
| unknown | The requirement is not mapped with adequate confidence and needs manual review |

The current deterministic implementation uses a versioned starter taxonomy and explicit related-skill pairs. It intentionally does not claim semantic understanding or hiring probability.

The initial assessment is deterministic and explainable. AI may assist requirement extraction and synonym suggestions, but it must not invent user skills or silently convert unconfirmed resume extraction into confirmed experience.

Each match records:
- requirement and canonical skill, if resolved;
- classification;
- deterministic score and scoring-rule version;
- matched user-skill IDs;
- evidence references from R1;
- human-readable rationale;
- whether the result needs user review.

## 5. Scoring principles

- Required requirements weigh more than preferred requirements.
- A strong match outranks partial, adjacent, missing, or unknown.
- Unknown is not silently treated as missing.
- Overall fit is a transparent weighted summary, not a hiring probability.
- The score must be reproducible from persisted inputs and a versioned rule set.
- Do not use protected or sensitive personal characteristics in scoring.

The exact numeric weights must be defined in code constants and tests before being exposed as a product promise. Keep the first release conservative and show the contributing requirements.

## 6. API contract (initial)

- `POST /r2/target-roles` — create target role.
- `GET /r2/target-roles` — list the current user's roles.
- `GET /r2/target-roles/{role_id}` — retrieve one owned role.
- `PATCH /r2/target-roles/{role_id}` — update role metadata.
- `POST /r2/target-roles/{role_id}/sources` and `POST /r2/target-roles/{role_id}/sources/upload` — submit pasted text or PDF/DOCX.
- `GET /r2/target-roles/{role_id}/sources/{source_id}/requirements` — load extracted requirements for review.
- `POST /r2/target-roles/{role_id}/sources/{source_id}/confirm-requirements` — persist user corrections and explicit confirmation.
- `POST /r2/target-roles/{role_id}/assessments` — create an assessment from the explicitly selected active, confirmed source (`{source_id}`) and confirmed R1 profile. A missing source ID remains supported for legacy clients and selects the newest active source.
- `GET /r2/target-roles/{role_id}/assessments` — list immutable assessment history.
- `GET /r2/assessments/{assessment_id}` and `GET /r2/assessments/{assessment_id}/actions` — retrieve assessment and generated actions.
- `PATCH /r2/actions/{action_id}` — update learning/project action progress.

Migration `0016_r2_match_evidence_snapshots` adds a nullable JSONB evidence snapshot to RequirementMatch and backfills existing matches where the referenced R1 UserSkill still exists.

All endpoints require authentication. Return 404 for resources outside the caller's ownership scope to avoid disclosing their existence.

## 7. Data and versioning

Persist the R1 profile snapshot hash, raw role-source content hash, reviewed-requirements snapshot hash and scoring-rule version on each assessment. Snapshot requirement text, normalized skill and importance on each RequirementMatch so later source corrections cannot rewrite historical assessments. Also snapshot the exact matched R1 skill evidence (skill name/category, proficiency, years, last-used date, evidence notes and source-resume reference) so later profile edits or deletion cannot erase the evidence shown by an old assessment. An assessment is historical evidence; a later profile or job-description edit creates a new assessment rather than rewriting old results.

Use PostgreSQL relational tables and existing Alembic workflow. Do not add pgvector solely because it appears in the roadmap. Decide on semantic retrieval only after an actual role-to-skill matching evaluation set demonstrates that exact/alias matching is insufficient.

## 8. R2 acceptance gates

- Target roles are isolated per user.
- Job descriptions are validated, size-limited, and stored with content hashes.
- Requirement extraction preserves source traceability.
- Canonical skill mapping is deterministic and versioned.
- Assessment uses confirmed R1 profile data only.
- Users can edit extracted requirement text, skill mapping and required/preferred importance.
- Assessments are blocked until the source requirements are explicitly confirmed.
- Matched/partial/missing/unknown behavior has unit and integration tests.
- Explanations identify the exact requirement and confirmed R1 evidence used, and historical evidence remains readable after the live R1 skill is edited or deleted.
- Unknown requirements remain visible and can be manually mapped before confirmation.
- Missing and partial gaps generate persisted learning/project actions with priority and progress states.
- Assessment history is visible and immutable; action progress is persisted.
- Re-running after profile/source changes creates a new assessment snapshot.
- When multiple sources exist for one role, assessment creation uses the exact source selected in the review UI; malformed, archived, cross-role and non-owned source IDs are rejected.
- No R2 workflow can mutate R1 confirmed profile data.
- API tests cover authentication, ownership, validation, empty profiles, and malformed descriptions.

## 9. Explicitly deferred

Market-wide job ingestion, job-board crawling, learning-resource ingestion, broad RAG, autonomous agents, vector infrastructure, Kafka, microservices, and Kubernetes belong to later releases unless measured requirements justify pulling them forward.

## 10. Dependency and release rule

R2 implementation can proceed behind its own branch, but it is not release-ready until R1 CI passes on a clean database and the complete local user journey (registration, login, PDF upload, worker extraction, profile correction, and explicit confirmation) is revalidated.


## 11. Current implementation checkpoint — 28 December 2026

The active branch now contains the R2 requirement-review gate, persisted career actions, action-progress endpoint, assessment-history endpoint, and corresponding target-role workspace UI. Migration `0014_r2_career_actions` adds the source confirmation timestamp and `career_actions` table.

Automated acceptance coverage has been extended to verify:
- assessment is rejected before job requirements are confirmed;
- requirement edits and explicit confirmation are persisted;
- assessment returns matched/partial/missing/unknown results;
- learning and project actions are generated and can move to in-progress;
- assessment history is retained;
- browser workflow reaches the action-plan screen.

These are implementation and test-definition updates, **not yet passing validation evidence**. The latest known CI run predates this batch and failed at a stale browser navigation selector. The selector has been corrected; the workflow has not yet been rerun on this latest branch state.


### Assessment snapshot integrity update

The active implementation adds migration `0015_r2_assessment_snapshots`. Each match now stores the requirement wording, normalized skill and importance as assessed. `GapAssessment.requirements_snapshot_hash` fingerprints the complete reviewed requirement set. Editing a source after an assessment therefore affects future assessments only; historical results retain their original requirement inputs. Existing assessment rows are backfilled from their linked role requirements, while their aggregate requirements hash remains nullable because the historical reviewed set cannot be reconstructed with certainty.
