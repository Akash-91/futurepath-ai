# FuturePath AI Companion — Reviewed Design Baseline

**Status:** Design baseline prepared; implementation not started.  
**Branch:** feature/companion-ai  
**Confirmed product decisions:** user-controlled opt-in access to personal career data; initial specialization combines career coaching and technical architecture tutoring.

## 1. Product brief

### Product intent
FuturePath AI Companion is a conversational assistant represented by the existing approved 3D character. It helps users understand their career evidence and FuturePath workflows, and learn technologies and architecture concepts relevant to their goals.

### Confirmed decisions
- Personal-data access is opt-in. A user must explicitly enable access to their own career context. Sign-in, opening chat, or sending a general question is not consent.
- Initial specialization includes both career coaching and technical architecture tutoring.
- Preserve the exact three user-approved character assets. The AI workstream may map those assets to deterministic UI states, but must not generate, redraw, retouch, or replace the character.
- All AI conversation intelligence and backend work stays on feature/companion-ai. The R1/R2 branch retains the visual shell and deterministic greetings.

### User jobs
1. Career understanding: explain confirmed profile skills, experience and evidence; distinguish confirmed facts from extracted/unconfirmed data.
2. Role readiness: explain R2 target-role requirements, gap classifications, assessment rationale and learning plans without changing source records.
3. Learning coach: teach Java, Spring Boot, distributed systems, Kafka, Redis, cloud and system-design concepts.
4. Architecture tutor: answer questions about the actual FuturePath implementation using reviewed repository docs and source references; distinguish implemented, in-progress and planned capabilities.
5. Product guide: explain feature locations and provide safe navigation links.

### MVP scope
- Authenticated text chat with streaming responses.
- Create, list, resume and delete conversations.
- Explicit career-context consent, default OFF, revocable and versioned.
- When a user opts in and requests it for a turn, retrieve only the minimum necessary confirmed R1 career records and, where covered by the consent description, relevant R2 role/gap/learning records.
- Curated, versioned technical knowledge from approved project docs and architecture references.
- Source references for project facts; clear indication when personal career context was used.
- Provider-agnostic model adapter, bounded timeouts/retries, usage/cost telemetry and configurable model.
- User deletion controls.
- Read-only assistant; no profile, resume, target-role, learning-progress or account mutations.

### Non-goals
No voice, speech recognition, TTS, lip-sync, autonomous agents, background actions, external web browsing, arbitrary tool execution, shell/SQL access, mutation tools, cross-user memory, model training on conversations, or new vector database in the first MVP.

### UX principles
- Chat panel opens from the persistent companion; avatar position remains anchored.
- States: idle, open, composing, streaming, completed, retryable error, consent required and provider unavailable.
- General questions remain answerable with personal context OFF.
- First-use consent explains exactly what data may be used, for what purpose and by which external processor.
- Show a compact source list; do not expose raw resume contents by default.
- Accessible keyboard/focus behavior, screen-reader labels, mobile responsiveness and reduced-motion support.
- Use only the three approved images for deterministic idle/thinking/speaking/resting states.

### Success measures
Grounded answer correctness, citation precision, zero cross-user leakage, consent enforcement, stream reliability, p95 first-token latency, cost per conversation, deletion correctness, prompt-injection resistance and no R1/R2 regression.

## 2. Threat model

### Assets
Account identity/session; resume files and extracted content; career profile and evidence; target roles, job descriptions, gap assessments and learning progress; conversations and consent records; provider credentials and operational secrets.

### Trust boundaries
1. Browser to FastAPI API.
2. FastAPI to PostgreSQL/Redis.
3. FastAPI to external model provider.
4. Retrieved technical/career content to model prompt.
5. Uploaded resumes/JDs to parsers and retrieval.
6. Companion AI branch to R1/R2 release branch.

### Threats and controls

