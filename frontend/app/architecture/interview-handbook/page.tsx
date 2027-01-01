import Link from "next/link";

const sections = [
  {
    id: "product",
    title: "01 · Explain FuturePath as a product and an engineering system",
    intro: "An interview answer must connect user value, domain rules, architecture and delivery decisions. Do not start by listing technologies.",
    blocks: [
      ["Product problem", "A career profile is not just a parsed CV. FuturePath first establishes a user-owned, evidence-backed career profile (R1), then compares that confirmed profile with target-role requirements (R2). The product must distinguish a fact extracted from a resume, an inference, and a recommendation."],
      ["R1 — trusted career profile", "A user registers or signs in, uploads a PDF, the API validates and stores it, creates a processing job, dispatches asynchronous work, and the worker extracts/normalizes structured career data. The user reviews, corrects and confirms the profile. Confirmation is a domain boundary: later extraction must not silently overwrite user-approved data."],
      ["R2 — explainable target-role assessment", "A user defines a target role and supplies role requirements. The system normalizes requirements and compares them with confirmed profile evidence. Results distinguish strong, partial, adjacent, missing and unknown evidence. Unknown is not equivalent to absent skill. Assessments should be versioned and reproducible."],
      ["Why modular monolith first?", "The current team and workload do not justify independent service deployment. A modular FastAPI application keeps transactions, debugging and local development simpler while preserving domain boundaries. Extract a service only when independent scaling, deployment cadence, fault isolation, team ownership or technology constraints create measurable value."],
      ["How to present status honestly", "R1/R2 source and documentation are not proof that every deployment is healthy. State separately what is implemented in code, what is covered by tests, what passed in CI, what is deployed, and what remains planned."],
    ],
  },
  {
    id: "python",
    title: "02 · Python, CPython and FastAPI beyond the basics",
    intro: "Be able to explain Python semantics and the runtime behaviour that matters in a long-lived API and worker process.",
    blocks: [
      ["Object model and mutability", "Names bind to objects; assignment does not copy. Identity (is), equality (==), mutability and hashability are separate contracts. Mutable defaults are created once at function definition time. Shallow copies retain nested references. These details matter for shared state, caches, request data and dictionary keys."],
      ["Scope, closures and decorators", "LEGB is Local, Enclosing, Global, Builtins. Closures retain bindings. Decorators wrap callables; functools.wraps preserves metadata and __wrapped__, which helps framework introspection. Decorator order changes behaviour. Descriptors explain bound methods and properties."],
      ["CPython execution and memory", "CPython compiles source through parsing/AST and code objects to bytecode, then executes it in the interpreter. Bytecode is version-specific. CPython primarily uses reference counting plus cyclic garbage collection. Do not claim every Python implementation has the same memory model. Diagnose with profiling and allocation tools before micro-optimizing."],
      ["GIL and concurrency choices", "The traditional CPython GIL limits simultaneous execution of Python bytecode by threads in one interpreter, but threads still help with I/O-bound concurrency. Use processes for CPU-bound Python work when process overhead is justified. Asyncio is cooperative concurrency: tasks yield at await points; blocking calls inside an async route block the event loop."],
      ["Async FastAPI design", "Use async def when the call path uses non-blocking async I/O. A synchronous def endpoint is run by FastAPI in a threadpool. Do not call blocking libraries from the event loop. Bound concurrency, set timeouts, propagate cancellation, and avoid unbounded create_task usage. Async does not make CPU-heavy work faster."],
      ["Pydantic and dependency injection", "Pydantic validates and parses external data into typed models; it is not a replacement for database constraints or domain authorization. FastAPI dependencies compose request-scoped concerns such as DB sessions and current-user resolution. Keep domain logic testable outside HTTP handlers."],
      ["SQLAlchemy session lifecycle", "A Session is a unit-of-work and identity map, not a global connection. Keep its lifetime bounded to a request/task. Understand flush versus commit, rollback after failure, lazy loading, transaction boundaries and why a session must not be shared concurrently between tasks."],
    ],
  },
  {
    id: "testing",
    title: "03 · Pytest and testing architecture — not just basic FastAPI tests",
    intro: "The current repository has meaningful starting tests, but it is not yet a comprehensive production test strategy. The existing TestClient tests with FakeSession validate route behaviour; they do not prove PostgreSQL semantics.",
    blocks: [
      ["Pytest fundamentals", "Pytest discovers test_*.py and *_test.py files and test_ functions/classes. Assertions are rewritten for useful failure output. Fixtures arrange dependencies and cleanup; scopes are function, class, module, package and session. Parametrize covers input matrices. monkeypatch replaces a dependency or environment value for a test and restores it afterwards."],
      ["Fixture design", "Prefer function-scoped fixtures for isolation. A DB fixture should create a known schema/state and roll back or dispose resources. Avoid order-dependent tests and shared mutable fixtures. Use factories/builders for readable domain objects. Keep fixture setup explicit: hidden autouse fixtures can make failures difficult to diagnose."],
      ["FastAPI TestClient and dependency_overrides", "TestClient exercises the ASGI application in-process and verifies HTTP status, headers, cookies, validation and response contracts. Override get_db or another dependency to inject a controlled test dependency. Always clear app.dependency_overrides after the test. A FakeSession is useful for focused route logic but cannot validate SQL generated by SQLAlchemy, constraints, isolation, locking or migrations."],
      ["Unit versus integration", "Unit tests isolate pure functions and domain decisions. Integration tests connect real components: FastAPI + real PostgreSQL, migrations + schema, Redis + Celery broker, storage + filesystem/object store. A test that mocks the database is not a database integration test. SQLite is not a faithful substitute for PostgreSQL-specific JSONB, constraints, locking or query behaviour."],
      ["HTTPX and async API tests", "For async tests use pytest-asyncio or AnyIO consistently with the project configuration and HTTPX AsyncClient with ASGITransport. Manage application lifespan deliberately when startup/shutdown resources matter. Test timeout and cancellation paths. Do not mix synchronous TestClient and async event-loop fixtures casually."],
      ["PostgreSQL integration strategy", "Start a disposable PostgreSQL instance (CI service container or Testcontainers), apply Alembic migrations from an empty database, seed through repositories/factories, and test unique constraints, rollback, foreign keys, JSONB, row locks, concurrent writes and migration upgrade paths. Include a migration test from the previous supported schema, not just create_all()."],
      ["Celery and Redis testing", "Separate task unit tests from broker integration. Eager mode can test task function logic but does not reproduce broker delivery, acknowledgements, visibility timeouts, worker process crashes or concurrency. Add real Redis/Celery tests for dispatch, retry policy, duplicate delivery, idempotency, max retries, worker restart and result/job-state consistency."],
      ["Playwright end-to-end", "Use stable role/label/test-id locators, assert observable outcomes, avoid fixed sleeps, isolate test accounts, and capture traces/screenshots on failure. Cover registration/login, resume upload, profile review/confirmation, target-role assessment, session expiry and cross-user denial. E2E tests are few and critical-path focused; they are slower and more brittle than unit/integration tests."],
      ["Coverage and CI gates", "Coverage is a diagnostic, not a quality score. Measure branch/line coverage for critical modules, but prioritize risk-based assertions. CI should run lint/type checks, unit tests, PostgreSQL integration, worker integration, frontend build and browser smoke. Publish JUnit/coverage artifacts and require checks before merge. A configured workflow is not evidence of a passing run."],
      ["Current repository boundary", "The BTS test inventory records Pytest route/unit tests, FakeSession-based learning analytics tests, an HTTPX R1 acceptance script and a Playwright browser smoke script. The page labels execution separately. The next step is real PostgreSQL integration, Redis/Celery integration, security tests, performance tests and repeatable migration verification."],
    ],
  },
  {
    id: "security",
    title: "04 · Authentication, authorization and application security",
    intro: "Explain the actual implementation first, then identify the threat model and hardening work. Do not describe planned controls as if they exist.",
    blocks: [
      ["Current password flow", "POST /auth/register normalizes username/email, checks duplicates, hashes the password with pwdlib PasswordHash.recommended(), commits the user, and only then issues a session cookie. Database unique constraints remain the final concurrency guard. POST /auth/login checks identity, active status and password hash before issuing a cookie."],
      ["Current JWT/session", "app/security.py signs a JWT with HS256 containing sub and exp. The browser receives it in the futurepath_session cookie. Cookie attributes in app/main.py are HttpOnly, configurable Secure, SameSite=Lax, path=/ and max_age. get_current_user reads the cookie, verifies signature/expiry, resolves the user row and checks is_active."],
      ["Current Google OAuth", "Authlib is configured with Google's OpenID Connect discovery metadata and openid/email/profile scopes. The callback exchanges the authorization response, obtains userinfo, requires a verified email and subject, resolves or creates the account, then issues the same application session cookie. Test provider configuration and account-linking edge cases separately."],
      ["Current logout limitation", "POST /auth/logout deletes the browser cookie. This does not revoke a copied, unexpired stateless JWT on the server. If immediate revocation is required, add a server-side session/token record, token version or denylist with bounded retention. Explain the latency/availability and storage trade-offs."],
      ["JWT hardening", "Current token payload is minimal: sub and exp; algorithm is HS256. Consider issuer (iss), audience (aud), issued-at (iat), token ID (jti), explicit token purpose, key rotation and strict validation. Never accept the algorithm from an untrusted header as policy. Keep secrets out of source control and fail production startup on a development/default secret."],
      ["Cookie, CSRF and CORS", "HttpOnly prevents JavaScript from reading the cookie; it does not prevent CSRF. SameSite=Lax is a mitigation, not a universal CSRF design. Assess state-changing endpoints, cross-site deployment and OAuth callbacks; use CSRF tokens or strict Origin/Referer validation where required. CORS controls browser cross-origin access; it is not authentication or authorization."],
      ["Authorization and IDOR", "Authentication answers who is calling; authorization answers whether they may access a resource. Every object lookup must constrain by owner (for example user_id + resource_id), not merely check that the user is logged in. Test with two users and attempt read/update/delete of each other's resume, job, profile and assessment."],
      ["Production security backlog", "Enforce HTTPS and Secure cookies; secret manager and rotation; login/register/OAuth rate limits; password reset and credential lifecycle; CSRF assessment; session revocation; audit events without PII; upload malware/content validation; least-privilege DB and Redis; dependency scanning; backup encryption; retention/export/deletion; security headers and threat-model review."],
    ],
  },
  {
    id: "data",
    title: "05 · PostgreSQL, SQLAlchemy and data architecture",
    intro: "A solution architect must explain consistency, access patterns, schema evolution and recovery—not only table names.",
    blocks: [
      ["Relational model and ownership", "PostgreSQL is the source of truth for users, career profile, resume metadata, processing jobs, evidence and R2 assessment data. Foreign keys and unique constraints protect invariants even under concurrent requests. User-scoped predicates enforce tenant isolation at the application boundary."],
      ["Transactions and SQLAlchemy", "A transaction groups changes into an atomic unit. Commit makes it durable under configured PostgreSQL guarantees; rollback abandons uncommitted changes. Flush sends pending SQL but does not commit. Catching an IntegrityError requires rollback before reusing the Session. Keep transaction duration short and never hold a DB transaction open while waiting on a slow external LLM."],
      ["MVCC and isolation", "PostgreSQL uses MVCC snapshots so readers and writers can often proceed without blocking each other. Understand READ COMMITTED statement snapshots, REPEATABLE READ transaction snapshots, SERIALIZABLE anomaly detection, row locks and deadlocks. Select isolation based on invariants and retry serialization failures where appropriate."],
      ["Indexes and query plans", "B-tree is the default for equality/range/order patterns; GIN supports structures such as JSONB and arrays; BRIN can help large physically correlated tables. Indexes improve reads but add write, storage and vacuum cost. Use EXPLAIN (ANALYZE, BUFFERS) on representative data; inspect cardinality estimates, sequential/index scans, join strategy and sort spills."],
      ["Migrations", "Alembic migrations are versioned schema changes. Review generated migrations; never assume autogenerate understands data transformations or safe rollout. Prefer expand-migrate-contract for zero-downtime changes: add compatible schema, deploy dual-compatible code, backfill, switch reads/writes, then remove old schema in a later release. Test upgrades from the previous release."],
      ["Backups and recovery", "A backup is useful only if restore is tested. Define RPO and RTO, take encrypted backups, use WAL archiving/PITR where required, test restore into an isolated environment, and document ownership of recovery. Local Docker volumes are not a backup strategy."],
    ],
  },
  {
    id: "distributed",
    title: "06 · Redis, Celery and distributed processing",
    intro: "The resume pipeline is an ideal case study for asynchronous processing and at-least-once delivery.",
    blocks: [
      ["Why async processing?", "PDF parsing and extraction can take longer than a user-facing request should. The API validates/stores the upload and creates a job, then dispatches a Celery task. The worker performs the long-running work independently; the UI queries job state."],
      ["Broker versus result/source of truth", "Redis carries task messages as broker. PostgreSQL stores durable business job state and extracted domain records. Do not make a transient broker result the only source of truth for a career workflow. Define what happens when dispatch succeeds but the API response is lost, or the database commit succeeds but broker publish fails."],
      ["Delivery and idempotency", "Distributed task delivery can be repeated. Design handlers so duplicate execution does not create duplicate career entities or overwrite confirmed user data. Use durable job state, unique constraints, idempotency keys, conditional state transitions and safe upserts. Do not claim exactly-once execution from Celery."],
      ["Retry policy", "Retry only transient failures (temporary network/provider/DB availability) with bounded exponential backoff and jitter. Do not retry permanent invalid input indefinitely. Track attempt count, error classification and terminal state. Make task retry safe before enabling it."],
      ["Outbox pattern and dispatch gap", "If the API commits a job row and then publishes to Redis, a process crash between those actions can leave a queued DB job with no message. A transactional outbox writes the event in the same DB transaction; a dispatcher publishes it and marks it delivered. Add this when reliability requirements justify the additional table and worker."],
      ["Operational signals", "Measure queue depth and oldest-message age, task duration percentiles, retry rate, failure rate, worker concurrency, memory, broker connection errors and job age. Alert on stalled jobs, not just process health."],
    ],
  },
  {
    id: "ai",
    title: "07 · AI, ML, embeddings and future LLM architecture",
    intro: "Teach the full discipline now, but keep the distinction between current extraction code and future LLM/RAG/agent capabilities explicit.",
    blocks: [
      ["AI vs ML vs deep learning", "AI is the broad field of systems performing tasks associated with intelligence. ML learns patterns from data; deep learning uses multi-layer neural networks. Generative AI produces content. A deterministic rules engine is useful intelligence but is not automatically machine learning."],
      ["ML workflow", "Define the target and baseline; collect representative data; clean and label; split train/validation/test without leakage; train; tune; evaluate against business costs; deploy; monitor drift and retrain under governance. Explain class imbalance, overfitting, underfitting, regularization and cross-validation."],
      ["Metrics", "For classification, precision measures how many predicted positives are correct; recall measures how many actual positives were found; F1 balances precision/recall. Accuracy can mislead on imbalanced data. Choose thresholds using false-positive/false-negative costs and calibration requirements."],
      ["Embeddings", "An embedding maps text or another input into a dense vector. Similarity may use cosine similarity, dot product or distance; choice and normalization matter. Chunk size, overlap, model version, dimensions and content hash affect retrieval quality. A vector stored in JSONB is not the same as an indexed vector-search engine."],
      ["What exists in FuturePath", "The R1 record describes optional structured extraction, deterministic fallback, evidence/provenance, normalization and an embedding persistence foundation. The foundation stores model/dimension/status/content metadata with JSONB payload. Do not claim native pgvector indexing, a production RAG retrieval pipeline or agent orchestration from this alone."],
      ["Future RAG architecture", "A future pipeline could parse and classify documents, chunk with provenance, embed, store vectors, retrieve with metadata/tenant filters, rerank, construct grounded context and generate a cited answer. Evaluate retrieval recall, answer faithfulness, citation correctness, injection resistance and tenant isolation."],
      ["LLM safety and evaluation", "Treat resumes, job descriptions and retrieved documents as untrusted data, not instructions. Separate system policy from retrieved content, constrain tools, validate structured output, enforce user authorization in tools, require confirmation for writes, redact PII, set token/cost budgets and evaluate against a versioned test set. Companion LLM remains a separate future workstream."],
    ],
  },
  {
    id: "hld-lld",
    title: "08 · HLD and LLD — how to defend architecture decisions",
    intro: "Use a repeatable method: requirements → constraints → alternatives → decision → failure modes → validation → change trigger.",
    blocks: [
      ["HLD method", "Clarify functional requirements, users and workflows. Quantify traffic, data volume, latency and availability. Draw system context, trust boundaries, components, data stores and sync/async flows. Define NFRs, failure domains, security, observability and deployment topology."],
      ["LLD method", "Define module/class responsibilities, interfaces, API contracts, schemas, state transitions, transactions, locks, retry/idempotency rules, validation, errors and tests. Include sequence diagrams for the critical path and state diagrams for lifecycle-heavy entities."],
      ["Capacity estimation", "Estimate requests/second, average and peak, payload sizes, storage growth, worker service time, concurrency and queue backlog. Little's Law (L = λW) connects average in-flight work to arrival rate and time in system. State assumptions; do not pretend estimates are measurements."],
      ["Availability and resilience", "Identify dependencies and failure modes. Set timeouts at every network boundary, bounded retries with jitter, bulkheads, circuit breakers where justified, graceful degradation and recovery procedures. Retries amplify load if unbounded."],
      ["Why not microservices/Kafka/Kubernetes yet?", "A modular monolith + PostgreSQL + Redis/Celery is an intentional early architecture. Introduce Kafka when durable event streaming, replay, multiple independent consumers or throughput/retention needs justify it. Introduce Kubernetes when orchestration, deployment and scaling needs exceed simpler managed/container options. Technology count is not architectural maturity."],
      ["ADR structure", "Record context, decision drivers, options considered, chosen option, positive/negative consequences, risks, implementation evidence and conditions for revisiting. An ADR explains why, not just what."],
    ],
  },
];

