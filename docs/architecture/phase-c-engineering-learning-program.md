# Phase C — FuturePath AI Engineering Learning Programme

**Branch:** `feature/development-phase-1-2`  
**Purpose:** Turn the delivered FuturePath AI codebase into a rigorous, source-backed engineering course for backend, distributed-systems, frontend and solution-architecture mastery.  
**Audience baseline:** Senior Java/Spring Boot engineer moving toward Solution Architect and AI Engineering responsibilities.  
**Learning rule:** FuturePath's implementation is the primary case study. Generic tutorials are supporting material, not the curriculum.

---

## 1. Outcomes and completion standard

At the end of Phase C, the learner must be able to:

1. Explain the complete request and data lifecycle of the product without relying on a generated explanation.
2. Navigate from a UI action to the frontend API client, FastAPI route, service/domain logic, SQLAlchemy model, PostgreSQL migration and tests.
3. Explain transaction boundaries, consistency guarantees, ownership invariants and schema evolution.
4. Explain asynchronous execution, Redis broker semantics, Celery delivery, retries, duplicate execution, idempotency, outbox dispatch and recovery.
5. Explain authentication separately from authorization, cookie/JWT trust boundaries, tenant isolation and relevant security limitations.
6. Explain the Next.js/React application lifecycle, server/client boundaries, state ownership and API integration.
7. Design, operate and troubleshoot the system using workload assumptions, failure models, observability, capacity, RTO/RPO and cost.
8. Compare each major choice with a credible Java/Spring Boot equivalent and defend when either approach is appropriate.
9. Identify what the repository actually implements, what tests cover, what has executed successfully, and what remains a proposal.
10. Complete a capstone architecture review and answer senior/architect interview questions with evidence.

**Completion is demonstrated, not self-declared:** a module is complete only after its code trace, practical lab, failure analysis, written explanation and oral/interview check are done.

## 2. Source-of-truth and accuracy rules

For every lesson, record:

- **Implementation status:** Implemented, Partial, Planned or Conceptual.
- **Source map:** exact repository files and the relevant functions/classes/routes/models/configuration.
- **Persistence map:** tables, foreign keys, unique/check constraints, indexes and Alembic revisions where relevant.
- **Execution map:** caller → callee → transaction/side-effect boundary → response/event.
- **Test map:** exact test file and scenario. A test definition is not proof that the test passed.
- **Runtime evidence:** command/log/CI run and commit SHA when execution has actually been observed.
- **Limitations:** missing guarantees, untested paths and operational risks.
- **Java comparison:** equivalent Spring component/pattern and differences in runtime semantics.
- **Decision record:** alternatives, trade-offs, conditions that would justify changing the design.

Never state that a feature is tested, validated or production-ready merely because source code or a test exists. Never call the current modular monolith a microservices architecture. Never describe JSONB embedding metadata as a production vector-search implementation.

## 3. How every lesson is taught

Each lesson follows the same sequence. Do not skip straight to interview answers.

1. **Problem and mental model** — what problem exists, why the concept was created, and what breaks without it.
2. **Fundamentals** — terminology, lifecycle, runtime behavior and a small independent example.
3. **FuturePath code walkthrough** — exact source path, function/class, call chain and relevant line references captured from the active branch at study time.
4. **End-to-end trace** — sequence diagram, API contract, data mutation, transaction boundary and external side effects.
5. **Internals** — framework/database/broker/runtime behavior that explains the observed result.
6. **Design alternatives** — at least two viable approaches, trade-offs and why the current one is or is not appropriate.
7. **Failure lab** — reproduce or reason through a realistic fault; identify detection, containment, retry and recovery.
8. **Java/Spring comparison** — map the concept to Spring MVC/WebFlux, Spring Security, JPA/Hibernate, transactions, Kafka, scheduling and deployment where relevant.
9. **Active recall** — answer questions before revealing model answers. Answers must include mechanism, invariants, trade-offs and product-specific evidence.
10. **Practical assignment** — inspect, run, test, diagram or implement a small isolated exercise.
11. **Teach-back** — explain the topic in your own words as if reviewing a production design.
12. **Exit check** — score understanding and list unresolved gaps before moving on.

