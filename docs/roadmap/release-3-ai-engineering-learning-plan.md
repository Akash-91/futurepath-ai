# FuturePath AI — Release 3: Market & Learning Intelligence

> Status: planned scope. This document is not evidence that the features have been implemented.

## Branch strategy

- R2 candidate snapshot: `release/2.0.0`
- R3 working branch: `feature/development-phase-3`
- Source baseline: `feature/development-phase-1-2` at `cec12c1254b91f10f3bca1f8930b604dff39812b`
- Do not create the `v2.0.0` tag or publish a final release until R2 acceptance tests and migration validation pass.

## Product releases

- **R1 — Career Profile Intelligence:** resume ingestion, extraction, evidence and confirmed career profile.
- **R2 — Career Gap Intelligence:** target roles, requirements, normalized skills and explainable gap assessments.
- **R3 — Market & Learning Intelligence:** market job ingestion, skill taxonomy and trends, role clustering, learning-resource ingestion, embeddings, multi-domain filtered RAG and personalized learning recommendations.
- **R4 — Continuous Career Intelligence:** feedback loops, autonomous workflows, agents and MCP integrations. Keep this out of R3 unless explicitly approved.

## R3 product workstreams

1. **Market job ingestion:** permitted sources, adapters, validation, normalization, deduplication, provenance, freshness, background processing, retries and failure handling.
2. **Market skill intelligence:** canonical skill taxonomy, synonyms, categories, role-skill relationships, competency classification, frequency and demand trends, role clustering.
3. **Learning-resource ingestion:** documentation, courses, tutorials, books, articles, certifications and exercises; metadata, objectives, prerequisites, difficulty, skill mapping and provenance.
4. **Embedding infrastructure:** model/version tracking, preprocessing, chunking, vector generation, content hashes, PostgreSQL pgvector persistence, indexes and safe re-embedding.
5. **Multi-domain RAG:** career profiles, job descriptions, market intelligence, skills and learning resources; authorization-aware filtering, semantic/hybrid retrieval, optional reranking, context assembly, grounding and citations.
6. **Personalized recommendations:** combine confirmed profile, target roles, assessed gaps, market demand and learning resources; explain priority, relevance, prerequisites and evidence.
7. **AI quality and production readiness:** evaluation datasets, retrieval/generation metrics, token/cost/latency visibility, prompt/model versioning, security, observability and resilient failure handling.
8. **BTS / Engineering Academy:** continuously document architecture, code paths, diagrams, decisions, tests, lessons, labs and interview checkpoints.

## Recommended implementation order

1. R3 foundation and reconciliation: inspect repository, verify R1/R2 acceptance, review existing embeddings/schema, security and tests.
2. Market intelligence: source adapters, job normalization, skill extraction, taxonomy, clustering and demand analysis.
3. Learning knowledge base: source management, ingestion, parsing, metadata, deduplication and skill mapping.
4. Embedding infrastructure: model choice/versioning, chunking, generation, pgvector storage, indexes and retrieval primitives.
5. Multi-domain RAG: metadata filtering, hybrid retrieval, query rewriting only where useful, measured reranking, context assembly, attribution and abstention.
6. Recommendation engine: deterministic scoring/ranking plus LLM-generated explanations and learning plans.
7. Production hardening: retrieval/generation evaluation, token/cost/latency tracking, security, observability and E2E acceptance.
8. Release checkpoint: acceptance evidence, BTS updates and known limitations. Tag only after validation.

## Mandatory AI engineering curriculum

### A. AI, ML and deep learning foundations
AI vs ML vs deep learning; neural networks, layers, activation functions; training vs inference; supervised/unsupervised learning; classification, clustering, feature engineering and evaluation.

### B. LLM internals and Transformers
Transformer architecture; encoder/decoder and decoder-only models; token embeddings; self-attention; multi-head attention; Query, Key and Value; positional information; pretraining; next-token prediction; weights, parameters, inference and KV cache.

### C. Tokens, tokenization and context windows
Token vs word vs character; token IDs; vocabulary and special tokens; Byte Pair Encoding; multilingual/code tokenization; input/output tokens; context limits and budgeting; truncation; conversation history; compression; KV cache and token cost. Build a token inspection and request-budgeting utility.