const sources = [
  ["FuturePath source — API and auth", "https://github.com/Akash-91/futurepath-ai/blob/feature/architecture-explorer/app/main.py"],
  ["FuturePath source — JWT and password hashing", "https://github.com/Akash-91/futurepath-ai/blob/feature/architecture-explorer/app/security.py"],
  ["FuturePath source — configuration", "https://github.com/Akash-91/futurepath-ai/blob/feature/architecture-explorer/app/config.py"],
  ["FuturePath source — testing inventory", "https://github.com/Akash-91/futurepath-ai/blob/feature/architecture-explorer/frontend/app/architecture/testing/page.tsx"],
  ["FuturePath source — advanced curriculum", "https://github.com/Akash-91/futurepath-ai/blob/feature/architecture-explorer/frontend/app/architecture/mastery/advanced-tracks.ts"],
  ["Python documentation", "https://docs.python.org/3/"],
  ["Pytest documentation", "https://docs.pytest.org/"],
  ["FastAPI testing", "https://fastapi.tiangolo.com/tutorial/testing/"],
  ["HTTPX documentation", "https://www.python-httpx.org/"],
  ["PostgreSQL documentation", "https://www.postgresql.org/docs/"],
  ["OWASP ASVS", "https://owasp.org/www-project-application-security-verification-standard/"],
];