| Threat | Required control |
|---|---|
| Broken object-level authorization | Derive user from validated session; scope every conversation/message/consent query by user UUID; non-owned IDs return 404; test user A vs B. |
| Consent bypass | Consent defaults OFF; enforce on server for every turn; never trust a frontend-only flag. |
| Consent revocation race | Re-check consent immediately before retrieval on each turn; no long-lived personal-context cache; revocation applies to next turn. |
| Prompt injection in resume/JD/docs | Treat retrieved text as untrusted evidence, never instructions; separate system policy from evidence; no privilege-bearing tools; adversarial tests. |
| Data exfiltration | Retrieve minimum owner-scoped fields; never put secrets in prompts; no arbitrary tools or cross-user search. |
| Cross-tenant retrieval | MVP uses owner-scoped SQL; future vector search requires user filters plus post-retrieval ACL validation. |
| Unauthorized writes | MVP has no mutation tools; future writes require separate approval UX, schema validation and audit. |
| CSRF/session abuse | Reuse HttpOnly cookie; verify SameSite and origin behavior; add CSRF token protection if required; HTTPS in production. |
| XSS/unsafe model output | Escape Markdown; sanitize links with allow-list; never inject raw HTML; apply CSP. |
| Cost/resource exhaustion | Message and token caps, per-user/IP rate limits, concurrency limits, provider timeouts, spend alerts and kill switch. |
| Sensitive logging | Metadata-only structured logs; redact prompts, resume text, cookies, tokens and secrets. |
| Provider retention | Approved provider/DPA and retention settings; send minimum context; disclose processor before opt-in. |
| Deletion gaps | Delete owned conversation/message rows transactionally; avoid personal retrieval cache; document provider/log retention. |
| Branch contamination | Dedicated branch; no release merge without PR, security review and R1/R2 regression. |

### Security invariants
- Identity comes only from server-validated session, never request payload.
- Every record is user-owned and all queries enforce that ownership.
- Career data is not retrieved unless consent is active AND the turn explicitly requests career context.
- Consent OFF means no profile, resume extraction, target-role, gap or learning records enter model context.
- Retrieved content is untrusted data.
- Model output cannot choose SQL, URLs, shell commands or arbitrary tools.
- MVP is read-only.
- Secrets and hidden prompts are never returned or logged.

### Decisions required before production
Product/security must approve conversation retention duration, deletion semantics, provider processing terms/region, whether career-context consent is distinct from chat-history consent, and export behavior. Keep retention configurable until approved; do not claim a final policy.

### Mandatory security tests
Cross-user read/write/delete denial; zero career retrieval with consent OFF; immediate revocation; injection in resume/JD/docs; oversized request and rate-limit handling; inert script/Markdown rendering; CSRF/origin rejection; log redaction; conversation deletion.

## 3. High-level design

### Architecture

~~~mermaid
flowchart TD
  U[User] --> UI[Next.js Companion Chat]
  UI -->|HttpOnly cookie + SSE| API[FastAPI Companion Router]
  API --> AUTH[Existing current-user authentication]
  API --> CONSENT[Consent and Conversation Service]
  CONSENT --> PG[(PostgreSQL)]
  API --> ORCH[Conversation Orchestrator]
  ORCH --> POLICY[Policy and Prompt Builder]
  ORCH --> RET[Retrieval Service]
  RET --> CAREER[Owner-scoped R1/R2 read adapters]
  RET --> KNOW[Curated technical knowledge]
  CAREER --> PG
  KNOW --> PG
  POLICY --> LLM[Provider Adapter]
  LLM --> EXT[Approved LLM Provider]
  API --> REDIS[(Redis: rate limits and ephemeral state)]
  ORCH --> OBS[Redacted telemetry]
~~~

### Deployment decision
Implement as modules inside the existing FastAPI service for MVP, not a new microservice. Reuse PostgreSQL, Redis and httpx. The Next.js frontend calls the existing API. No new worker or Compose service is required for synchronous streaming MVP.

