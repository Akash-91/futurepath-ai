import Link from "next/link";

const code = {
  fixture: `import pytest

@pytest.fixture
def user_payload():
    return {"username": "candidate", "email": "candidate@example.test",
            "password": "a-long-test-password"}

@pytest.mark.parametrize(
    ("email", "expected"),
    [("USER@example.test", "user@example.test"),
     (" user@example.test ", "user@example.test")],
)
def test_email_normalization(email, expected):
    assert email.strip().lower() == expected
`,
  override: `from fastapi.testclient import TestClient
from app.main import app
from app.db import get_db

class FakeSession:
    def __init__(self):
        self.rows = []
    def add(self, obj):
        self.rows.append(obj)
    def commit(self):
        pass
    def refresh(self, obj):
        pass

@pytest.fixture
def client():
    fake_db = FakeSession()
    app.dependency_overrides[get_db] = lambda: fake_db
    try:
        with TestClient(app) as test_client:
            yield test_client
    finally:
        app.dependency_overrides.clear()

def test_health(client):
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"
`,
  monkeypatch: `def test_provider_timeout_is_mapped(monkeypatch):
    def fail_provider(*args, **kwargs):
        raise TimeoutError("provider timed out")

    monkeypatch.setattr("app.extraction.call_provider", fail_provider)

    result = extract_resume_text(sample_pdf_bytes)

    assert result.status == "fallback"
    assert result.error_code == "PROVIDER_TIMEOUT"
`,
  postgres: `import pytest
from sqlalchemy import text

@pytest.fixture
def db_session(postgres_engine):
    connection = postgres_engine.connect()
    transaction = connection.begin()
    session = Session(bind=connection)
    try:
        yield session
    finally:
        session.close()
        transaction.rollback()
        connection.close()

def test_unique_email_constraint_is_enforced(db_session):
    db_session.execute(text(
        "INSERT INTO users (id, username, email) VALUES "
        "('00000000-0000-0000-0000-000000000001', 'a', 'same@example.test')"
    ))
    with pytest.raises(IntegrityError):
        db_session.execute(text(
            "INSERT INTO users (id, username, email) VALUES "
            "('00000000-0000-0000-0000-000000000002', 'b', 'same@example.test')"
        ))
`,
  async: `import pytest
from httpx import ASGITransport, AsyncClient

@pytest.mark.anyio
async def test_health_async():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.get("/health")
    assert response.status_code == 200
`,
  celery: `def test_resume_task_is_idempotent(monkeypatch):
    calls = []
    monkeypatch.setattr("app.tasks.persist_extraction",
                        lambda job_id, payload: calls.append(job_id))

    process_resume_job.run("job-123")
    process_resume_job.run("job-123")

    # This assertion is only valid if the task's persistence layer
    # actually enforces idempotency; calling a task twice alone does not.
    assert calls == ["job-123", "job-123"]
`,
};

const topics = [
  ["01 · Test pyramid and test intent", "Unit: fast, isolated domain rules and pure functions. Integration: real database/broker/storage boundaries. Contract: API schemas and compatibility. End-to-end: a small number of complete user journeys. Non-functional: security, load, resilience and recovery. Choose the narrowest test that proves the invariant; add broader tests where integration itself is the risk."],
  ["02 · Fixtures and isolation", "Fixtures are dependency providers with explicit setup/teardown. Use function scope by default; broader scopes save time but increase shared-state risk. Yield fixtures guarantee teardown after the test. Avoid tests depending on execution order, current wall clock, random data or a developer's local database. Use deterministic factories and freeze/inject time when time is part of the rule."],
  ["03 · Parametrization and property-based thinking", "Parametrize boundary-value matrices: empty, whitespace, malformed, maximum size, unicode, duplicate and valid values. Property-based testing with Hypothesis can generate broad input spaces and shrink failures. Test invariants (normalization idempotence, score bounds, state transition legality), not only examples."],
  ["04 · monkeypatch, mocks and fakes", "Use monkeypatch for environment variables, clocks and narrow external boundaries. A mock verifies interactions but can couple tests to implementation details. A fake has working behaviour but simplified semantics. A fake database does not reproduce SQL constraints, isolation or locks. Prefer a real PostgreSQL integration test for database guarantees."],
  ["05 · FastAPI dependency overrides", "Override get_db, current-user providers or external clients at the dependency boundary. Clear overrides after each test. Test the endpoint through HTTP so routing, validation, status codes, cookies and response serialization are exercised. Do not patch every internal function; that can turn the test into a test of the mock setup."],
  ["06 · PostgreSQL and migrations", "Run Alembic upgrade from an empty disposable database, then test upgrade from the previous release. Verify constraints, foreign keys, JSONB, indexes, transactions, concurrent unique inserts and row locks. Rollback a test transaction where possible, but understand that DDL and sequences may have different transactional behaviour. Never run destructive integration tests against the user's development database."],
  ["07 · Async, HTTPX and event loops", "Pick one async test plugin strategy (AnyIO or pytest-asyncio) and configure it deliberately. HTTPX AsyncClient with ASGITransport tests the ASGI app in-process; manage lifespan if startup resources matter. Do not block the event loop in async routes. Avoid calling asyncio.run inside an already-running event loop."],
  ["08 · Celery and broker integration", "Unit-test task business logic directly. Separately test dispatch and delivery against real Redis/Celery. Verify duplicate delivery, retry classification, backoff, max attempts, worker shutdown, broker outage and persisted state transitions. Celery eager mode does not simulate the broker, worker process or production acknowledgement semantics."],
  ["09 · Playwright and browser confidence", "Test visible outcomes with role/label locators. Wait for state, not arbitrary time. Isolate accounts and data. Save traces on failure. Keep the suite focused on critical user journeys and authorization boundaries. Do not use browser tests to replace domain unit tests."],
  ["10 · CI engineering", "A robust pipeline runs formatting/lint/type checks, unit tests, database integration/migrations, broker integration, frontend build and critical browser journeys. Upload JUnit and coverage reports. Make required checks branch-protection gates. A green local run is not a substitute for CI; a configured workflow is not a successful run."],
];

