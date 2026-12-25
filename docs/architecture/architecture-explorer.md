# Architecture Explorer — implementation record

## Purpose

The `/architecture` workspace is the authenticated, developer-only Behind the Scenes area for FuturePath AI. It provides source-backed navigation through the current Next.js, FastAPI, PostgreSQL, Redis/Celery, R1 and R2 implementation.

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

The backend endpoint `GET /architecture/access` requires:
1. A valid active-user JWT session cookie.
2. The user's immutable UUID to be present in `ARCHITECTURE_EXPLORER_ALLOWED_USER_IDS`.

Use comma-separated UUIDs in the backend `.env`. Retrieve the intended developer account UUID from the authenticated `GET /auth/me` response. Do not use email addresses for this allowlist: password registration currently does not establish email ownership.

An empty allowlist denies access to everyone. Restart/rebuild the API after changing the environment.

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

## Verification

The source changes are committed to `feature/architecture-explorer`. The repository's current R1 workflow is configured for pushes to `main` and pull requests targeting `main`; it does not automatically run for a feature-branch push. Run the frontend build/lint and backend pytest suite locally, or open a pull request targeting `main`, before treating the feature as CI-verified.
