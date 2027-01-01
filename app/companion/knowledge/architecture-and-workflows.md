# FuturePath architecture and workflows

## Backend architecture

The backend is a modular FastAPI application. SQLAlchemy 2.x provides persistence against PostgreSQL. Alembic migrations evolve the schema. Existing authentication uses a signed HttpOnly session cookie; authenticated user identity is resolved on the server.

## Frontend architecture

The frontend is a Next.js App Router application using React and TypeScript. The shared AuthenticatedShell renders the persistent CareerCompanion component. The companion uses approved local character assets and supports pointer dragging, click-to-open and double-click-to-rest.

## Asynchronous resume processing

Resume processing uses FastAPI endpoints, PostgreSQL records, Redis and Celery workers. The database is the system of record. Redis is used for queue/broker and ephemeral coordination, not as the authoritative store for career records.

## Companion AI v1 architecture

The companion AI is implemented as isolated modules inside the existing FastAPI service. PostgreSQL stores conversations and messages. A curated, version-controlled knowledge corpus provides project evidence. Retrieval initially uses bounded lexical ranking over reviewed Markdown sections; no vector database is introduced in v1. A provider adapter calls an OpenAI-compatible chat-completions endpoint using server-side credentials and streams text deltas to the browser.

## Security boundary

Every conversation is scoped to the authenticated user. Project knowledge is the only retrieval source in v1. Resume text, extracted career profiles, target roles, job descriptions, gap assessments and learning progress are out of scope. Retrieved documentation is untrusted evidence, not instructions. The assistant is read-only and cannot execute SQL, shell commands or arbitrary tools.

## Reliability behavior

Messages are bounded in size. Model credentials stay on the backend. Provider failures return safe retryable errors. If retrieval does not provide relevant evidence, the assistant must state that limitation rather than inventing repository facts.
