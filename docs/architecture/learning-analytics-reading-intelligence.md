# Learning Analytics & Reading Intelligence — HLD / LLD

**Status:** Implemented on `feature/architecture-explorer`; runtime migration and test execution pending local/CI verification.  
**Scope:** Authenticated learning sessions across Technical Mastery, nested chapters and Libraries & Tools.  
**Decision boundary:** Measure product engagement and learning workflow completion; do not claim to measure attention or objective mastery.

## 1. Product outcome

FuturePath should distinguish a tutorial visit from deliberate study. A page view alone is a weak signal. The learning experience therefore records a small, privacy-conscious visit record, accumulates active time through periodic heartbeats, tracks maximum content progress and interactions, and records whether the learner completed a self-explanation check.

The system does not use eye tracking, keystroke logging, mouse heatmaps, or hidden surveillance. Active time is an estimate based on page visibility, browser visibility and window focus. The learner's written explanation remains in the browser notebook and is not sent to this analytics API.

## 2. Scope and current integration

The ReadingCoach is integrated into:
- Libraries & Tools technology tutorials.
- Technical Mastery individual lessons.
- Nested Technical Mastery chapter pages.

The personal dashboard is `/architecture/learning-analytics`. It reads `GET /learning/analytics/me` and shows visits, total active study time, average active time per visit, completed comprehension checks, unique topics and topic-level history.

The existing browser notebook remains separate. It stores free-form notes/questions locally. Analytics does not ingest those notes.

## 3. Architecture

```text
Next.js ReadingCoach
  ├─ visibility / focus / section progress
  ├─ periodic heartbeat (10 seconds)
  ├─ sequence number + visit UUID
  └─ completion reflection length + self-check
          |
          | same-origin /api rewrite
          v
FastAPI /learning router
  ├─ authenticated current_user dependency
  ├─ user-scoped session lookup
  ├─ bounded, idempotent heartbeat
  ├─ completion threshold validation
  └─ aggregate analytics query
          |
          v
PostgreSQL learning_sessions
  ├─ one row per user visit and content item
  ├─ active seconds / max progress / interactions
  ├─ completion timestamp and reflection length only
  └─ indexed user + content + last-seen queries
```

This is a modular-monolith capability. It does not need Redis, Celery, Kafka, a new microservice or a separate analytics database at current scale. The API writes a compact record directly to PostgreSQL.

## 4. Data model

### learning_sessions

| Column | Meaning |
|---|---|
| id | Client-generated UUID for one visit; primary key |
| user_id | Authenticated owner; FK to users with cascade delete |
| content_id | Stable tutorial/lesson key |
| content_title | Display title captured for history |
| mode | `scroll` or `book` |
| started_at | Server-side session creation timestamp |
| last_seen_at | Last accepted heartbeat/start timestamp |
| active_seconds | Server-accepted accumulated active seconds |
| progress | Highest accepted progress fraction, 0..1 |
| interaction_count | Highest accepted interaction count |
| last_heartbeat_seq | Last accepted sequence; replay protection |
| completed | Learner completed comprehension workflow |
| completed_at | Completion timestamp |
| reflection_char_count | Length only; no answer text is stored |
| created_at | Database creation timestamp |

Indexes:
- `(user_id, last_seen_at)` supports recent history and account summaries.
- `(user_id, content_id, last_seen_at)` supports per-topic analytics.

The row is intentionally an aggregated visit record, not a clickstream. There is no per-keystroke, per-scroll-event or per-second event table.

## 5. API contract

All routes require the existing HttpOnly authenticated session cookie.

### POST /learning/sessions/start

Request:
```json
{
  "session_id": "UUID",
  "content_id": "postgres.indexes",
  "content_title": "PostgreSQL index internals",
  "mode": "book"
}
```

Creates one visit. Repeating the same session UUID for the same owner is idempotent; another user cannot claim the UUID.

### POST /learning/sessions/{session_id}/heartbeat

Request:
```json
{
  "sequence": 3,
  "active_seconds_delta": 10,
  "progress": 0.72,
  "interaction_count": 4
}
```

Heartbeats are sent every ten seconds while the section is visible and the tab/window is active. Sequence numbers make retry/replay of the same heartbeat idempotent. Each reported delta is schema-bounded and further capped by server-observed elapsed time since the previous accepted heartbeat (with a small scheduling allowance). A row lock serializes concurrent updates.

The browser is still an untrusted client: visibility/focus cannot be cryptographically proven. These metrics are engagement estimates, not billing, employment, certification or other high-stakes evidence.

### POST /learning/sessions/{session_id}/complete

Request:
```json
{
  "reflection_char_count": 126,
  "self_checked": true
}
```

