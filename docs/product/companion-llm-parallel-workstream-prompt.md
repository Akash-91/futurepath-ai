# FuturePath AI — 3D Companion + LLM Workstream (Parallel Development)

This is a separate workstream from the main FuturePath AI product. Do not mix unfinished agent/LLM implementation into R1, R2, Architecture Explorer, or the main product release branch.

## Product intent
Build a persistent, polished 3D character companion for the FuturePath AI career intelligence workspace. The character is a friendly guide that can eventually hold context-aware conversations, explain career insights, coach learning, and navigate the product.

## Non-negotiable character identity
Use only the three original user-supplied character images:
- Thoughtful Girl with Pink Crossbody Bag — thoughtful pose.
- Cheerful Girl with Kitty Bag — cheerful pose.
- Cheerful Pink Tutu Girl with Cat Bag — waving pose.

These are the same character. Preserve the exact face, eyes, hair, ponytail, flower accessories, pink outfit, shoes, proportions and pink cat bag. Do not generate alternative character designs or change clothing/identity. Expressions and poses may vary only by using the supplied approved images. The checkerboard pattern in the original WebP files is a baked background; if preparing transparent assets, remove only the background pixels and do not retouch or redraw the character.

## Workstream boundaries
- Develop this in a separate chat and preferably a dedicated branch such as `feature/companion-ai`.
- Do not reset, rebase destructively, or overwrite the main project branch.
- Main FuturePath integration should remain a visual companion shell with deterministic route-aware greetings/actions until the AI workstream is ready.
- Do not claim that a real chatbot exists until model calls, conversation state, safety controls, and tests are implemented.

## LLM companion capabilities to design
1. Context-aware career assistant: explain R1 profile evidence, R2 skill gaps, learning plans and interview preparation.
2. Architecture tutor: explain technologies and implementation facts from the verified FuturePath codebase, distinguish implemented vs planned, cite repository paths/docs, and avoid inventing system behaviour.
3. Guided actions: suggest navigation and user-approved actions; never silently change user data.
4. Memory: user-controlled, scoped, inspectable career-learning context with deletion/export policy.
5. Multimodal future: optional voice/avatar animation, only after text conversation quality and privacy controls are reliable.

## Architecture questions to resolve before coding
- Separate companion frontend widget from backend conversation orchestration.
- Provider-agnostic model adapter; no hard-coded vendor lock-in.
- Conversation/session persistence and user-level authorization.
- Retrieval grounded in product docs, API schemas, code references and the user's own approved career data.
- Prompt-injection defence for resumes, job descriptions, retrieved documents and tool outputs.
- Tool allow-list, schema validation, explicit confirmation for writes, audit trail and rate limits.
- Token budgets, latency targets, streaming, retries, timeouts, fallbacks and cost controls.
- PII minimization, retention, export/delete, consent and secrets handling.
- Evaluation dataset for factuality, grounding, career usefulness, refusal behaviour, latency and cost.

## Required delivery sequence
Phase A — Product brief and UX: interaction states, personality, accessibility, mobile behaviour, pose-selection rules, idle/open/typing/speaking/error states.
Phase B — Technical design: HLD, LLD, API contracts, data model, ADRs, threat model, sequence diagrams and operational SLOs.
Phase C — Text MVP: authenticated conversation API, provider adapter, grounded retrieval, streaming response, session persistence, telemetry and tests.
Phase D — Tool use: read-only product navigation/context tools first; write actions require explicit confirmation and audit.
Phase E — Character animation: map approved poses to deterministic states; do not generate or alter the character identity.
Phase F — Evaluation and release: red-team prompt injection, privacy tests, quality evaluation, load tests, cost budget, rollback plan and staged rollout.

## First task in the separate chat
Start by reading this prompt and asking only for missing product decisions. Then produce a concise product brief, threat model, HLD, API contract and phased implementation plan. Do not begin coding until the design is reviewed. Keep all work on the dedicated companion branch and periodically provide a merge-ready integration summary for the main FuturePath project.
