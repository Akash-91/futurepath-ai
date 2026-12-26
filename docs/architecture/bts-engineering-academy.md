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