### Suggested answer structure for interview questions

- Context/problem.
- Mechanism and lifecycle.
- Correctness invariant or guarantee.
- FuturePath example and source evidence.
- Failure mode and recovery.
- Trade-off and alternative.
- When the design should change.

A list of technology names is not a senior-level answer.

## 4. Curriculum sequence

The sequence follows dependency order: understand the request runtime, then persistence, then asynchronous execution and reliability, then identity, frontend, and whole-system architecture.

### Module 0 — System orientation and engineering workflow

**Goal:** Build one accurate mental model of FuturePath before studying individual technologies.

**Topics**
- Product domains: R1 resume/profile, R2 target roles and career intelligence, platform shell and learning/architecture surfaces.
- Repository layout, Python package layout, frontend layout, migrations, tests and Compose services.
- Modular monolith versus microservices.
- Synchronous request path versus asynchronous worker path.
- Source code versus tests versus CI evidence versus runtime state.
- Safe local development, configuration, logs and data-preservation boundaries.

**Repository map**
- `app/main.py`, `app/config.py`, `app/db/session.py`
- `app/r1_routes.py`, `app/r2_routes.py`, `app/tasks.py`
- `app/celery_app.py`, `app/outbox.py`, `app/job_claims.py`
- `docker-compose.yml`, `backend/alembic/versions/`, `backend/tests/`
- `frontend/app/lib/api.ts`, `frontend/proxy.ts`, `frontend/app/ui/AuthenticatedShell.tsx`

**Lab**
- Draw the container/component diagram and label PostgreSQL, Redis, API, worker, beat and frontend.
- Trace one resume upload from browser to completed extraction.
- Trace one target-role assessment from UI to persisted assessment and actions.

**Exit questions**
- Why is this a modular monolith rather than microservices?
- Which component owns durable business state?
- What is the difference between an API request succeeding and an asynchronous job completing?
- Which facts can be established from code, tests, CI and a live deployment respectively?

### Module 1 — Python runtime and FastAPI architecture

**Goal:** Understand the Python execution model and how FastAPI turns an HTTP request into application behavior.

**Topics**
- Python object model, mutability, identity/equality, scope, closures, decorators and imports.
- Type hints, Pydantic validation and serialization.
- ASGI, Starlette, middleware order, routing and lifespan.
- Event loop, coroutine, Task, sync endpoint threadpool and blocking I/O.
- Dependency injection, dependency caching and request-scoped resources.
- Route/controller responsibilities versus domain/service logic.
- Error mapping, status codes, response models and OpenAPI.
- SQLAlchemy Session lifecycle as a dependency, without sharing sessions across concurrent tasks.

**Repository map**
- `app/main.py` — app construction, middleware and router registration.
- `app/config.py` — environment-backed settings.
- `app/schemas.py` — request/response validation models.
- `app/r1_routes.py`, `app/r2_routes.py` — API boundaries.
- `app/r1_profile.py`, `app/resume_processing.py` — domain/application logic.
- `app/db/session.py` — database session lifecycle.
- `backend/tests/test_r1_profile_helpers.py`, `backend/tests/test_r2_requirement_extraction.py` and route tests.

**Required walkthrough**
- Follow a representative R2 request: route → current-user dependency → input validation → domain/service call → database transaction → response schema.
- Identify exactly where authorization happens and whether the route owns too much business logic.
- Explain what happens when validation fails, a database constraint fails or a downstream call times out.

**Labs**
- Write a small pure function test, a FastAPI TestClient route test and a dependency override.
- Demonstrate why a blocking call inside an async endpoint blocks the event loop.
- Compare FastAPI dependency injection with Spring constructor injection and request-scoped beans.

**Exit questions**
- What does ASGI provide that WSGI does not?
- When should a FastAPI endpoint be `async def` versus `def`?
- What does a dependency yield/cleanup pattern guarantee?
- Why is Pydantic validation not a substitute for authorization or database constraints?
- How do you prevent a SQLAlchemy Session from being shared across concurrent tasks?