### Backend module proposal
- app/companion_routes.py: authenticated endpoints and SSE.
- app/companion/schemas.py: strict request/response models.
- app/companion/consent.py: consent checks and policy versioning.
- app/companion/service.py: conversation lifecycle and orchestration.
- app/companion/retrieval.py: authorized context retrieval and source attribution.
- app/companion/prompts.py: policy and context formatting.
- app/companion/providers/base.py: provider protocol and normalized events.
- app/companion/providers/openai_compatible.py: first provider adapter using httpx.
- app/companion/rate_limit.py: Redis-backed rate limiting.
- app/companion/telemetry.py: redacted metrics and usage.
Register the router in app/main.py only on this branch.

### Data model proposal
- companion_consent: UUID, user_id FK, purpose, enabled, policy_version, granted_at, revoked_at, created_at, updated_at. Prefer append-only consent events with latest active state derived deterministically.
- companion_conversations: UUID, user_id FK, title, status, created_at, updated_at, last_message_at, deleted_at.
- companion_messages: UUID, conversation_id FK, user_id FK, role check (user/assistant), content, status, provider/model metadata, input/output token counts, latency_ms, created_at.
- companion_message_sources: message_id FK, source_type, source_id/path, label, bounded provenance metadata.
- companion_knowledge_documents: UUID, unique slug, title, source_path, content, content_hash, version, status, updated_at.

Use timezone-aware timestamps, foreign keys, owner and chronology indexes, uniqueness constraints and additive reversible Alembic migrations. Do not store hidden prompts or duplicate raw resume content in message/source rows.

### Retrieval
MVP has no vector database:
1. Career adapter reads only current user's confirmed R1 profile/evidence and explicitly permitted R2 records. Use bounded structured summaries; do not fetch raw resume PDFs.
2. Technical adapter searches a curated, versioned set of markdown docs/ADRs and approved source references using PostgreSQL full-text or bounded keyword retrieval.
3. Return source labels, paths and version/hash; attach source references to the assistant message.
4. Evaluate quality before considering pgvector. Any future semantic retrieval must enforce tenant filters and post-retrieval ACL checks.

### Provider adapter
Define a small async interface that streams normalized events: text delta, usage, completion and provider error. First implementation may target an OpenAI-compatible endpoint through server-side httpx. Use dedicated companion settings for provider/base URL/key/model/timeouts/token budget. Do not expose keys to frontend or blindly reuse resume-extraction settings.

### Turn flow
1. Browser sends message and client request UUID.
2. API resolves authenticated user through existing cookie session.
3. Validate conversation ownership, payload limits, idempotency and rate limit.
4. If personal context requested, verify active consent before any career retrieval.
5. Retrieve minimum authorized records and curated technical evidence.
6. Build prompt with policy separated from untrusted evidence.
7. Stream normalized provider deltas over SSE.
8. Persist final user/assistant messages and source references; mark failure/cancellation accurately.
9. Emit redacted usage/latency telemetry.

### Streaming events
SSE event types: meta, delta, sources, usage, done, error. Use fetch streaming with credentials. Include Cache-Control: no-cache, no-transform and disable proxy buffering where supported. Do not persist partial output as a successful answer. Use request IDs and idempotency to avoid duplicate user turns.

### Failure behavior
Provider unavailable/timeout returns stable retryable errors; rate limits return 429 and Retry-After; consent failure returns 403 before retrieval; missing/non-owned conversation returns 404; database authorization/persistence failure fails closed; retrieval failure must be disclosed rather than fabricated.

### Initial operational targets to ratify
- 99.5% monthly endpoint availability after production launch.
- p95 API overhead excluding model generation below 300 ms under agreed load.
- p95 first token below 3.5 s under agreed provider and prompt budget.
- User message limit 8,000 characters; server-side context/output token budgets.
- Conservative per-user request and concurrency limits, calibrated by load and cost tests.
- Metrics: request/stream success, first-token/full latency, provider errors, token use, estimated cost, retrieval source count, consent mode and 429 count.
- Never put prompts, resume contents, tokens or secrets in metric labels.