The backend requires a self-check, at least 55 characters in the learner's explanation, at least 30 server-recorded active seconds and at least 70% progress. The client applies a slightly higher reading threshold. Only the explanation length is stored; the text remains local.

### GET /learning/analytics/me

Returns authenticated user's totals and topic-level aggregates:
- visits (visit rows, not unique human page views);
- total accepted active seconds;
- completed sessions;
- distinct content IDs;
- average active seconds per visit;
- per-topic visits, average and median time, completed checks and last viewed timestamp.

No cross-user leaderboard or public analytics endpoint exists.

## 6. Metric definitions and interpretation

- **Visit:** one persisted session UUID for one content item. Reloads/new visits may create separate rows; it is not a unique-person count.
- **Active seconds:** sum of accepted heartbeat deltas. The client only accumulates while the content section intersects the viewport and the document/window is active/focused.
- **Progress:** maximum reported section traversal for scroll lessons or interaction-derived page exploration for book lessons.
- **Average time per visit:** arithmetic mean of accepted active seconds across visit rows. It is easy to understand but sensitive to unusually long sessions.
- **Completion:** learner submitted a sufficiently long explanation and checked the self-attestation box after engagement thresholds. This is not a semantic grade.
- **Unique topics:** distinct stable content IDs.

For future analytics, consider median and percentile distributions, cohort comparisons only with explicit privacy safeguards, and revision/retention signals. Do not rank learners by raw time.

## 7. Security, privacy and abuse controls

- Authenticate every endpoint using the existing user identity.
- Query and mutate sessions only within the authenticated user's ownership scope.
- Do not expose global or other-user metrics.
- Do not store raw reflection, notebook notes, question drafts, keystrokes or scroll trails.
- Validate IDs, titles, modes, progress, counts and reflection length.
- Heartbeat sequence numbers prevent duplicate request replay from adding time twice.
- Per-heartbeat delta and server elapsed-time caps limit accidental or trivial client inflation.
- Database row locking serializes concurrent heartbeat/completion writes.
- User deletion cascades to learning sessions.
- No retention/purge job is currently implemented; define a retention policy before broad public launch and provide a user-facing delete/export path if product policy requires it.
- Add rate limiting and anomaly detection before using metrics for any decisions beyond personal progress display.

## 8. Failure handling

| Failure | Behaviour |
|---|---|
| User not authenticated | API returns 401; local reading remains available, server sync is unavailable |
| API unavailable | UI shows sync issue; no false server-side completion claim |
| Duplicate heartbeat | Same sequence is ignored |
| Out-of-order heartbeat | Older sequence is ignored |
| Excessive reported delta | Pydantic and server elapsed-time caps constrain it |
| Cross-user session ID | Start conflicts; session read/update returns not found |
| DB failure | API request fails; client indicates sync problem |
| User account deletion | FK cascade removes learning visit rows |

Current implementation does not have a durable client-side heartbeat outbox. If the browser goes offline, some unsent seconds may be lost. A future enhancement can queue a bounded, sequence-numbered pending delta in session storage and retry safely.

## 9. Testing strategy

New tests cover session creation, idempotent start, cross-user UUID collision, heartbeat replay, payload bounds, server-time cap, completion self-check and minimum engagement, and missing/foreign session access.

Next tests to add:
1. PostgreSQL integration test applying migration 0005 and exercising unique/FK/index behaviour.
2. FastAPI TestClient tests with real auth cookie and dependency override.
3. Two concurrent heartbeat requests with the same sequence.
4. API outage/reconnect and client retry behaviour.
5. Frontend tests for visibility, focus, timer cleanup, page-turn progress and analytics rendering.
6. Cross-device login verification and user deletion cascade.
7. Query-plan check for account/topic summary under realistic session volume.

## 10. Scale and evolution

At current scale, PostgreSQL is the correct source of truth. A single row per visit with two targeted indexes is small and easy to query. Do not add a streaming platform for this.

If volume grows:
- aggregate older session rows into daily per-user/per-topic rollups;
- partition by time only after table size and vacuum/query evidence justify it;
- use a background retention/rollup job only when required;
- consider a separate analytical store only when interactive transactional PostgreSQL workloads are measurably affected.

## 11. Roadmap

- **Implemented in source:** authenticated FastAPI routes, SQLAlchemy model, additive Alembic migration, client heartbeat integration, completion persistence, personal analytics page.
- **Pending verification:** local migration against existing database, backend pytest, frontend build, authenticated browser flow and cross-device check.
- **Next:** server-backed notebook notes/questions/status; semantic LLM assessment of explanations with rubric and cited tutorial context; adaptive spaced repetition; export/delete controls; retention policy.