### Module 2 — PostgreSQL, SQLAlchemy and Alembic

**Goal:** Understand the durable data model, transactional correctness and safe schema evolution.

**Topics**
- Relational modelling, normalization, ownership and referential integrity.
- SQLAlchemy 2.x declarative models, relationships, identity map and unit of work.
- Session lifecycle: add, flush, commit, rollback, expiration and close.
- ACID, MVCC, READ COMMITTED, REPEATABLE READ and SERIALIZABLE.
- Row locks, deadlocks, optimistic concurrency and uniqueness races.
- Foreign keys, unique/check constraints, indexes, JSONB and query plans.
- Alembic revision graph, upgrade/downgrade, data migrations and expand-migrate-contract.
- Connection pooling and aggregate connection budgets across API and worker processes.
- Backup, restore, WAL, PITR, RPO and RTO.

**Repository map**
- `app/db/session.py`, `app/db/base.py`
- `app/models/core.py`, `app/models/career.py`, `app/models/r2.py`, `app/models/learning.py`
- `backend/alembic/env.py` and `backend/alembic/versions/`
- Important recent revisions: `0010_r1_multi_resume_reconciliation.py` through `0017_resume_scoped_career_profiles.py`.
- `backend/tests/test_r1_postgres_reliability.py` and migration-related test/acceptance scripts.

**Required walkthrough**
- Trace one R1 resume/profile write and one R2 assessment write.
- Build an ERD from actual models and migrations, not only an old architecture diagram.
- Explain the exact unique and foreign-key constraints that protect ownership and per-resume isolation.
- Review migration 0017 as a data migration: existing profile assignment, facts/skills scoping, evidence pointer handling, profile seeding and deletion behavior.

**Labs**
- Use two PostgreSQL sessions to reproduce a lost-update or uniqueness race.
- Compare READ COMMITTED and REPEATABLE READ with a transaction timeline.
- Use `EXPLAIN (ANALYZE, BUFFERS)` on a representative query.
- Create a disposable migration exercise: upgrade from the previous revision, verify data, and test restore/rollback strategy without touching the working database.

**Exit questions**
- What is the difference between flush and commit?
- Why does PostgreSQL need MVCC and VACUUM?
- Why is a check-then-insert uniqueness check unsafe under concurrency?
- What does a row lock protect that an MVCC snapshot does not?
- Why is a migration with a data backfill more dangerous than adding a nullable column?
- How do you budget connections across API replicas and Celery worker processes?

### Module 3 — Redis, Celery and background processing

**Goal:** Understand how work leaves the request thread, is delivered to a worker and reaches a durable terminal state.

**Topics**
- Redis data structures and persistence; broker role versus database role.
- Celery app, task registration, producer, broker, worker, acknowledgement and result backend.
- Queue routing, concurrency, prefetch, visibility/acknowledgement semantics and late acknowledgement.
- Task lifecycle and durable processing-job state.
- Retry classification, exponential backoff, jitter, max retries and poison messages.
- Idempotent task design and duplicate delivery.
- Worker shutdown, process loss, time limits, leases and stale-job recovery.
- Polling/status endpoints and frontend progress feedback.

**Repository map**
- `app/celery_app.py` — Celery application configuration.
- `app/tasks.py` — task entry points.
- `app/job_claims.py` — processing-job claim/lease behavior.
- `app/resume_processing.py`, `app/document_ingestion.py` — processing work.
- `app/config.py`, `docker-compose.yml` — broker, worker and service configuration.
- `backend/tests/test_r1_postgres_reliability.py`, `backend/tests/r1_e2e_smoke.py`.

**Required walkthrough**
- Trace upload → durable processing job → dispatch → Redis → worker → extraction → database state → UI status.
- Identify what Redis stores and what PostgreSQL stores.
- Read the actual Celery configuration before asserting acknowledgement or retry semantics.

**Labs**
- Stop Redis and observe producer/dispatcher behavior.
- Stop a worker after a job is claimed; inspect lease expiry and recovery.
- Deliver the same task twice and verify that durable state and extracted records remain correct.
- Compare eager task tests with real broker/worker integration tests.