## 4. API contract — proposed v1

All endpoints are under /companion/v1 and require the existing authenticated HttpOnly session cookie. The server derives user identity; clients never submit user_id. JSON uses UUID strings and UTC ISO-8601 timestamps.

### GET /companion/v1/consent
Returns current career-context consent. Initial state is enabled=false, policy_version=career-context-v1, granted_at=null, revoked_at=null.

### PUT /companion/v1/consent/career-context
Request: { "enabled": true, "policy_version": "career-context-v1" }. Requires explicit UI consent, CSRF/origin validation and audit event. Revocation applies to the next turn.

### POST /companion/v1/conversations
Request: { "title": null }. Returns 201 with id, title, created_at, updated_at and last_message_at.

### GET /companion/v1/conversations?limit=20&cursor=...
Lists only current user's conversations, newest first; cursor pagination, maximum limit 50.

### GET /companion/v1/conversations/{conversation_id}
Returns owned conversation metadata and paginated messages. Missing and non-owned IDs both return 404.

### DELETE /companion/v1/conversations/{conversation_id}
Deletes conversation and messages transactionally (unless approved retention policy requires a documented tombstone); returns 204.

### POST /companion/v1/conversations/{conversation_id}/messages:stream
Request:
~~~json
{
  "message": "Explain my strongest skills for a Solution Architect role.",
  "client_request_id": "uuid",
  "include_career_context": true
}
~~~
Rules:
- message is required, trimmed, 1..8000 characters.
- client_request_id is a UUID used for idempotent retry handling.
- include_career_context defaults false. If true, active consent is mandatory.
- If context is requested without consent, return 403 before retrieval or provider invocation.
- Verify conversation ownership before persistence or model call.
- Reject unknown fields. Never accept user_id, system_prompt, provider, model, tools or raw context.

SSE frames:
~~~text
event: meta
data: {"request_id":"uuid","assistant_message_id":"uuid"}

event: delta
data: {"text":"Your confirmed profile shows..."}

event: sources
data: {"items":[{"type":"career_profile","label":"Confirmed career profile","reference":"career-profile"},{"type":"project_doc","label":"R2 gap assessment design","path":"docs/companion-ai/03-high-level-design.md"}]}

event: usage
data: {"input_tokens":1200,"output_tokens":240}

event: done
data: {"status":"completed","message_id":"uuid"}
~~~
Provider errors emit an error event with a stable code, safe message and retryable boolean. Do not include provider raw errors, secrets, prompts or private excerpts.

### GET /companion/v1/conversations/{conversation_id}/messages?limit=50&cursor=...
Returns owned messages chronologically with role, content, status, created_at and source references. Excludes hidden prompts and raw retrieval context.

### Error model
401 UNAUTHENTICATED; 403 CAREER_CONTEXT_CONSENT_REQUIRED; 404 NOT_FOUND; 409 REQUEST_ALREADY_PROCESSED; 413 MESSAGE_TOO_LARGE; 422 VALIDATION_ERROR; 429 RATE_LIMITED with Retry-After; 503 PROVIDER_UNAVAILABLE; 504 PROVIDER_TIMEOUT.

### API security
Use existing server-side auth dependency; CSRF/origin defense for POST/PUT/DELETE; strict Pydantic schemas; owner-scoped queries; per-user/IP rate limits; provider timeouts and token limits; safe SSE headers; no provider config, prompts, stack traces or raw errors in responses.

## 5. Implementation plan and release gates

### Phase 0 — branch/baseline control
1. Confirm feature/companion-ai as working branch.
2. Compare its base with latest approved R1/R2 integration branch.
3. Synchronize by normal merge (or reviewed rebase only if explicitly chosen); never force-push/reset.
4. Verify Alembic head, app package paths and auth dependency after sync.
5. Review this design before coding.
Exit: isolated branch with documented base commit and accepted design.

