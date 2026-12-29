# Behind the Scenes — Engineering Academy and Interview Readiness

**Current development branch:** feature/development-phase-1-2  
**Purpose:** Make BTS a source-backed explanation of FuturePath engineering decisions and a serious technical learning resource.  
**Status:** Initial content routes added; runtime/build verification pending.

## New routes

- `/architecture/interview-handbook` — product narrative, Python/CPython, testing, security/authentication, PostgreSQL, distributed processing, AI/ML and HLD/LLD.
- `/architecture/testing-mastery` — Pytest, FastAPI TestClient, fixtures, parametrization, dependency overrides, monkeypatch, HTTPX, real PostgreSQL, Redis/Celery, Playwright and CI strategy.
- The Testing & Quality page links to both routes.

## Accuracy contract

The academy must distinguish:
1. Implemented in source.
2. Covered by a test in source.
3. Test execution passed (with commit/run evidence).
4. Deployed and runtime verified.
5. Planned or recommended.

Never infer (3) or (4) from (1) or (2).

## Current FuturePath testing evidence

The existing quality page records:
- Pytest route/unit tests for authentication registration, R2 requirement extraction/skill canonicalization and R1 profile helpers.
- FastAPI TestClient route tests that override the database with a FakeSession.
- Learning analytics tests using a FakeSession, with execution status separately labelled.
- An HTTPX-based R1 acceptance script that requires a running stack.
- A Playwright browser smoke script.
- A GitHub Actions workflow for backend tests, Compose startup, migrations, route checks, browser acceptance and R1 API/worker acceptance.

Important limitations:
- FakeSession tests do not prove PostgreSQL SQL, constraints, transaction isolation, locks, JSONB or migration correctness.
- An HTTPX acceptance script is not automatically a comprehensive integration suite.
- Celery eager/unit execution does not reproduce Redis broker delivery, worker crashes, acknowledgements or concurrency.
- Workflow configuration does not prove a successful workflow run.
- Coverage percentage alone does not establish correctness.

## Recommended quality architecture

### Unit
Pure domain functions, normalizers, parsers, state transitions, authorization predicates, retry classification and scoring invariants.

### API/component
FastAPI TestClient for HTTP contracts, Pydantic validation, cookies, status codes, dependency wiring and error mapping. React component tests for loading/error/empty states.

### Database integration
Disposable PostgreSQL, Alembic migrations from empty and previous schema, constraints, rollback, concurrent uniqueness, row locking, JSONB and query plans. Do not use SQLite as a substitute for PostgreSQL-specific semantics.

### Messaging integration
Real Redis/Celery tests for task dispatch, retries, duplicate delivery, idempotency, broker outage, worker restart and terminal job-state consistency.

### End-to-end
Playwright critical journeys: register/login, resume upload, profile review/confirmation, target-role assessment, session expiry and cross-user denial. Use deterministic data, semantic locators and traces on failure.

### Non-functional
Security/abuse tests, load and soak tests, provider/Redis/PostgreSQL failure injection, backup restore drills and migration compatibility.

## Authentication implementation facts

Current source files: `app/security.py`, `app/main.py`, `app/config.py`.

- Password hashing uses `pwdlib.PasswordHash.recommended()`.
- JWT uses HS256 with `sub` and `exp`.
- Cookie is HttpOnly, SameSite=Lax, Secure configurable, path=/ and has a max-age based on JWT expiry.
- Current-user resolution verifies token, resolves the user and checks `is_active`.
- Password registration hashes the password and commits before issuing the cookie; unique database constraints are the final duplicate guard.
- Google OAuth uses Authlib and Google OIDC discovery; callback requires verified email and subject.
- Logout deletes the browser cookie. It does not provide server-side revocation for a copied, unexpired stateless JWT.
- CORS is configured with explicit origins and credentials. CORS is not an authorization mechanism.

## Security hardening backlog