### D. Generation and prompting
Autoregressive generation; greedy decoding; temperature; top-k/top-p; stop sequences; output limits; streaming; prompt roles; zero/few-shot prompting; structured outputs; JSON Schema; function/tool calling and prompt injection. Implement versioned prompts and validated outputs with bounded retries.

### E. Embeddings and vector search
Embedding models; vector dimensions; cosine similarity, dot product and Euclidean distance; semantic similarity; chunking; pgvector; HNSW and IVFFlat; metadata filters and embedding versioning.

### F. Retrieval-Augmented Generation
Ingestion, parsing, chunking, overlap, embedding, indexing, semantic/hybrid search, filtering, query rewriting, reranking, context assembly, grounding, citations, abstention and evaluation.

### G. NLP, ML and recommendation systems
Text normalization, TF-IDF, classification, clustering, taxonomy matching, ranking, trend analysis, recommendation systems and hybrid scoring.

### H. Production LLM engineering / LLMOps
Model/prompt versioning; routing; retries; timeouts; rate limits; token budgets; cost; caching; semantic caching; evaluation datasets; faithfulness/groundedness; tracing; PII; isolation and prompt-injection defense.

### I. Agents and MCP — R4 preparation
Agent loops, planning, tool calls, state, memory, workflow orchestration, single vs multi-agent, MCP concepts, permissions and human-in-the-loop evaluation. Study in R3; defer implementation to R4 unless approved.

## BTS / Architecture Explorer requirements

Maintain Product Journey; System and AI Architecture; LLM and Token Explorer; Embedding and RAG Explorer; Market and Recommendation Architecture; Data/API/Code Explorer; Quality and Operations; ADRs and Engineering Academy.

For every significant feature document: business problem, HLD/LLD, sequence and data-flow diagrams, database/API changes, source paths and methods, failure scenarios, tests, security, performance, scalability, cost, alternatives and interview questions.

Use explicit status labels: **Implemented**, **In progress**, **Planned**, **Needs validation**, **Deprecated**. Tie every implementation claim to code, tests or migrations. Update BTS after each meaningful milestone; do not defer it to the end.

## Mandatory implementation/learning loop

1. Business context and measurable outcome.
2. Fundamentals and terminology.
3. Technical deep dive into algorithms, model behavior and failure modes.
4. HLD/LLD, data flow, contracts and boundaries.
5. Alternatives and trade-offs.
6. Incremental implementation.
7. Unit, integration, AI evaluation and E2E tests.
8. Production review: reliability, security, observability, performance and cost.
9. BTS update with source links.
10. Active recall and interview questions.
11. Consolidation notes and remaining knowledge gaps.

## Engineering principles

- Prefer deterministic code for validation, normalization, authorization, deduplication and scoring when it is more reliable than an LLM.
- Evaluate retrieval separately from generation.
- Preserve PostgreSQL as system of record; assess pgvector before adding a separate vector platform.
- Version prompts, models, embedding models, chunking configuration and evaluation datasets.
- Enforce authorization in retrieval queries, not through prompt instructions.
- Treat retrieved content as untrusted; defend against prompt injection.
- Track token usage, latency, cost, retrieval quality and model errors without logging secrets or unnecessary personal data.
- Use bounded retries, timeouts and idempotency.
- Introduce frameworks only when their abstraction provides a demonstrated benefit.

## Definition of done

- Repeatable, provenance-aware market ingestion.
- Validated skill taxonomy and role relationships.
- Learning resources with normalized metadata and skill mappings.
- Versioned, reproducible embedding pipeline.
- Authorization-safe multi-domain retrieval with measured quality.
- Grounded, explainable recommendations with abstention when evidence is weak.
- AI evaluation, security and cross-user isolation tests.
- Token, cost, latency and error telemetry.
- R1/R2 regression and end-to-end acceptance.
- BTS documentation linked to actual source and tests.
- Ability to explain, diagram, test and defend every major architecture decision.

## Git and data safety

Never reset branches, delete migrations, reset PostgreSQL, run destructive Docker volume commands or overwrite local data. Inspect Git status and active branch before writes. Preserve R1/R2 behavior. Validate backend, migrations, frontend, unit, integration and E2E checks. Publish `v2.0.0` only after acceptance evidence is green and the baseline is approved.
