# FuturePath implementation map

## FastAPI entry point and authentication

`app/main.py` creates the FastAPI application, configures CORS and the session middleware, defines registration/login/logout and resume endpoints, and registers the R1, R2, Architecture Explorer, Learning Analytics and Companion routers. The existing authenticated session is an HttpOnly cookie. The companion API independently validates that cookie against the configured JWT secret and resolves an active user from PostgreSQL.

## R1 implementation modules

- `app/r1_routes.py` exposes career-profile and resume-evidence workflows.
- `app/r1_profile.py` contains profile snapshot and profile helper logic.
- `app/document_ingestion.py` extracts text from supported resume documents.
- `app/resume_processing.py` coordinates resume processing and extraction.
- `app/tasks.py` contains Celery task entry points.
- `app/outbox.py` supports reliable dispatch of background work.
- `app/models/career.py` defines career profile, experience, education, certification, project, skill and extraction-related persistence models.

## R2 implementation modules

- `app/r2_routes.py` exposes target-role, job-description and career-gap workflows.
- `app/models/r2.py` contains R2 domain persistence models.
- `app/education_persistence.py` and `app/education_recovery.py` support learning-plan persistence and recovery.
- `app/learning_routes.py` exposes learning analytics endpoints.
- `app/models/learning.py` contains learning-session persistence.

## Architecture and learning endpoints

- `app/architecture_routes.py` exposes the authenticated architecture access check.
- `app/learning_routes.py` exposes learning analytics data.
- The frontend Architecture Explorer is under `frontend/app/architecture`.
- The Technical Mastery Library is under `frontend/app/architecture/mastery`.

## Frontend companion integration

- `frontend/app/ui/AuthenticatedShell.tsx` hosts the persistent application shell and mounts the companion.
- `frontend/app/ui/CareerCompanion.tsx` owns the avatar, drag/rest interaction and the chat panel.
- `frontend/app/lib/api.ts` provides same-origin authenticated API requests through the `/api` prefix.
- `frontend/app/globals.css` contains the shared companion and chat-panel styling.

## Companion AI modules

- `app/companion/routes.py` owns authenticated conversation APIs and server-sent-event streaming.
- `app/companion/provider.py` calls the configured OpenAI-compatible provider without exposing credentials to the browser.
- `app/companion/retrieval.py` ranks reviewed Markdown sections from the bundled project knowledge corpus.
- `app/companion/knowledge/` contains the allow-listed, version-controlled project knowledge sources.
- `app/models/companion.py` defines conversation and message persistence.
- `backend/alembic/versions/0018_companion_conversations.py` adds the companion persistence tables.

## Data and infrastructure boundaries

PostgreSQL is the system of record for application and conversation data. Redis/Celery support asynchronous product workflows. Companion v1 does not query resume files, extracted career profile records, target-role records, job descriptions, gap assessments or learning progress. The companion does not expose database, shell or arbitrary tool access.
