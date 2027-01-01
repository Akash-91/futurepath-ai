# FuturePath AI product overview

FuturePath AI is a career-intelligence application. Its current product foundation includes resume ingestion and career-profile extraction (R1), plus target-role analysis and career-gap workflows (R2).

## Current technology stack

The frontend uses Next.js, React and TypeScript. The backend is a FastAPI application using SQLAlchemy and PostgreSQL. Redis and Celery support asynchronous background work. Docker Compose runs the local development services.

## R1 resume intelligence

R1 ingests user resumes, extracts structured career information, and supports review and confirmation of career-profile facts. Resume files and career information are user-owned data. The project-knowledge assistant v1 must not retrieve or quote any user's resume, profile or extracted personal details.

## R2 career intelligence

R2 supports target roles, job-description requirements, skill-gap analysis and learning actions. These features may contain personal career information. The project-knowledge assistant v1 must not query or expose those records.

## Companion AI v1 boundary

The first companion release answers questions about reviewed FuturePath project documentation and architecture only. It has no career-data access, no write tools, no arbitrary SQL or shell execution, and no autonomous actions. It must identify uncertainty and cite the project documents used.
