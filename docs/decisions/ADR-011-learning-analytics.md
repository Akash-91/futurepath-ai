# ADR-011: Persist personal learning analytics in PostgreSQL

**Status:** Accepted  
**Date:** 2026-12-26  
**Scope:** Technical Mastery, nested chapters and Libraries & Tools learning experiences.

## Context

The first ReadingCoach tracked engagement in browser localStorage. That data did not sync across devices, could be lost with browser storage and could not power an account-level dashboard. The product needs a reliable record of tutorial visits, estimated active time, progress and completion checks.

## Decision

Persist one aggregated learning_sessions row per authenticated visit in the existing PostgreSQL database. Expose authenticated FastAPI routes for start, heartbeat, completion and personal analytics. Keep the feature inside the existing modular monolith.

## Alternatives

- Browser localStorage only: simplest, but device-local and not suitable for account analytics.
- Redis counters: useful for ephemeral counters, but not a durable source of truth for personal learning history.
- Kafka/event streaming: excessive operational complexity for one low-volume heartbeat per active tutorial every ten seconds.
- Separate analytics warehouse: unjustified until transactional PostgreSQL workload or reporting requirements demonstrate a need.

## Privacy and trust

Store active-time aggregates, maximum progress, interaction count, completion marker and reflection character count. Do not upload reflection text, notebook notes, keystrokes or detailed scroll trails. Metrics are engagement estimates, not evidence of attention or objectively assessed mastery. Browser telemetry is untrusted; the server caps deltas against observed elapsed time and makes heartbeats sequence-idempotent.

## Consequences

- Users can view their learning history across devices when signed into the same account.
- PostgreSQL receives a small write every ten seconds during active tutorial use.
- A formal retention/export/delete policy and offline heartbeat outbox remain required before broad public launch.
- No new infrastructure is introduced.
- Migration 0005 is additive and does not modify existing R1/R2 tables.

## Implementation references

- app/models/learning.py
- app/learning_routes.py
- backend/alembic/versions/0005_learning_analytics.py
- backend/tests/test_learning_analytics.py
- frontend/app/architecture/tools/reading-coach.tsx
- frontend/app/architecture/learning-analytics/page.tsx
- docs/architecture/learning-analytics-reading-intelligence.md

## Verification state

Source changes are committed to feature/architecture-explorer. The backend migration, pytest suite, frontend production build and authenticated browser flow must pass before this ADR is treated as runtime-verified.
