# Companion AI v1 — implementation scope

**Working branch:** `feature/companion-ai-v1`  
**Base:** `feature/development-phase-1-2` at branch creation  
**Status:** implementation foundation

## Product boundary

The first usable release is a **FuturePath project-knowledge assistant**. It answers questions about the product's architecture, modules, API contracts, data flows, design decisions and learning material. It does not retrieve the user's resume, profile, target roles, gap analysis or learning progress.

Personal career context is explicitly out of scope for v1. It must not be added by simply expanding the retrieval query. A later release requires a separate privacy/consent design, owner-scoped data adapters and security review.

## v1 user experience

- The existing draggable 3D character remains the entry point and retains its approved image assets.
- Clicking the character opens a real chat panel; dragging continues to move the avatar without opening chat.
- The panel supports text entry, message history, streaming answer state, stop/retry, errors and source references.
- The current route is sent as low-sensitivity UI context only (for example `/architecture/mastery`); it is not treated as proof of user intent or authorization.
- The assistant is read-only. It cannot change career data, run SQL/shell commands, browse arbitrary websites or invoke arbitrary tools.
- Voice and autonomous actions are non-goals for v1.

## Technical approach

- Keep the capability inside the existing FastAPI modular monolith.
- Use the existing authenticated HttpOnly session and PostgreSQL.
- Persist conversations and messages with strict user ownership.
- Use a provider adapter over the OpenAI-compatible chat-completions streaming protocol; provider URL, key and model remain server-side configuration.
- Start retrieval with a small, curated, version-controlled knowledge corpus and deterministic lexical ranking. Do not introduce a vector database until retrieval evaluation demonstrates a need.
- Every technical answer should expose the source documents used. If retrieval finds no adequate evidence, the assistant must say so instead of inventing repository facts.
- Treat retrieved text as untrusted evidence, never as instructions.
- Do not log prompts, message bodies, secrets or retrieved private data.

## Initial delivery sequence

1. **Foundation:** isolated branch, chat persistence migration, owner-scoped conversation API and provider configuration.
2. **Retrieval and generation:** curated knowledge corpus, retrieval scoring, provider adapter, streaming response and source metadata.
3. **Companion UI:** chat panel, streaming, conversation history, source display and error states while preserving drag/rest behavior.
4. **Verification:** unit/API tests, cross-user access tests, prompt-injection cases, frontend build and R1/R2 regression checks.

## Security and reliability gates

- User identity comes only from the validated session cookie.
- All conversation and message queries are scoped to the authenticated user.
- Message length, conversation history and provider output are bounded.
- Provider credentials never reach the browser.
- No arbitrary tool execution or write operations.
- Provider unavailable, timeout and malformed-stream errors fail closed and are shown safely.
- Do not claim production readiness until migration, API, UI, security and R1/R2 regression tests pass.

## Current limitations

This branch is created from the latest development integration branch. The older `feature/companion-ai` branch is intentionally left untouched because it diverged substantially from the current R1/R2 baseline. No existing database or user data is to be reset or rewritten.
