# R1 acceptance status — 28 December 2026

## Current implementation state

R1 is in hardening and acceptance validation. Do not describe it as production-ready solely because the smoke test passes.

### Implemented

- Authenticated resume upload and asynchronous Celery processing.
- PDF/DOCX text extraction path and structured extraction validation.
- Persisted extraction snapshots with per-run numbering and source checksum.
- Normalized career facts and source-resume provenance.
- Career Profile read, correction, save and explicit confirmation.
- Protection of user-managed/confirmed profile data from silent extraction overwrite.
- Fact-level extraction evidence with source snippets, uncalibrated confidence and literal source-match status.
- Extraction history, detail inspection, reprocessing and run comparison.
- Accept/reject/correct review decisions with the original extracted payload retained separately from user corrections.
- Explicit import of an individual fact from a later resume into an already-confirmed profile.
- Cross-resume duplicate/conflict discovery and explicit canonical-record selection.
- Superseded duplicate facts are retained in storage and excluded from the current profile snapshot.
- Database migrations through `0011_r1_transactional_outbox` (new migration; pending local/CI migration verification).

### Latest local validation reported by the developer

- Alembic current: `0010_r1_multi_resume_reconciliation (head)`.
- Backend pytest suite: 56 passed, 1 Starlette/AnyIO deprecation warning.
- R1 E2E smoke: passed with registration/login, worker extraction, profile correction/confirmation, confirmed-profile protection, extraction history, evidence persistence, evidence correction/rejection, reprocessing, run comparison and conflict discovery.

The latest E2E run predates the additional second-resume explicit-import assertion added after that run. Re-run it before treating that path as validated.

## Remaining acceptance work

| Area | Remaining work | Acceptance evidence |
|---|---|---|
| Evidence review | Test accepted/rejected/corrected actions, repeat-decision conflict, cross-user access, malformed correction payloads, and unlinked evidence import | API integration tests and E2E |
| Multi-resume | Test explicit import of new facts, duplicate detection, canonical selection, complementary-field merge, superseded filtering, and ownership boundaries | API integration tests with at least two resumes |
| Extraction comparison | Test reordering, changed facts, duplicates with the same identity, additions and removals | Deterministic unit tests |
| Reprocessing | Test broker unavailable, worker failure, retries, duplicate task delivery, stale running jobs and run-number concurrency | Worker/API integration tests |
| Transactional dispatch | Outbox rows are committed with upload/retry/reprocess jobs; Celery Beat dispatches pending events and runs stale-job recovery | CI plus fault-injection tests; not yet accepted |
| Worker lifecycle | Task claim uses a database row lock; late acknowledgement, worker-loss rejection and execution time limits are configured | Duplicate-delivery and worker-kill integration tests; not yet accepted |
| Extraction quality | Maintain labelled resume fixtures and field-level precision/recall/accuracy measurements; confidence is not calibrated | Regression evaluation report |
| Security | Test IDOR on every history, evidence, review, conflict and reprocess endpoint; add request-size/rate controls where appropriate | Security integration tests |
| Frontend | Run lint/typecheck/build and manually verify history, review, conflict resolution, polling, error and empty states | CI plus browser acceptance |
| Operations | Add recoverable dispatch/outbox for queued jobs, non-root worker, structured error/metrics and backup/restore runbook | Operational tests/runbook |
| Documentation | Keep architecture, API contracts, migration chain and release notes aligned with implementation | Documentation review |

## Important design boundaries

- `confidence` is an uncalibrated LLM estimate, not a probability.
- `source_match_status=source_match` means literal normalized text matching only; it is not semantic verification.
- Extraction history is intended as an immutable snapshot. Review decisions and corrections are separate metadata; the application must not rewrite the original `extracted_fact` or `extracted_data`.
- Cross-resume reconciliation is user-directed. Never silently discard a candidate record.
- The transactional outbox and periodic recovery tasks have now been added. Delivery remains at-least-once: a crash after broker publication but before marking the outbox row dispatched can publish twice. The processing-job row lock and terminal/running-state checks are the idempotency boundary; this must be proven with PostgreSQL concurrency and worker-kill tests before acceptance.
- Embedding rows are invalidation/foundation metadata only. There is no production embedding generation, vector retrieval or RAG pipeline in R1.

## Local validation commands

```powershell
docker compose build api worker frontend
docker compose run --rm api alembic upgrade head
docker compose run --rm api alembic current
docker compose up -d
.\.venv\Scripts\python.exe -m pytest backend\tests -v
.\.venv\Scripts\python.exe backend\tests\r1_e2e_smoke.py
```

Expected migration head: `0011_r1_transactional_outbox`.

## Release decision

R1.0 remains an MVP checkpoint, not a production deployment claim. Close R1 only after the remaining acceptance work above has either passed or been explicitly deferred with documented risk acceptance. Continue implementation on `feature/development-phase-1-2`; do not merge to `main` until the developer explicitly decides to do so.