**Exit questions**
- Why is Redis not the source of truth for a resume's processing state?
- What is at-least-once delivery?
- Why is exactly-once execution not a safe assumption?
- How do acknowledgement timing and worker crashes affect duplicate execution?
- How do you distinguish transient errors from permanent input failures?

### Module 4 — Transactional outbox and distributed reliability

**Goal:** Understand and defend the database-to-broker consistency boundary.

**Topics**
- Dual-write failure: database commit succeeds but broker publish fails, and vice versa.
- Outbox row written in the same DB transaction as business state.
- Dispatcher polling, claiming, leasing, publish, acknowledgement and retry.
- At-least-once delivery and consumer idempotency.
- Event identity, deduplication and ordering.
- Stale-job recovery and reconciliation.
- Sagas and compensating actions versus database rollback.
- Backpressure, queue age, retry storms, circuit breakers and bulkheads.

**Repository map**
- `app/outbox.py`
- `app/education_persistence.py`, `app/education_recovery.py` (inspect their precise scope before generalizing to resume processing).
- `app/job_claims.py`, `app/tasks.py`, `app/celery_app.py`
- `backend/alembic/versions/0011_r1_transactional_outbox.py`, `0012_r1_worker_leases.py`
- `backend/tests/test_education_recovery.py`, `backend/tests/test_r1_postgres_reliability.py`

**Required walkthrough**
- Establish which workflows write outbox events today. Do not infer that every Celery task is outbox-dispatched.
- Draw the commit/publish/mark-dispatched failure timeline.
- Identify the actual idempotency boundary and what happens if the dispatcher crashes after publishing but before marking the event dispatched.

**Labs**
- Inject failure before publish, after publish and before dispatch acknowledgement.
- Demonstrate duplicate event publication and safe consumer behavior.
- Design an operator recovery procedure for a stuck outbox event and a stale processing job.

**Exit questions**
- Why does an outbox solve the dual-write problem but not provide exactly-once delivery?
- What is the difference between an outbox event and a Celery task message?
- What must be idempotent: the dispatcher, the consumer, or both?
- When is a saga appropriate, and why is compensation not rollback?

### Module 5 — Authentication, authorization and security

**Goal:** Understand identity and trust boundaries from browser to API and data access.

**Topics**
- Password hashing, credential lifecycle and OAuth 2.0 / OpenID Connect.
- JWT structure, signing, expiry, claims, algorithm validation and key rotation.
- HttpOnly, Secure, SameSite cookies and CSRF.
- Authentication versus authorization; user ownership and IDOR/BOLA.
- Next.js optimistic navigation gate versus authoritative FastAPI verification.
- CORS versus authorization.
- Upload security, PII handling, secrets, audit and data retention.
- Threat modelling across browser, API, database, Redis, worker, file storage and model provider.

**Repository map**
- `app/security.py`, `app/main.py`, `app/config.py`
- `frontend/proxy.ts`, `frontend/app/ui/AuthenticatedShell.tsx`, `frontend/app/lib/api.ts`
- `backend/tests/test_auth_registration.py`, auth and ownership tests.
- `docs/architecture/bts-engineering-academy.md` — current authentication implementation notes and known limitations.

**Required walkthrough**
- Trace registration, login, protected page navigation, `GET /auth/me`, protected API access and logout.
- Explain which check is optimistic and which one validates the JWT and user.
- Review resource ownership predicates on resume, profile, target role, source, assessment and action endpoints.

**Labs**
- Use two test users and build an IDOR test matrix.
- Inspect cookie flags and reason about CSRF for state-changing requests.
- Demonstrate why deleting a cookie does not revoke a copied stateless JWT.

**Exit questions**
- What is the difference between OAuth 2.0 and OpenID Connect?
- What does an HttpOnly cookie protect against, and what does it not protect against?
- Why is CORS not an authorization control?
- How do you implement user-level data isolation consistently?
- What are the trade-offs of stateless JWT versus server-side sessions?

### Module 6 — Next.js, React and frontend architecture

