# Architecture Explorer — implementation record

## Purpose

The `/architecture` workspace is the authenticated Behind the Scenes area for FuturePath AI. It provides source-backed navigation through the current Next.js, FastAPI, PostgreSQL, Redis/Celery, R1 and R2 implementation.

## Baseline

- Base branch: `feature/career-profile-mvp`
- Baseline commit: `b422ecebce8506a9134f2e6087b9cbbe0f202ffc`
- Explorer branch: `feature/architecture-explorer`

The catalog describes the repository baseline, not a live runtime topology or health monitor. Source files remain authoritative.

## Current screens

- Architecture overview: clickable component map and architecture summary.
- Resume processing flow: ordered, source-linked R1 processing stages.
- Components: responsibility, rationale, dependencies, source files, APIs, tables, errors, recovery, security, tests, alternatives and trade-offs.
- Database explorer: inventory of the 16 SQLAlchemy application tables and migration links.
- API explorer: route inventory from the FastAPI application and R1/R2 routers.
- Testing & CI: test-file catalog and workflow reference.
- Architecture decisions: summarized ADR-style decisions linked to the existing decision document.
- Execution traces: explicitly reports the missing stage-level event history; it does not fabricate resume IDs or events.

## Access control

The Architecture Explorer is currently available to every authenticated, active FuturePath account.

- `GET /architecture/access` validates the existing JWT session cookie.
- The backend verifies that the account exists and is active.
- No UUID allowlist or developer role is required at this stage.
- Unauthenticated, expired-session and inactive-account requests are rejected.
- This is not a public anonymous endpoint.

### Future role-based authorization

When role management is introduced, add an explicit account role (for example, `USER`, `DEVELOPER`, `ADMIN`) and enforce the desired policy on the backend. The frontend may hide navigation for presentation, but backend authorization must remain authoritative. Do not treat a client-side role flag as security.

## Current implementation boundaries

- No new application database table or migration is introduced by this initial Explorer UI.
- No new frontend graph dependency is introduced; the overview uses accessible clickable React nodes and CSS layout/animation.
- The Explorer does not query other users' resume records.
- Execution traces are not yet stage-level. The existing `processing_jobs` row provides coarse job state and timestamps only.
- The Explorer does not yet query GitHub Actions dynamically or calculate test coverage.
- API request/response schema rendering is not yet complete; the API screen is an endpoint inventory with source links.

## Next engineering phases

1. Add append-only `processing_job_events` persistence and instrument upload, dispatch, worker, extraction, persistence, retry and completion boundaries.
2. Add a user-scoped execution trace API and real event timeline.
3. Derive database metadata and ER relationships from SQLAlchemy/Alembic metadata rather than maintaining a manually curated summary.
4. Enrich API pages with request/response schemas, auth requirements, error contracts, caller and test links.
5. Add live CI run status and test-to-feature traceability.
6. Expand ADRs with explicit status, date, owners and supersession relationships.
7. Introduce backend-enforced role-based authorization when user roles are implemented.

## Verification

The source changes are committed to `feature/architecture-explorer`. Run the frontend build/lint and backend pytest suite locally before treating this change as verified.


## Learning analytics and reading intelligence

The knowledge centre now records authenticated learning visits through app/learning_routes.py and the learning_sessions table (migration 0005). ReadingCoach sends sequence-numbered active-time heartbeats, max progress and interaction counts; the API caps reported time against server-observed elapsed time. A completion check stores only a completion marker and reflection character count—not the learner's written explanation or notebook content. The personal dashboard is /architecture/learning-analytics.

This is personal engagement telemetry, not proof of attention or mastery. Current aggregate metrics include visit count, total active seconds, average and median active seconds per visit, completed checks, distinct topics and last viewed time. Local browser build, migration, authenticated API integration and cross-device verification are pending. Detailed contract and limitations: docs/architecture/learning-analytics-reading-intelligence.md.


## 2026-12-26 — Welcome dashboard visual refresh

- Reworked the authenticated welcome workspace toward the FuturePath reference direction: persistent dark indigo navigation, lavender/paper surfaces, violet primary actions, restrained coral accents, rounded module cards and a career-journey overview.
- Added direct navigation to R1 Career Profile, R2 Target Roles, Architecture Explorer, Resume Workspace, Learning Plan, Interview Prep and Learning Insights.
- Added R1/R2/Architecture Explorer overview cards. R1 status is derived from the existing profile-confirmation and resume state; no fabricated R2 readiness or skill-gap metrics are shown.
- Updated the shared visual tokens and workspace surfaces to an indigo/lavender palette. This is a first product-wide styling pass; individual specialist pages still require visual regression review.
- Refined CareerCompanion into a contextual quick-navigation panel and removed its reference to the missing `/mascot.webp` asset. The current branch contains the component, but no matching mascot asset or separately identifiable creature branch/commit was found. The dashboard currently uses a branded abstract companion mark as a temporary fallback, not the original character artwork.
- Validation status: GitHub Actions run 51869220849 was in progress at the time of this documentation update. No local build, browser visual regression, or mobile-device verification has been performed by the assistant.


## One-command local Docker deployment

Run from PowerShell in the repository:

```powershell
.\scripts\deploy-local.ps1
```

The script verifies the expected feature branch and refuses to pull when the working tree has local modifications. It pulls the latest pushed commit, validates Compose configuration, starts PostgreSQL and Redis, creates a timestamped custom-format PostgreSQL backup under `backups/`, builds API/worker/frontend images, starts the Compose stack, and checks frontend/API HTTP responses. The API service's existing Compose startup command applies Alembic migrations before starting Uvicorn.

Options:
- `-SkipGitPull`: deploy the already checked-out source without pulling.
- `-SkipDatabaseBackup`: skip the pre-deployment database backup (not recommended).
- `-NoCache`: rebuild images without Docker build cache.

Safety: the script does not run `docker compose down -v`, delete named volumes, reset the database, or automatically commit/push uncommitted source changes. The developer pushes reviewed code to GitHub; the local script pulls that pushed code and deploys it. If the build fails, it stops before recreating the application stack. A successful image build alone is not treated as a successful runtime deployment; HTTP checks and container status are also reported.

## Engineering Academy expansion

The BTS workspace now includes two linked learning routes:

- `/architecture/interview-handbook` — source-backed product narrative and deep dives across Python/CPython, testing, authentication/security, PostgreSQL, distributed processing, AI/ML and HLD/LLD.
- `/architecture/testing-mastery` — practical Pytest and testing architecture guide covering fixtures, parametrization, dependency overrides, monkeypatching, HTTPX, real PostgreSQL, Redis/Celery, Playwright and CI.

The Testing & Quality page links to these routes. The scope, evidence rules, current authentication facts and hardening backlog are documented in `docs/architecture/bts-engineering-academy.md`.

These pages are educational content, not runtime health checks. Implemented code, test presence, successful execution and deployment verification must remain separate states. The current FakeSession-based tests are not PostgreSQL integration tests; workflow configuration is not proof of a passing run.