- Enforce production secret strength and secret-manager integration/rotation.
- Enforce Secure cookies over HTTPS in production.
- Assess CSRF for state-changing cookie-authenticated requests; SameSite=Lax alone is not a complete threat model.
- Add rate limiting and abuse controls for login, registration and OAuth.
- Define password reset and credential lifecycle.
- Consider session persistence/revocation if immediate logout/account-disable semantics are required.
- Review JWT issuer/audience/purpose claims and key rotation.
- Test IDOR and user ownership with multiple accounts.
- Add redacted audit/security events, dependency scanning, upload threat controls and retention/export/deletion.

## R2 multi-source assessment invariant

A target role can retain multiple job-description sources, including archived versions. The target-role workspace marks the source currently under review and submits its exact source ID when requesting an assessment. The API scopes that source to the authenticated user and selected target role, requires it to be active, and checks its explicit requirements-confirmation timestamp. This prevents a review of an older posting from accidentally producing an assessment against a newer posting.

The R1/R2 HTTPX acceptance script now includes a regression scenario with two active sources, verifies explicit source selection, rejects malformed and non-owned source IDs, and reports R1 and R2 coverage separately. These are test definitions until the updated script has been executed successfully against the current branch.

## R2 immutable evidence snapshots

Each RequirementMatch now stores a JSONB snapshot of the exact confirmed R1 skill used for a match: skill name/category, proficiency, years of experience, last-used date, user evidence notes and source-resume reference. The live `matched_user_skill_id` remains a navigational reference, but it is not the sole source of historical truth because R1 profile corrections can delete or replace UserSkill rows.

Migration `0016_r2_match_evidence_snapshots` adds this field and backfills existing matches when the referenced UserSkill still exists. New assessments write the snapshot in the same transaction as the match. The API returns it and the target-role workspace displays it beside the match rationale. The R1/R2 E2E script removes a matched skill from the live profile and verifies that the historical assessment still returns the original evidence snapshot.

This is implemented and covered by an acceptance test definition; the migration and updated end-to-end script still require execution against the current branch before being called validated.

## AI/ML status boundary

R1 documents optional structured extraction, deterministic fallback, evidence/provenance, normalization and an embedding persistence foundation. JSONB embedding payload storage is not native pgvector indexing. The handbook teaches ML, embeddings, RAG and agent safety as educational/future architecture; it must not claim a production RAG or companion agent exists.

## HLD/LLD interview standard

Every design case should include:
- Functional and non-functional requirements.
- Workload and capacity assumptions.
- Context/container/component diagrams.
- Data model, indexes, constraints and lifecycle.
- API contracts and sequence diagrams.
- Transaction, concurrency and idempotency boundaries.
- Failure modes, retries, timeouts and recovery.
- Security and trust boundaries.
- Observability and SLOs.
- Alternatives, trade-offs, ADR and change triggers.
- Tests and measurable acceptance criteria.

## Next implementation stages

1. Verify frontend build, backend tests, Alembic migrations and browser routes on CI/local stack.
2. Add real PostgreSQL integration tests and Redis/Celery broker tests.
3. Add source-linked authentication sequence diagrams and a threat model.
4. Add generated ER diagram from actual SQLAlchemy metadata and migrations.
5. Add persisted processing-job events before presenting live execution traces.
6. Add measured CI status and coverage only from real workflow artifacts.
7. Expand each mastery chapter with topic-specific worked examples, labs, quizzes and evaluated interview answers.

The academy is a learning and design asset. It does not guarantee success in every interview; mastery requires implementing, testing, operating and defending the design choices in practice.


---

# Workstream 1 — Platform Foundation: source-backed BTS reference