**Goal:** Understand how the browser UI, application shell and backend API cooperate.

**Topics**
- React component model, props/state, hooks, effects and rendering.
- Server Components versus Client Components and the Next.js App Router.
- Routing, layouts, loading/error states and route protection.
- Browser-to-Next.js API proxy/rewrite and cookie forwarding.
- API client behavior, request cancellation, caching and error mapping.
- Form state, optimistic updates, polling and async job feedback.
- Accessibility, responsive layout, component boundaries and frontend testing.
- Frontend build, lint, type checking and production image.

**Repository map**
- `frontend/app/layout.tsx`, `frontend/proxy.ts`, `frontend/next.config.mjs`
- `frontend/app/lib/api.ts`
- `frontend/app/ui/AuthenticatedShell.tsx`, `frontend/app/ui/PageStates.tsx`
- `frontend/app/r1/page.tsx`, `frontend/app/resumes/page.tsx`, `frontend/app/target-roles/page.tsx`
- `frontend/app/architecture/mastery/page.tsx`, `study-lesson.tsx`

**Required walkthrough**
- Trace a click from a React event handler through `apiFetch`, Next.js rewrite/proxy and FastAPI response back into component state.
- Explain why browser `localhost` and container DNS names refer to different network contexts.
- Identify server/client boundaries and why a component requires `'use client'`.

**Labs**
- Trace loading, success, empty and error states for one R1 or R2 page.
- Add a small component test or browser assertion in an isolated branch.
- Diagnose a deliberately broken API base path or stale frontend build.

**Exit questions**
- What causes a React component to re-render?
- What is the difference between Server and Client Components?
- Why should the browser call same-origin `/api` rather than a Docker service hostname?
- What is the difference between a route guard and backend authorization?
- How do you prevent stale asynchronous responses from overwriting newer UI state?

### Module 7 — System design, operations and Solution Architect practice

**Goal:** Move from understanding components to designing and operating the whole system.

**Topics**
- Functional requirements, quality attributes and measurable NFRs.
- Workload modelling, throughput, concurrency, Little's Law and capacity budgets.
- Modular monolith versus service extraction decision framework.
- API, data, event and deployment architecture.
- Caching, queues, load balancing, object storage and database scaling.
- Timeouts, retry budgets, circuit breakers, bulkheads and graceful degradation.
- Logs, metrics, traces, correlation IDs, SLIs, SLOs, error budgets and incident response.
- Docker/Compose and a proportionate Azure deployment topology.
- Backup/restore, RPO/RTO, secrets, network boundaries, cost and FinOps.
- ADRs, technical governance, migration strategy and architecture communication.

**Repository map**
- `docs/architecture/Final_HLD.md`, `docs/architecture/HLD_roadmap.md`
- `docs/architecture/architecture-explorer.md`
- `docs/architecture/phase-1-database-lld.md`
- `docs/architecture/bts-engineering-academy.md`
- `docker-compose.yml`, Dockerfiles, workflow files and deployment scripts.
- `app/config.py`, health endpoints, task/job state and test suites.

**Labs**
- Estimate peak API concurrency, worker throughput, PostgreSQL connections and queue backlog using explicit assumptions.
- Design an Azure MVP topology with network, identity, data, secrets, observability, backup and deployment rollback.
- Run a failure tabletop: Redis outage, worker crash, PostgreSQL saturation, expired JWT and malformed resume.
- Write an ADR for one architecture choice and define what evidence would trigger a change.

**Exit questions**
- Which NFRs drive the current architecture?
- When would you extract a module into a service?
- How do you calculate queue capacity and detect a worker bottleneck?
- What is the difference between availability, durability and recoverability?
- Define an SLI, SLO, SLA, RPO and RTO for resume processing.
- How would you reduce cost without weakening critical reliability guarantees?

## 5. Cross-cutting testing curriculum

Testing is not a final module to memorize; it is part of every module.