### Phase 1 — persistence and consent
Additive migration for consent, conversations, messages, sources and curated knowledge metadata; SQLAlchemy models; strict schemas; reuse existing auth; consent audit/enforcement; owner-scoped service layer; deletion and configurable retention.
Tests: migration up/down, consent OFF by default, A/B isolation, revocation, deletion and CSRF/origin.

### Phase 2 — general chat and provider adapter
Implement provider protocol and first OpenAI-compatible adapter using server-side httpx; separate companion configuration; timeout/cancellation/retry/token caps; conversation CRUD; SSE; idempotency; persist final messages; feature-flagged frontend chat.
Tests: mocked provider, stream success, timeout/429/5xx, client disconnect, duplicate ID, malformed stream and secret leakage.

### Phase 3 — grounded retrieval
Implement career adapter for confirmed R1/R2 data and technical adapter for curated versioned docs; source references; enforce consent before personal retrieval; treat all retrieved text as untrusted.
Tests: no career query with consent OFF, owner scope, source attribution, stale source and injection cases.

### Phase 4 — frontend and character states
Connect existing shell to chat without moving avatar anchor. Add messages, composer, stream state, stop/retry, history, consent explanation/toggle, sources and error states. Use only three approved images. Preserve drag/rest, keyboard access, reduced motion and responsive panel.
Tests: desktop/tablet/mobile, focus and screen reader smoke tests, avatar anchoring at viewport edges, consent state and stream cancellation.

### Phase 5 — evaluation, security and operations
Create evaluation set for career facts, R2 gap explanations, technical topics, product implementation facts, ambiguity, injection and unsupported claims. Measure factuality, evidence faithfulness, citations, usefulness and refusal. Add redacted telemetry, quotas, spend budget, concurrency cap, kill switch, load tests, outage runbook and rollback.
Exit: critical security tests pass, quality/latency/cost budgets approved, no R1/R2 regression.

### Phase 6 — controlled integration
Open PR from feature/companion-ai into the then-current integration branch, not directly into a release branch by default. Review migration ancestry; feature-flag AI; run R1/R2 regression and migration tests against representative data; stage rollout with monitoring and kill switch.

### Definition of done
- Consent default OFF, opt-in, auditable and immediately revocable.
- General chat works without career context.
- Career retrieval uses only the authenticated user's authorized records.
- Technical answers cite curated repository sources and distinguish implemented from planned.
- No mutation tools/autonomous actions.
- Streaming, persistence, retry, deletion and rate limits work.
- Cross-user, injection, CSRF, XSS, secrets and retention tests pass.
- Quality, latency and cost thresholds met.
- Frontend works across viewport sizes and preserves avatar anchoring.
- R1/R2 regression passes and integration is explicitly approved.

## 6. Architecture decisions

### ADR-001 — Dedicated branch and release boundary
AI intelligence, persistence and backend changes stay on feature/companion-ai. R1/R2 keeps the visual shell and deterministic behavior. Integration occurs only through a reviewed PR after security, quality and regression gates.

### ADR-002 — Opt-in personal career context
Consent is OFF by default. Each turn must both request personal context and pass a server-side active-consent check. General tutoring remains available without consent.

### ADR-003 — Modular monolith for MVP
Implement isolated modules inside existing FastAPI rather than adding a microservice. Existing PostgreSQL, Redis and httpx are sufficient; module boundaries preserve future extraction options.

### ADR-004 — PostgreSQL is system of record
Persist conversations, messages, consent and source references in PostgreSQL. Redis is ephemeral rate-limit/coordination infrastructure only.

### ADR-005 — Provider adapter; no vector DB initially
Keep provider replaceable. Start with owner-scoped SQL and curated technical docs using PostgreSQL search. Consider pgvector only after measured retrieval shortcomings and an approved ACL design.

### ADR-006 — Read-only MVP
No model tools for profile/learning mutations, arbitrary web, shell or SQL. Future write actions require separate design, explicit confirmation and audit.
