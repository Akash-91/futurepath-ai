export type ImplementationEvidence = {
  status: "implemented" | "partial" | "planned" | "conceptual";
  summary: string;
  sourceFiles: {label:string;path:string;reason:string}[];
  architectureDocs: {label:string;path:string}[];
  testFiles: {label:string;path:string;coverage:string}[];
  limitations: string[];
};

const file = (label:string,path:string,reason:string)=>({label,path,reason});
const doc = (label:string,path:string)=>({label,path});
const test = (label:string,path:string,coverage:string)=>({label,path,coverage});

export const implementationEvidence: Record<string,ImplementationEvidence> = {
  "docker": {
    status:"implemented",
    summary:"The local application is defined as a Docker Compose stack. This evidence describes the checked-in configuration, not proof that every deployment environment is currently healthy.",
    sourceFiles:[file("Compose stack","docker-compose.yml","Defines PostgreSQL 17, Redis 7, API, worker and frontend services; PostgreSQL host mapping 5433:5432; Redis AOF command; named data volumes and health checks."),file("Backend image","backend/Dockerfile","Backend container build definition."),file("Frontend image","frontend/Dockerfile","Next.js frontend container build definition."),file("Local deployment script","scripts/deploy-local.ps1","Local deployment workflow, backup and health-check orchestration.")],
    architectureDocs:[doc("Architecture Explorer implementation record","docs/architecture/architecture-explorer.md"),doc("Final HLD","docs/architecture/Final_HLD.md")],
    testFiles:[test("Backend tests","backend/tests","Backend test suite exists; inspect individual test modules for coverage. Compose configuration itself is not validated by these tests.")],
    limitations:["Compose health checks show dependency/container readiness, not end-to-end business correctness.","A local Compose deployment is not a production orchestrator or a multi-host high-availability design.","Do not run docker compose down -v during ordinary development; it deletes named volumes."]
  },
  "git": {
    status:"implemented",
    summary:"Git workflow is evidenced by repository branches and commit history. The lesson explains commands and synchronization behavior; it does not claim that Git operations are executed by the application.",
    sourceFiles:[file("Repository history","https://github.com/Akash-91/futurepath-ai/commits/feature/architecture-explorer","Inspect actual feature commits, merges and release history."),file("Engineering Library curriculum","frontend/app/architecture/mastery/foundation-tracks.ts","Git lessons covering object model, synchronization, merge/rebase and recovery.")],
    architectureDocs:[doc("Architecture Explorer implementation record","docs/architecture/architecture-explorer.md")],
    testFiles:[],
    limitations:["Branch names and commit examples are time-sensitive; re-check the active branch before using them in a walkthrough.","Git training exercises should be performed in a disposable repository, not against the only working copy."]
  },
  "pytest": {
    status:"partial",
    summary:"Pytest is used by the backend suite. The checked-in learning analytics tests include a FakeSession, so they are route/unit-style tests and do not prove real PostgreSQL concurrency or Redis/Celery integration.",
    sourceFiles:[file("Learning analytics routes","app/learning_routes.py","Session start, heartbeat, completion and aggregation endpoints."),file("Learning analytics model","app/models/learning.py","Persistent learning-session model."),file("Pytest configuration and dependencies","backend/requirements.txt","Backend test and runtime dependency declarations.")],
    architectureDocs:[doc("Learning analytics HLD/LLD","docs/architecture/learning-analytics-reading-intelligence.md"),doc("R1 implementation status","docs/architecture/r1-implementation-status.md")],
    testFiles:[test("Learning analytics route tests","backend/tests/test_learning_analytics.py","Uses a FakeSession for several route-level tests; not a real database integration suite."),test("Authentication registration tests","backend/tests/test_auth_registration.py","Registration/authentication scenarios; inspect assertions for exact coverage."),test("R1 profile helper tests","backend/tests/test_r1_profile_helpers.py","Pure/helper behavior for R1 profile logic."),test("R2 requirement extraction tests","backend/tests/test_r2_requirement_extraction.py","R2 requirement parsing/canonicalization scenarios.")],
    limitations:["A test file existing does not prove its latest run passed.","No full PostgreSQL-backed integration suite or Redis/Celery broker integration suite is established by these references.","Coverage percentage and CI pass status must come from the actual workflow run for the commit being discussed."]
  },
  "python": {
    status:"implemented",
    summary:"The application backend is Python and FastAPI. Python runtime lessons should connect language behavior to actual route, service, worker and model modules rather than claim every concept is used in production.",
    sourceFiles:[file("FastAPI application entry point","app/main.py","Application construction and router/middleware registration."),file("Configuration","app/config.py","Runtime settings and environment-backed configuration."),file("Celery application","app/celery_app.py","Worker application configuration."),file("Task definitions","app/tasks.py","Asynchronous task entry points."),file("Resume processing","app/resume_processing.py","Resume processing orchestration."),file("Database session","app/db/session.py","SQLAlchemy session and database connectivity.")],
    architectureDocs:[doc("Final HLD","docs/architecture/Final_HLD.md"),doc("R1 implementation record","docs/architecture/r1-complete-implementation.md")],
    testFiles:[test("Backend tests","backend/tests","Use individual test modules to connect Python behavior to tested contracts.")],
    limitations:["CPython internals, GIL behavior and interpreter optimizations are educational concepts unless a specific runtime dependency is shown in source.","Do not equate async syntax with non-blocking execution; blocking libraries still block the event loop."]
  },
  "redis": {
    status:"partial",
    summary:"Redis is configured as a Compose service and is used as the Celery broker/backend boundary described by the application configuration. Treat broker delivery semantics and durable business state separately.",
    sourceFiles:[file("Compose Redis service","docker-compose.yml","Redis 7 Alpine, append-only persistence command, named volume and redis-cli health check."),file("Celery application","app/celery_app.py","Celery configuration and broker/backend wiring."),file("Task definitions","app/tasks.py","Task execution and retry behavior.")],
    architectureDocs:[doc("Final HLD","docs/architecture/Final_HLD.md"),doc("R1 implementation record","docs/architecture/r1-complete-implementation.md")],
    testFiles:[test("Backend tests","backend/tests","The listed suite is not evidence of a dedicated Redis broker/worker integration test.")],
    limitations:["Redis persistence configuration is not equivalent to a fully tested broker recovery guarantee.","No dedicated Redis/Celery broker integration test suite is established by current evidence.","PostgreSQL remains the business source of truth; do not make Redis queue state the only record of a resume or assessment."]
  },
  "fastapi": {
    status:"implemented",
    summary:"FastAPI exposes the application API and registers product routers. Route-level behavior must be distinguished from the service and persistence layers.",
    sourceFiles:[file("Application entry point","app/main.py","Application construction and route registration."),file("R1 routes","app/r1_routes.py","Career profile and resume-related API surface."),file("R2 routes","app/r2_routes.py","Target-role and requirement analysis API surface."),file("Learning routes","app/learning_routes.py","Learning analytics endpoints."),file("Architecture routes","app/architecture_routes.py","Authenticated architecture workspace routes.")],
    architectureDocs:[doc("Final HLD","docs/architecture/Final_HLD.md"),doc("Architecture Explorer record","docs/architecture/architecture-explorer.md")],
    testFiles:[test("Architecture access tests","backend/tests/test_architecture_access.py","Access control scenarios for architecture routes."),test("R1 smoke test","backend/tests/r1_e2e_smoke.py","R1 end-to-end smoke coverage; not a full production acceptance suite.")],
    limitations:["An in-process TestClient request does not automatically test real external services.","A route being registered does not prove every authorization edge case has a test."]
  },
  "authentication": {
    status:"partial",
    summary:"Project documentation records password authentication, Google OAuth, stable internal user identity and ownership checks. Exact cookie/JWT lifecycle and production hardening must be verified against current security and configuration source before being described as complete.",
    sourceFiles:[file("Security implementation","app/security.py","Password/token/security primitives; inspect current implementation before asserting exact algorithms or claims."),file("Configuration","app/config.py","Environment-backed auth and cookie settings."),file("Application entry point","app/main.py","Authentication-related router and middleware registration.")],
    architectureDocs:[doc("R1 implementation status","docs/architecture/r1-implementation-status.md"),doc("Final HLD","docs/architecture/Final_HLD.md")],
    testFiles:[test("Authentication registration tests","backend/tests/test_auth_registration.py","Registration and authentication cases; does not by itself establish complete OAuth, expiry, logout and IDOR coverage.")],
    limitations:["Do not claim complete OAuth/JWT/cookie security review from registration tests alone.","Verify HttpOnly, Secure, SameSite, expiry, refresh/revocation and cross-user resource access separately.","Production secrets, callback allow-lists, CSRF posture, rate limits and audit coverage require explicit verification."]
  },
  "postgres": {
    status:"implemented",
    summary:"PostgreSQL is the relational persistence layer, represented by SQLAlchemy models and ordered Alembic migrations.",
    sourceFiles:[file("Database session","app/db/session.py","SQLAlchemy engine/session boundary."),file("Core models","app/models/core.py","Core identity and platform persistence models."),file("Career models","app/models/career.py","R1 career-profile and resume-related models."),file("R2 models","app/models/r2.py","Target-role and assessment persistence models."),file("Learning model","app/models/learning.py","Learning session persistence model."),file("Initial schema migration","backend/alembic/versions/0001_initial_schema.py","Initial relational schema."),file("R2 migration","backend/alembic/versions/0004_r2_target_role_gap.py","R2 schema changes."),file("Learning migration","backend/alembic/versions/0005_learning_analytics.py","Learning analytics schema changes.")],
    architectureDocs:[doc("Database LLD","docs/architecture/phase-1-database-lld.md"),doc("Final HLD","docs/architecture/Final_HLD.md")],
    testFiles:[test("Backend tests","backend/tests","A dedicated production-engine integration suite and migration-from-empty validation must be verified separately.")],
    limitations:["A model inventory is not a live database schema inspection.","Migration files existing does not prove they have been applied to the user's local database.","PostgreSQL concurrency, query plans, indexes and lock behavior require PostgreSQL-backed tests and measurements."]
  },
  "hld-lld": {
    status:"partial",
    summary:"FuturePath has HLD and LLD documents and source-linked architecture exploration. Some inventories are curated documentation rather than dynamically generated runtime introspection.",
    sourceFiles:[file("Architecture Explorer UI","frontend/app/architecture/page.tsx","Product-facing architecture exploration and section navigation."),file("Mastery curriculum","frontend/app/architecture/mastery/catalog.ts","HLD/LLD learning chapter definitions."),file("Compose topology","docker-compose.yml","Actual local service topology.")],
    architectureDocs:[doc("Final HLD","docs/architecture/Final_HLD.md"),doc("Database LLD","docs/architecture/phase-1-database-lld.md"),doc("Architecture Explorer implementation record","docs/architecture/architecture-explorer.md")],
    testFiles:[test("Architecture access tests","backend/tests/test_architecture_access.py","Access control only; not a completeness test for architecture documentation.")],
    limitations:["The explorer is not a live runtime topology or observability dashboard.","The database explorer is a curated inventory, not automatically generated ER metadata.","Execution traces should not be presented as real persisted events unless event persistence is implemented."]
  }
};