| Test layer | What it proves | What it does not prove |
|---|---|---|
| Pure unit test | Deterministic function or domain rule | Framework/database/broker integration |
| FastAPI TestClient with overrides | HTTP contract, validation and dependency behavior | Real PostgreSQL locking, migration or broker behavior |
| PostgreSQL integration | SQL, constraints, transactions, JSONB, locks and migrations | Browser workflow or real broker delivery |
| Redis/Celery integration | Broker dispatch, worker lifecycle, retries and duplicate delivery | Full user journey |
| Browser/E2E | Critical user-visible flow across UI/API/services | Every concurrency and infrastructure failure |
| CI workflow | Checks executed for a specific commit when a successful run is inspected | Runtime health outside that run |
| Restore drill | Recoverability for the tested backup and procedure | Guaranteed recovery under every disaster |

Every module must identify the test layer that supports its claims and explicitly call out missing evidence.

## 6. Capstone — Explain and defend FuturePath end to end

Produce these artifacts:

1. **Context and container diagram** — actors, frontend, API, PostgreSQL, Redis, worker, beat, file storage and external model provider.
2. **R1 sequence diagram** — resume upload through asynchronous extraction and confirmed profile.
3. **R2 sequence diagram** — target role, JD source, requirement confirmation, assessment snapshot and career actions.
4. **ERD** — generated/verified from current models and migrations, including per-resume profile ownership.
5. **State diagrams** — resume processing job, outbox event and career action.
6. **Security data-flow diagram** — identity, cookie, authorization, PII and provider trust boundaries.
7. **Reliability review** — dual-write, duplicate delivery, retry, lease expiry, recovery and restore.
8. **Capacity and deployment design** — assumptions, bottlenecks, observability, RPO/RTO and cost.
9. **ADR set** — modular monolith, PostgreSQL as source of truth, Celery/Redis, outbox and auth/session design.
10. **Interview defence** — explain each diagram, challenge assumptions and answer follow-up failure scenarios.

## 7. Progress rubric

Score each topic from 0 to 4:

- **0 — Unfamiliar:** cannot explain the terms.
- **1 — Recognition:** can define the concept but cannot explain execution.
- **2 — Working understanding:** can trace the code and explain the normal path.
- **3 — Engineering competence:** can diagnose failure modes, test invariants and defend trade-offs.
- **4 — Architecture mastery:** can design alternatives, quantify impact, explain operational consequences and teach the topic.

A module is complete when every critical topic reaches at least level 3. The capstone should demonstrate level 4 across the system boundaries.

## 8. Session format and study cadence

Use focused sessions rather than reading the whole library passively:

- 10 minutes — recall previous lesson without notes.
- 20–30 minutes — fundamentals and internals.
- 30–45 minutes — trace FuturePath source and draw the flow.
- 20–30 minutes — lab or failure scenario.
- 15 minutes — interview questions and teach-back.
- 5 minutes — update the learning log with confidence, evidence and next gap.

A session may span multiple days. Do not advance because a page was read; advance when the learner can explain and demonstrate the concept.

## 9. Current learning-product limitations

The Engineering Library already contains extensive topic-specific lessons, interview answers, practical drills, external references, and implementation-evidence metadata. It is not necessary to rewrite every existing lesson.

The current lesson component presents lesson content and collapsible interview answers, and can reveal all answers. This is useful reference material, but it is not by itself a complete mastery system: a durable per-topic assessment, spaced-repetition schedule, answer scoring and persisted mastery state must not be claimed unless implemented and verified.

This Phase C document provides the authoritative learning order and completion contract. Existing lesson content should be improved incrementally where it is generic, inaccurate, lacks FuturePath source mapping, or lacks a practical exercise. Prefer focused content corrections over duplicating the curriculum.

## 10. First study session

Start with **Module 0: System orientation**. Before studying FastAPI, be able to draw the complete FuturePath topology and trace one synchronous request and one asynchronous workflow. Then proceed to Module 1.

The learner's first deliverable is a one-page explanation of:
- What FuturePath does in R1 and R2.
- What each running container is responsible for.
- Which component owns durable state.
- How the resume upload reaches the worker.
- How the browser receives processing status.
- Where the key security and transaction boundaries sit.

Do not begin R3 embeddings/RAG/agents until this foundation is complete.