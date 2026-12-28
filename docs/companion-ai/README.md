# FuturePath AI Companion — Design Pack

**Status:** Design baseline prepared; implementation has not started.  
**Branch:** `feature/companion-ai`  
**Confirmed decisions:** career-data access is user-controlled opt-in (default OFF); initial specialization is career coaching plus technical architecture tutoring.

## Design document

[COMPANION-AI-DESIGN.md](./COMPANION-AI-DESIGN.md) contains:
1. Product brief and MVP/non-goals
2. Threat model, security invariants and required security tests
3. High-level architecture, data flow, persistence and retrieval design
4. Proposed REST/SSE API contract and error model
5. Phased implementation, verification and release gates
6. Architecture decision records

## Release boundary

The visual companion shell and deterministic route-aware greetings remain in the R1/R2 product branch. AI orchestration, conversation persistence, consent, retrieval and provider integration stay on `feature/companion-ai`. No R1/R2 code or database migration was changed by this design-only commit.

## Important implementation prerequisite

The existing `feature/companion-ai` branch predates the latest `feature/architecture-explorer` snapshot. Before implementation, synchronize the AI branch non-destructively with the agreed R1/R2 integration baseline and verify the Alembic migration head. Do not force-push, reset, or merge unfinished AI work into the release branch.