export default function TestingMasteryPage() {
  return <main style={{minHeight:"100vh",background:"#f4f6f2",color:"#18251e",padding:"28px clamp(18px,4vw,56px) 60px",fontFamily:"'DM Sans',sans-serif"}}>
    <header style={{display:"flex",justifyContent:"space-between",gap:12,flexWrap:"wrap",borderBottom:"1px solid #dfe7dc",paddingBottom:16}}>
      <Link href="/architecture/testing" style={{color:"#55784a",fontWeight:700,textDecoration:"none"}}>← Testing & Quality</Link>
      <Link href="/architecture/interview-handbook" style={{color:"#55784a",fontWeight:700,textDecoration:"none"}}>Engineering handbook →</Link>
    </header>
    <section style={{maxWidth:1050,margin:"48px auto 28px"}}>
      <p style={{fontSize:10,letterSpacing:2,fontWeight:800,color:"#73945e"}}>PYTEST · FASTAPI · HTTPX · POSTGRESQL · REDIS/CELERY · PLAYWRIGHT</p>
      <h1 style={{fontSize:"clamp(34px,5vw,56px)",lineHeight:1.04,letterSpacing:-2}}>Testing beyond the basics.</h1>
      <p style={{maxWidth:850,color:"#6d7a71",lineHeight:1.8,fontSize:15}}>A practical testing playbook for explaining what each layer proves, how to build reliable fixtures, where mocks stop being trustworthy, and how to test the actual distributed FuturePath workflow.</p>
    </section>
    <section style={{maxWidth:1050,margin:"0 auto 24px",background:"#fff8ec",border:"1px solid #eadfc9",borderRadius:13,padding:18,lineHeight:1.7}}>
      <strong>Current FuturePath test maturity — honest assessment</strong>
      <p style={{fontSize:12,color:"#6e756e",margin:"7px 0 0"}}>The repository contains Pytest tests using FastAPI TestClient and FakeSession, an HTTPX acceptance script, a Playwright smoke script and a GitHub Actions workflow. These are useful foundations. FakeSession route tests do not validate PostgreSQL; an HTTPX script is not automatically a comprehensive integration suite; workflow configuration does not prove a successful run. Real PostgreSQL, Redis/Celery, security and performance coverage remain important gaps.</p>
    </section>
    <div style={{maxWidth:1050,margin:"0 auto",display:"grid",gap:10}}>
      {topics.map(([title,body])=><details key={title} open={title.startsWith("01")||title.startsWith("05")} style={{background:"#fff",border:"1px solid #e1e8df",borderRadius:12,padding:"15px 18px"}}>
        <summary style={{fontWeight:800,cursor:"pointer"}}>{title}</summary>
        <p style={{fontSize:13,lineHeight:1.8,color:"#69776e",margin:"10px 0 2px"}}>{body}</p>
      </details>)}
    </div>
    <section style={{maxWidth:1050,margin:"30px auto 0"}}>
      <h2 style={{fontSize:25}}>Code patterns — adapt to the actual project fixtures</h2>
      <p style={{fontSize:12,color:"#758178",lineHeight:1.7}}>These are teaching examples, not drop-in replacements for current tests. Adjust import paths, models and fixtures to the active branch.</p>
      <div style={{display:"grid",gap:14}}>
        {Object.entries(code).map(([name,snippet])=><article key={name} style={{background:"#17251f",color:"#f3f6f0",borderRadius:12,padding:17,overflow:"auto"}}>
          <h3 style={{fontSize:13,margin:"0 0 10px",color:"#c8e5ad"}}>{name.replaceAll("_"," ")}</h3>
          <pre style={{fontSize:11,lineHeight:1.65,whiteSpace:"pre",overflowX:"auto",margin:0}}><code>{snippet}</code></pre>
        </article>)}
      </div>
    </section>
    <section style={{maxWidth:1050,margin:"30px auto 0",background:"#fff",border:"1px solid #e1e8df",borderRadius:13,padding:19}}>
      <h2 style={{fontSize:22,marginTop:0}}>Interview questions you should be able to answer</h2>
      <ul style={{fontSize:13,lineHeight:2,color:"#637168"}}>
        <li>What exactly does FastAPI TestClient test, and what does it not test?</li>
        <li>Why is FakeSession not a substitute for PostgreSQL integration tests?</li>
        <li>How do pytest fixtures differ from setup/teardown methods?</li>
        <li>When would you use monkeypatch, Mock, Fake or a real service?</li>
        <li>How do you test a concurrent uniqueness race?</li>
        <li>Why does Celery eager mode not prove production delivery semantics?</li>
        <li>How would you test idempotency when a task is delivered twice?</li>
        <li>How do you validate an Alembic migration from the previous production schema?</li>
        <li>How do you test authorization and prevent IDOR with two users?</li>
        <li>How do you make a flaky Playwright test deterministic?</li>
        <li>What quality gates would you require before deploying a change?</li>
      </ul>
    </section>
    <footer style={{maxWidth:1050,margin:"22px auto 0",fontSize:11,color:"#859188"}}>Official references: pytest.org · fastapi.tiangolo.com/tutorial/testing · python-httpx.org · postgresql.org/docs · docs.celeryq.dev · playwright.dev</footer>
  </main>;
}
