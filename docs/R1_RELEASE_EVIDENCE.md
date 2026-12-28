# Release 1.0 Reliability Evidence

## Scope delivered in the R1 reliability hardening batch

- **Transactional outbox identity:** one stable event key per processing-job dispatch generation; repeated enqueue calls in the same generation reuse the existing event.
- **Atomic worker claim:** PostgreSQL conditional update transitions a queued job to running and increments its attempt count exactly once for competing deliveries.
- **Worker fencing:** a per-attempt claim token and lease expiry are persisted on the job. The worker locks the job row for the extraction transaction and only completes the attempt while it still owns the claim.
- **Recovery:** expired worker leases are re-queued with a new dispatch generation. Queued jobs whose dispatched broker delivery appears lost receive a new generation after the recovery grace period.
- **Outbox retry:** broker publication failures leave the event pending, record the error, and apply exponential backoff. Duplicate broker publication remains possible by design; the database claim is the consumer idempotency boundary.
- **Extraction transaction:** extracted facts, extraction history, and job success are committed together. Duplicate task delivery after success cannot create a second extraction run for the same job.
- **Education persistence guard:** the postcondition check no longer deletes/replaces user-managed or user-confirmed education records.
- **PostgreSQL integration tests:** added coverage for generation-stable enqueue, concurrent single-winner claim, duplicate worker delivery, expired-lease recovery, user-managed education preservation, and broker publish success/failure.

## Migration

Expected Alembic head: `0012_r1_worker_leases`.

The migration is additive. It adds dispatch generation, claim token, lease expiry, a generation check constraint, and a recovery index. It does not drop or rewrite existing application data.

## Validation status

**Implementation committed; CI validation pending.** Do not mark Release 1.0 as production-ready until the R1 GitHub Actions workflow is green and the PostgreSQL reliability integration-test step has passed against the migrated CI database.

The CI workflow runs the new PostgreSQL integration tests after applying migrations. Local developer data is not reset or deleted by this change.