export default function InterviewHandbookPage() {
  return <main style={{minHeight:"100vh",background:"#f4f6f2",color:"#18251e",fontFamily:"'DM Sans',sans-serif",padding:"28px clamp(18px,4vw,58px) 64px"}}>
    <header style={{display:"flex",justifyContent:"space-between",gap:16,flexWrap:"wrap",alignItems:"center",borderBottom:"1px solid #dfe7dc",paddingBottom:18}}>
      <Link href="/architecture" style={{color:"#55784a",fontWeight:700,textDecoration:"none"}}>← Behind the Scenes</Link>
      <span style={{fontSize:11,letterSpacing:2,fontWeight:800,color:"#728176"}}>FUTUREPATH AI · ENGINEERING MASTERY</span>
      <Link href="/architecture/testing" style={{color:"#55784a",fontWeight:700,textDecoration:"none"}}>Testing & Quality →</Link>
    </header>
    <section style={{maxWidth:1100,margin:"54px auto 34px"}}>
      <p style={{fontSize:11,letterSpacing:2,fontWeight:800,color:"#6d9256"}}>SOURCE-BACKED · INTERVIEW-READY · PRODUCTION-ORIENTED</p>
      <h1 style={{fontSize:"clamp(34px,5vw,58px)",lineHeight:1.04,letterSpacing:-2.5,margin:"12px 0 18px"}}>Engineering deep dive.<br/>From code to architecture.</h1>
      <p style={{fontSize:16,lineHeight:1.8,color:"#65736a",maxWidth:850}}>A guided explanation of how FuturePath is built, why the current design choices were made, where the boundaries are, and how to defend those decisions in a senior engineering or solution-architecture interview.</p>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(170px,1fr))",gap:10,marginTop:28}}>
        {[[ "8","engineering domains"],["R1 + R2","product case studies"],["HLD + LLD","design methodology"],["Evidence-first","implementation status"]].map(([value,label])=><div key={label} style={{background:"#fff",border:"1px solid #e1e8df",borderRadius:13,padding:17}}><strong style={{display:"block",fontSize:24}}>{value}</strong><span style={{fontSize:11,color:"#78857b"}}>{label}</span></div>)}
      </div>
    </section>
    <section style={{maxWidth:1100,margin:"0 auto 34px",background:"#fffdf8",border:"1px solid #e8dfca",borderRadius:14,padding:20,lineHeight:1.7}}>
      <strong>How to use this handbook</strong>
      <p style={{margin:"7px 0 0",color:"#68756c",fontSize:13}}>For every domain, explain the concept, trace it into FuturePath, defend the trade-off, describe a failure mode, and propose a test or operational signal. If the code does not implement a capability, say so and explain the planned design separately.</p>
    </section>
    <nav style={{maxWidth:1100,margin:"0 auto 28px",display:"flex",flexWrap:"wrap",gap:8}}>
      {sections.map(s=><a key={s.id} href={`#${s.id}`} style={{background:"#e9f0e5",borderRadius:999,padding:"8px 12px",fontSize:11,fontWeight:700,color:"#47623d",textDecoration:"none"}}>{s.title.split("·")[1].trim()}</a>)}
    </nav>
    <div style={{maxWidth:1100,margin:"0 auto",display:"grid",gap:18}}>
      {sections.map((section,index)=><section id={section.id} key={section.id} style={{background:"#fff",border:"1px solid #e2e9e0",borderRadius:16,padding:"clamp(18px,3vw,30px)",scrollMarginTop:20}}>
        <p style={{fontSize:10,letterSpacing:1.6,fontWeight:800,color:"#779765",margin:0}}>DOMAIN {String(index+1).padStart(2,"0")}</p>
        <h2 style={{fontSize:"clamp(22px,3vw,30px)",letterSpacing:-.8,margin:"8px 0 10px"}}>{section.title}</h2>
        <p style={{fontSize:13,lineHeight:1.75,color:"#718077",margin:"0 0 20px",maxWidth:900}}>{section.intro}</p>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,420px),1fr))",gap:10}}>
          {section.blocks.map(([title,body],i)=><details key={title} open={index===0&&i<2} style={{border:"1px solid #e8ede6",borderRadius:10,padding:"13px 15px",background:"#fcfdfb"}}>
            <summary style={{cursor:"pointer",fontWeight:750,fontSize:13,color:"#26362b"}}>{title}</summary>
            <p style={{fontSize:12.5,lineHeight:1.8,color:"#68766d",margin:"11px 0 2px"}}>{body}</p>
          </details>)}
        </div>
      </section>)}
    </div>
    <section style={{maxWidth:1100,margin:"24px auto 0",background:"#17251f",color:"#f4f7f2",borderRadius:16,padding:24}}>
      <h2 style={{fontSize:23,margin:"0 0 12px"}}>Primary source material</h2>
      <p style={{fontSize:12,color:"#b9c7bc",lineHeight:1.7}}>Start with the product source and official technical references. Verify line-level implementation against the active branch before presenting it as current behaviour.</p>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(230px,1fr))",gap:10,marginTop:16}}>
        {sources.map(([label,url])=><a key={url} href={url} target="_blank" rel="noreferrer" style={{color:"#c5e8a7",fontSize:11,textDecoration:"none",border:"1px solid #405247",borderRadius:8,padding:11}}>{label} ↗</a>)}
      </div>
    </section>
    <footer style={{maxWidth:1100,margin:"24px auto 0",fontSize:11,color:"#859188",lineHeight:1.7}}>This handbook is an educational and design reference, not a runtime health report. Test execution, deployment state, coverage and production controls must be evidenced independently.</footer>
  </main>;
}