**Branch:** `feature/development-phase-1-2`  
**PR:** [#13 — Workstream 1 — Platform foundation and authenticated workspace](https://github.com/Akash-91/futurepath-ai/pull/13)

This section is the learning-oriented companion to the Architecture Explorer implementation record. It explains the platform mechanics and the evidence boundary; it does not claim the PR's final CI run or manual acceptance has passed.

## PF-01 — Shared shell: why the application frame is centralized

The root layout (`frontend/app/layout.tsx`) wraps route children in `AuthenticatedShell`. The shell owns global workspace chrome: sidebar, topbar, navigation, account menu, session-verification state and one CareerCompanion mount. Existing R1, R2 and Architecture Explorer routes remain feature pages rendered inside the shared content slot.

The hierarchy is:

```text
RootLayout
└── AuthenticatedShell
    ├── public route ("/", "/register") → children only
    └── workspace route
        ├── sidebar + navigation
        └── main
            ├── topbar + account menu
            ├── route content (R1 / R2 / Architecture Explorer / other)
            └── CareerCompanion
```

Navigation uses pathname predicates and `aria-current`. The Learning Library match is more specific than the Architecture Explorer match; the latter excludes `/architecture/mastery`. The sidebar is fixed on desktop and becomes a translated drawer with a backdrop at the 700 px breakpoint. Shell CSS also provides focus-visible outlines and reduced-motion handling for shell transitions.

**Design trade-off:** one shell avoids duplicating global navigation across feature pages, but public-route classification and navigation predicates must be kept synchronized. Ordinary anchors are straightforward but perform document navigation.

CareerCompanion is mounted only in the workspace branch. It chooses contextual guidance/pose by route, supports drag-and-persist positioning and provides deterministic navigation actions. It is not an LLM-powered assistant in this implementation.

## PF-02 — Authentication: two checks with different trust levels

The Next.js `frontend/proxy.ts` is an optimistic page-navigation gate. It allows the two public paths and checks whether the `futurepath_session` cookie exists for other matched page requests. **It checks presence only; it does not validate JWT signature, expiry or user status.**

The browser shell then calls `GET /api/auth/me`. FastAPI's current-user resolution reads the configured cookie, decodes the JWT using HS256, reads `sub`, checks expiry through JWT decoding, loads the user and verifies `is_active`. This backend check is authoritative. Protected API endpoints must continue performing their own current-user/ownership checks.

```text
No cookie → proxy redirects to "/"
Cookie present → proxy continues (cookie is not trusted yet)
                  ↓
             shell GET /auth/me
                  ↓
          FastAPI verifies JWT + active user
             ├── 200 → shell renders workspace
             ├── 401 → browser redirects to "/"
             └── other/network error → error state + retry
```

Password login and registration issue an HttpOnly session cookie. The cookie uses SameSite=Lax, path `/`, configurable Secure and a max-age aligned with configured JWT expiry. Logout deletes the browser cookie. Because JWTs are stateless in the inspected implementation and no denylist/session table is shown, deleting the cookie does not revoke a copied token before expiry.

Do not infer CSRF protection from SameSite=Lax. The inspected files do not establish an explicit CSRF token or origin-validation mechanism. Password reset was not found in the reviewed source.

## PF-03 — API client: keep browser URLs device-independent

Feature code calls `apiFetch` or `apiJson` with paths such as `/auth/me`, `/r1/career-profile` and `/r2/target-roles`. The client prefixes `/api`, always includes credentials and defaults to `cache: "no-store"`. Next.js rewrites `/api/:path*` to `http://api:8000/:path*` from the server side.

```text
Browser → same-origin /api/... → Next.js rewrite → FastAPI service
        ← HTTP/JSON response ←─────────────────────
```

This is important for a second device: if an iPad browser called `http://localhost:8000`, localhost would mean the iPad, not the laptop running Docker. Same-origin `/api` keeps the browser request on the frontend host and lets the Next.js server reach the API container.

`apiFetch` returns the raw Response and normalizes network failures to `ApiError(status=0)`. `apiJson` parses JSON defensively and throws `ApiError` for non-OK HTTP responses, using a string `detail` when present. The client centralizes transport defaults; individual pages still own their user-facing state and response handling.

Verified migrated call sites include LoginPage, registration, Welcome, R1 profile, R1 edit, Target Roles and Learning Analytics. The shared shell also uses it for session verification and logout.

## PF-04 — Reusable UI state primitives

`frontend/app/ui/PageStates.tsx` exports:

- `LoadingState`: accessible status region with title and optional detail.
- `EmptyState`: title, explanation and optional action.
- `ErrorState`: alert region with optional retry callback.
- `StatusMessage`: info/success/error tone and corresponding live-region role.

Source inspection found LoadingState and EmptyState used on R1 and Target Roles; ErrorState used for the R1 profile unavailable state. No usage of StatusMessage was established in the reviewed page call sites, so it is an available primitive rather than a fully adopted application-wide convention.

The shell's own session-checking/error states are implemented directly in AuthenticatedShell, not through PageStates. Focus-visible and reduced-motion rules in the shared CSS apply to shell controls/transitions; they do not prove every control in every feature page has complete accessibility coverage.

## PF-05 — CI pipeline and acceptance boundaries

The `.github/workflows/r1-validation.yml` workflow is configured to run frontend dependency installation, lint and production build; Docker image builds for API and frontend; backend pytest; Compose startup; Alembic upgrade/current verification; API health; frontend route HTTP smoke checks; Playwright UI acceptance; Celery worker readiness; and an HTTPX R1 API/worker acceptance script.

The Playwright journey covers registration, Welcome, profile save/confirmation and R2 target-role creation, job-description requirement extraction and assessment. The HTTPX R1 script covers health, anonymous API denial, registration, logout/login, PDF resume upload, asynchronous processing, extracted evidence, profile editing and confirmation. The workflow tears down its ephemeral CI Compose stack with `docker compose down -v`; that teardown is scoped to the CI runner and must not be copied into local developer instructions.

**Evidence rule:** workflow YAML proves that checks are configured, not that they passed. The PR #13 description records an earlier failed run and a newer run in progress at the time of review. This documentation update did not execute CI or inspect a successful final-head run. No local Docker build, desktop browser acceptance or iPad/LAN acceptance is claimed.

## Workstream 1 review questions

1. Why does the proxy check only cookie presence instead of decoding the JWT? Which layer is the security authority?
2. What happens when a browser has a stale cookie that passes the proxy check?
3. Why is `/api` preferable to a browser-side hardcoded `localhost:8000` URL?
4. What is the difference between an HTTP 401 and a network failure in the shell's verification state?
5. Why does cookie deletion on logout not necessarily revoke a copied stateless JWT?
6. Which reusable PageStates components are actually used by current pages, and which remain available but not adopted?
7. Which checks are CI automation, and which still require manual desktop/iPad acceptance?

Use the source links and sequence diagrams in `architecture-explorer.md` as the implementation reference when answering these questions.


---

# R1 — Universal Resume Intelligence: implementation deep dive

**Source branch:** `feature/development-phase-1-2`  
**UI entry:** Behind the Scenes → **R1 · Resume intelligence**  
**Evidence rule:** statuses below describe source implementation, not a claim that the latest branch has passed CI or has been deployed locally.

## Capability status at a glance

| Capability | Source status | Exact boundary |
|---|---|---|
| PDF upload | Implemented | Extension/MIME, empty, configured size and per-user SHA-256 duplicate checks |
| DOCX upload | Implemented | python-docx paragraph and table extraction |
| OCR for scanned PDF pages | Partial | Best-effort PyMuPDF render + Tesseract fallback; unavailable dependencies return no OCR text |
| Private file storage | Implemented | Local filesystem under configured root; user/resume key and path containment |
| Resume Library | Implemented | List, metadata read, file download, archive, delete, primary selection |
| OpenAI structured extraction | Implemented when configured | Chat Completions JSON Schema; configured model defaults to gpt-4o-mini |
| Deterministic fallback | Implemented | Used when API key is absent; fixed heading/date patterns limit recall |
| Evidence snippets/confidence | Implemented in extraction JSON | Not a dedicated relational evidence table |
| Source-resume association | Implemented | Normalized records use nullable `source_resume_id` |
| Multi-resume safe preservation | Implemented | New extraction is retained without overwriting a populated confirmed profile |
| Automatic semantic merge/conflict engine | Not implemented | No canonical fact resolution or many-to-many evidence graph |
| User review/edit/confirm | Implemented | Profile-level edit and explicit confirmation |
| Per-fact accept/reject inbox | Not implemented | No independent accept/reject action for every extracted fact |
| Extraction version history UI | Not implemented | Worker uses `r1-v1`; uniqueness is per resume/version |
| R2 consumption | Implemented | R2 assessment uses confirmed R1 profile snapshot |
| Stage-level observability | Partial | Job-level state/errors/timestamps only; no append-only event timeline |

## 1. Ingestion boundary and upload contract

The upload endpoint is `POST /resumes` in `app/main.py`. It authenticates the user before processing the file. The original filename is reduced to its basename, extension is checked against PDF/DOCX, and content type must match the extension or be `application/octet-stream`.

The configured limit is `max_resume_size_mb` (default 10 MB). The endpoint reads at most limit + 1 bytes, rejects empty files (400), oversized files (413), unsupported/mismatched types (415), and duplicate content for the same user (409). SHA-256 is calculated over the uploaded bytes; duplicate detection is exact-byte equality, not semantic or fuzzy similarity.

The API creates a UUID resume ID and storage key in the form `user_id/resume_id.pdf` (the suffix is currently hard-coded by `ResumeStorage.key_for`, even though DOCX uploads are accepted; the key is an opaque storage key, while the database retains the correct content type). Metadata and a queued `ProcessingJob` are written in the same DB transaction. The file is saved before commit; on storage/commit failure the transaction rolls back and the file is deleted. The Celery task is dispatched after commit. A broker dispatch failure after commit can therefore leave a queued job without a successfully dispatched message; an outbox/reconciliation mechanism is a production improvement.

Every read/action is scoped by both resource ID and authenticated user ID. `ResumeStorage.path_for` resolves the path and rejects keys escaping the configured root. This is path containment, not encryption-at-rest or managed object-storage security.

## 2. Resume Library API and behavior

| Method | Endpoint | Behavior |
|---|---|---|
| POST | `/resumes` | Validate, checksum, persist and enqueue |
| GET | `/resumes` | List active resumes; `include_archived=true` includes archived |
| GET | `/resumes/{resume_id}` | Read owned metadata |
| GET | `/resumes/{resume_id}/file` | Download owned original file |
| POST | `/resumes/{resume_id}/primary` | Set one active resume as primary for the user |
| POST | `/resumes/{resume_id}/archive` | Mark archived and clear primary flag |
| DELETE | `/resumes/{resume_id}` | Delete DB record then stored file |
| GET | `/resumes/{resume_id}/processing-job` | Latest job for owned resume |
| GET | `/processing-jobs/{job_id}` | Read owned job status |
| POST | `/processing-jobs/{job_id}/retry` | Requeue failed/cancelled job |

The backend exposes a file download route, not a distinct preview API. The frontend's upload surface has historically emphasized PDF; the backend ingestion contract accepts both PDF and DOCX. Do not infer DOCX UI support from backend acceptance alone without checking the active upload input's accept attribute.

Deletion commits the database deletion before deleting the file. A filesystem deletion failure can leave an orphaned file; a cleanup/reconciliation job is a future hardening item. The current storage is local filesystem storage and must be mounted durably/shared by API and worker containers; it is not S3/Azure Blob.

## 3. Text extraction, layout and OCR

`app/document_ingestion.py` dispatches by filename suffix/content type:

- DOCX: python-docx reads non-empty paragraphs and table rows; table cells are joined with separators. The result is bounded to 120,000 characters.
- PDF: pypdf extracts page text with `extraction_mode="layout"`, falling back to ordinary `extract_text()` for compatibility.
- OCR fallback: if a page yields fewer than 40 characters, the code attempts PyMuPDF rendering at 2× and Tesseract OCR for that page.
- OCR exceptions/import/runtime failures return an empty OCR result; original extracted page text is retained as fallback. The combined document is bounded to 120,000 characters.

This is best-effort OCR, not a guaranteed scanned-document service. There is no persisted OCR confidence, language selection, page-level OCR audit, quality threshold or user correction UI. Layout mode helps preserve spatial reading order but cannot perfectly reconstruct arbitrary multi-column or graphical layouts.

## 4. AI extraction strategy

`app/resume_processing.py` builds a strict JSON Schema with `additionalProperties: false`. It covers:

- headline, summary, current location and years of experience;
- employment records, dates, current role, descriptions and achievements;
- education, qualifications, fields of study and dates;
- skills, category, proficiency, experience duration and last-used date;
- projects, technologies and URLs;
- certifications, issuer, credential identifiers and dates.

When `openai_api_key` is configured, the backend sends the extracted text to `https://api.openai.com/v1/chat/completions`, using `settings.openai_model` (default `gpt-4o-mini`), temperature 0 and strict JSON Schema response format. The system prompt requests semantic section recognition, employment/date/description association, evidence snippets and 0–1 confidence, and explicitly prohibits invented facts.

The model's schema compliance constrains output shape; it does not prove factual correctness. The backend parses JSON and validates that expected collections are arrays, drops non-object collection members, trims scalar text and rejects an extraction with no usable career content. This is structural validation, not a complete domain-level truth validator.

If no OpenAI API key is configured, `deterministic_extract` is selected. It recognizes a fixed set of headings and month/year date patterns. It is reproducible and low-cost but has lower recall on unusual headings, complex layouts and non-standard date formats. A provider timeout, quota/HTTP error, invalid JSON or validation failure is not automatically converted to deterministic output; it enters the task error/retry path.

## 5. Evidence and provenance model

Each extraction is persisted in `resume_extractions` with `resume_id`, `extractor_version`, status, JSONB `extracted_data`, error details and timestamps. A unique constraint enforces one record for each resume/extractor-version pair. The current worker uses `r1-v1`.

Extracted fact objects can contain `evidence` and `confidence`. Normalized career entities also retain `source_resume_id` where the model supports it: experiences, education, projects, certifications and user skills. The R1 profile response resolves those resume IDs to a user-owned filename/source map.

There is no separate normalized `evidence` table in the inspected model set, and no many-to-many table connecting one canonical career fact to multiple supporting resumes. Therefore provenance today is per extraction JSON and a single source-resume reference per normalized row. It is not a full provenance graph.

The `skills` table canonicalizes names using lowercase plus whitespace normalization and a unique normalized-name constraint. It does not implement broad semantic synonym/entity resolution (for example, automatically equating all variants of a technology name).

## 6. Review, corrections and confirmation

The R1 API returns the profile, experiences, education, projects, certifications, skills and a source-resume evidence map. Users can save corrections through `PUT /r1/career-profile` and confirm through `POST /r1/career-profile/confirm`. The confirm endpoint rejects an empty profile. A subsequent edit clears the confirmed state and requires reconfirmation.

The worker protects a populated, user-confirmed profile. A subsequent resume still receives its own extraction record, but its extraction is not blindly applied over user-approved profile facts. For an unconfirmed profile, extraction persistence updates the profile and source-linked career entities.

This is profile-level human review and confirmation. It is not an extraction-review inbox with per-field accept/reject, side-by-side versions, conflict adjudication or a full audit history of each correction. Those are future capabilities.

## 7. Multi-resume behavior: safe preservation, not automatic merging

Multiple resumes can belong to one user. Each is independently stored, checksummed, processed and associated with a versioned extraction. For a profile that already contains confirmed content, the task persists the new resume's extraction JSON and leaves the confirmed profile unchanged.

That is a deliberate trust safeguard. It does not automatically deduplicate employment records across two resumes, rank contradictory dates, consolidate equivalent skills semantically, or attach multiple source references to one canonical fact. The user must review and edit the profile using the current profile workflow. A true merge engine requires explicit identity rules, field-level provenance, conflict policies and a review/acceptance UI.

## 8. Persistence and relationships

R1 SQLAlchemy entities:

| Table | Purpose | Key relationships |
|---|---|---|
| `users` | Account owner | Parent of resumes/profile/evidence |
| `resumes` | File metadata, checksum, archive/primary flags | FK `user_id` |
| `processing_jobs` | Queue/job lifecycle | FK `user_id`, nullable `resume_id` |
| `resume_extractions` | Versioned structured extraction | FK `resume_id`; unique resume + version |
| `career_profiles` | One summary/profile per user | Unique FK `user_id` |
| `experiences` | Employment facts | FK `user_id`, nullable `source_resume_id` |
| `education` | Education facts | FK `user_id`, nullable `source_resume_id` |
| `projects` | Project facts | FK `user_id`, nullable `source_resume_id` |
| `certifications` | Certification facts | FK `user_id`, nullable `source_resume_id` |
| `skills` | Shared normalized skill catalog | Unique `normalized_name` |
| `user_skills` | User-to-skill relation and proficiency/evidence notes | FK `user_id`, `skill_id`, nullable `source_resume_id` |

`career_profile_embeddings` is an embedding foundation introduced by migration 0002 and reconciled by 0003. Current R1 confirmation code computes a canonical profile snapshot hash and upserts a pending marker with model `pending-r1-foundation`, dimensions 0 and no embedding payload. This is not a populated vector index, pgvector deployment or production semantic retrieval.

Alembic revision chain in the inspected repository: `0001_initial_schema` → `0002_r1_profile_confirmation_embeddings` → `0003_r1_schema_reconciliation` → `0004_r2_target_role_gap` → `0005_learning_analytics`. This is the source migration chain; the live database revision was not queried in this review.

## 9. Worker lifecycle, retries and failure handling

The upload endpoint commits resume metadata and a queued processing job, then dispatches `process_resume_job.delay(job_id)`. The Celery task:

1. loads the job and ignores missing, succeeded or cancelled jobs;
2. marks it running, increments attempt count and commits start time;
3. loads the resume bytes from private storage;
4. extracts text and calls the configured extraction strategy;
5. persists extraction/profile data and verifies education persistence;
6. marks success and finish time;
7. on failure, rolls back, stores `PROCESSING_FAILED` and a bounded error message, retries with exponential countdown (60 seconds × 2^(attempt−1), capped at 900 seconds) while attempts remain below `max_attempts` (default 3), then marks terminal failure.

A special education-normalization recovery path reparses the source text and attempts deterministic education recovery before consuming normal retry budget. Retry endpoint accepts only failed or cancelled jobs and re-dispatches the same job. This is not a full idempotent/outbox design; duplicate task delivery and crash windows still deserve integration testing.

The `processing_jobs` row is the current operational record: status, attempts, max attempts, error code/message and lifecycle timestamps. No append-only per-stage event table or live stage trace was verified. Do not log resume text, evidence snippets, passwords, JWTs or provider secrets.

## 10. R2 consumption contract

R2 reads the user-scoped R1 career snapshot and requires both the career profile and job-description requirements to be explicitly confirmed before assessment. Users can review extracted requirement text, skill mapping and importance. Assessment records retain source/profile snapshot hashes and a scoring-rule version. User-facing classifications are matched, partial, missing and unknown.

R2 now generates persisted learning/project actions for missing and partial requirements. Users can track action status and revisit immutable assessment history. The current implementation is deterministic and evidence-oriented; it is not an LLM-based career judge or a production RAG/agent pipeline.

## 11. Source ownership map

- Upload, Resume Library, download/archive/delete/primary and job status: `app/main.py`.
- Format dispatch, DOCX/PDF parsing and OCR fallback: `app/document_ingestion.py`.
- Private filesystem path containment: `app/storage.py`.
- LLM schema, deterministic parser, validation, normalization and persistence: `app/resume_processing.py`.
- Celery orchestration, confirmed-profile preservation, retry and education recovery: `app/tasks.py`.
- Career profile read/update/confirm and evidence map: `app/r1_routes.py`, `app/r1_profile.py`.
- SQLAlchemy schema: `app/models/core.py`, `app/models/career.py`, `app/models/r2.py`.
- Runtime settings: `app/config.py`.
- R1 profile presentation: `frontend/app/r1/page.tsx`, `frontend/app/welcome/page.tsx`.
- R2 target roles, source lifecycle, requirement review, gap assessment and action plan: `app/r2_routes.py`, `app/models/r2.py`, `frontend/app/target-roles/page.tsx`.

## 12. Verification evidence and remaining work

Source files and migration definitions were inspected on the requested branch. The repository contains `backend/tests/r1_e2e_smoke.py`, `backend/tests/test_education_recovery.py` and `backend/tests/test_r1_profile_helpers.py`; test presence is not proof of execution. This documentation/UI update did not run pytest, Docker, migrations, browser acceptance or iPad tests.

Recommended next steps: add real PostgreSQL integration tests for constraints/transactions; Redis/Celery delivery and duplicate-task tests; persist stage-level events; classify provider quota/timeout/invalid-output errors; make upload UI accept DOCX consistently; add a preview experience; add per-fact provenance and conflict-aware multi-resume review; add durable object storage and file cleanup reconciliation; and measure OCR quality.


## 13. R2 — Career Intelligence MVP implementation update (28 December 2026)

### End-to-end data flow

```text
Authenticated user
    ↓
TargetRole
    ↓
RoleSource (pasted text or PDF/DOCX; SHA-256 content hash)
    ↓
Deterministic requirement extraction
    ↓
User review/correction of requirement text, skill mapping and importance
    ↓
Explicit source-level requirement confirmation
    ↓
Confirmed R1 profile + confirmed requirements
    ↓
GapAssessment + RequirementMatch rows
    ↓
CareerAction rows (learning / project / practice)
    ↓
User tracks not_started → in_progress → completed
    ↓
Immutable assessment history
```

### Important implementation decisions

- Requirement confirmation is stored on the source as `requirements_confirmed_at`; assessment creation returns HTTP 409 until confirmation exists.
- R1 remains the source of truth for candidate skills. R2 does not modify the confirmed R1 profile.
- Unknown requirements are not scored as missing. Users can map or leave them unknown during review.
- User-facing classes are matched, partial, missing and unknown. The weighted score excludes unknown requirements and is not a hiring probability.
- Career actions are generated deterministically from the assessment. Missing skills produce learning and project actions; partial skills produce strengthening actions. Priority follows required/preferred importance.
- Action progress is persisted separately from the immutable assessment snapshot.

### Source ownership

- R2 API and matching: `app/r2_routes.py`.
- R2 persistence: `app/models/r2.py`.
- Migration: `backend/alembic/versions/0014_r2_career_actions.py`.
- Workspace: `frontend/app/target-roles/page.tsx`.
- API/end-to-end acceptance: `backend/tests/r1_e2e_smoke.py`.
- Browser workflow: `backend/tests/ui_smoke.cjs`.

### Validation boundary

The branch has implementation and test updates, but this batch has not yet been executed in Docker or GitHub Actions. The earlier CI run passed lint/build, backend unit tests, fresh PostgreSQL migrations and PostgreSQL reliability tests, then failed at an outdated browser navigation selector. That selector is corrected; the updated R2 E2E and browser tests still need a successful run. Do not treat test definitions as test results.


## 14. R2 assessment snapshot integrity

A job-description source can be corrected after an assessment. Historical assessments must not silently change when that happens. Therefore each `RequirementMatch` stores the assessed requirement text, normalized skill and importance instead of relying on the mutable `RoleRequirement` row for display. `GapAssessment.requirements_snapshot_hash` fingerprints the complete reviewed requirement set; the source content hash continues to identify the original uploaded/pasted document, and the profile snapshot hash identifies the confirmed R1 candidate snapshot.

This creates three separate provenance boundaries:

- `source_content_hash`: original source document content;
- `requirements_snapshot_hash`: user-reviewed and confirmed interpretation of that source;
- `profile_snapshot_hash`: confirmed candidate profile used by the assessment.

Migration `0015_r2_assessment_snapshots` backfills per-match snapshots for existing assessments. Historical aggregate requirement hashes remain null when the old reviewed set cannot be reconstructed safely. The new E2E test edits a source after assessment and verifies that the old assessment response remains unchanged.

**Validation status:** migration and test changes are committed; execution is pending on the latest branch.

---

## Phase C — Guided engineering learning programme

The authoritative study sequence, module outcomes, exact repository source map, labs, interview checkpoints, Java/Spring comparisons and capstone requirements now live in:

- [Phase C — FuturePath AI Engineering Learning Programme](phase-c-engineering-learning-program.md)

Use that programme as the learning order. The Engineering Library remains the lesson catalogue and reference material; this programme defines how to study it and what evidence is required to complete each module.

**Learning standard:** read → trace source → draw execution/data flow → inspect tests → reproduce or reason through failure → compare with Java/Spring → answer interview questions without notes → teach back. Reading a lesson or revealing an answer is not proof of mastery.

The existing lesson catalogue is already substantial. Improve it incrementally where a lesson is generic, lacks an exact FuturePath source map, has an inaccurate implementation claim, or lacks a practical lab. Do not duplicate the whole curriculum or claim persisted mastery tracking unless it has been implemented and verified.

