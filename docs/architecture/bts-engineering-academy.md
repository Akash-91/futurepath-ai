# Behind the Scenes — Engineering Academy and Interview Readiness

**Branch:** feature/architecture-explorer  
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
