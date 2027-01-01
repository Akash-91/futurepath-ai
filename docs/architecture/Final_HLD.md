
# FuturePath AI
## Final End-to-End High-Level Design

**Product:** FuturePath AI  
**Architecture Scope:** Release 1 → Release 4  
**Document Type:** Master Product & Architecture HLD  
**Status:** Baseline / Living Architecture  
**Purpose:** Single authoritative end-to-end architecture document

---

# 1. Executive Summary

FuturePath AI is a personal career and future intelligence platform.

Its fundamental question is:

> **“Given who I am today, what is happening in the market, where am I falling short, what should I learn next, and which opportunities are relevant to me?”**

FuturePath AI progressively evolves from understanding a person's current career profile into a continuous career intelligence system.

The architecture deliberately evolves through four releases:

```text
R1
Career Profile Intelligence
        ↓
R2
Career Gap & Target Role Intelligence
        ↓
R3
Market & Learning Intelligence
        ↓
R4
Continuous Personal Career Intelligence
```

The architecture is intentionally **progressive**.

We do not deploy the R4 architecture on Day 1.

Instead:

> **Complexity is introduced only when the product requirements, workload or operational characteristics justify it.**

---

# 2. Product Vision

FuturePath AI combines four dimensions:

```text
┌─────────────────────┐
│       PERSON        │
│ Resume              │
│ Experience          │
│ Skills              │
│ Career history      │
└──────────┬──────────┘
           │
           ▼
┌─────────────────────┐
│    INTELLIGENCE     │
│ Profile analysis    │
│ Gap analysis        │
│ Semantic matching   │
│ Recommendations     │
└──────────┬──────────┘
           │
           ▼
┌─────────────────────┐
│       MARKET        │
│ Jobs                │
│ Roles               │
│ Skills              │
│ Trends              │
│ Requirements        │
└──────────┬──────────┘
           │
           ▼
┌─────────────────────┐
│       ACTION        │
│ Skills to learn     │
│ Learning paths      │
│ Opportunities       │
│ Career progression  │
└─────────────────────┘
```

---

# 3. Architectural Principles

## 3.1 Justified Complexity

Do not introduce technology because it is fashionable.

Every major architectural decision follows:

```text
Problem
   ↓
Constraints
   ↓
Alternatives
   ↓
Pros / Cons
   ↓
Trade-off
   ↓
Decision
   ↓
Change Trigger
```

---

## 3.2 Deterministic Over Generative

LLMs should primarily:

- extract
- interpret
- summarize
- reason

Deterministic application logic should:

- validate
- compare
- calculate
- rank
- persist
- enforce rules

---

## 3.3 Asynchronous by Default

Long-running operations should not block user-facing HTTP requests.

Examples:

- PDF extraction
- LLM inference
- embeddings
- large-scale job ingestion
- market processing
- learning-resource ingestion

---

## 3.4 Evidence Before Intelligence

FuturePath should distinguish:

```text
Fact
↓
Inference
↓
Recommendation
```

Example:

**Fact**

> User worked with Kubernetes.

**Inference**

> User likely has practical Kubernetes experience.

**Recommendation**

> Advanced Kubernetes networking may be useful for the target role.

---

## 3.5 PostgreSQL as the Initial Source of Truth

The career domain is highly relational.

Therefore:

```text
Users
Profiles
Experiences
Skills
Evidence
Roles
Requirements
Gaps
Feedback
```

remain relational data.

Vectors are initially stored alongside this data using pgvector.

---

## 3.6 Evolution Over Premature Distribution

R1 starts with:

```text
Modular Monolith
```

not:

```text
Microservices
```

Distributed architecture is introduced only when measurable architectural pressure appears.

---

# 4. Release Strategy

| Release | Product Question | Main Capability |
|---|---|---|
| R1 | What do we know about me? | Career profile foundation |
| R2 | What am I missing for a target role, and what should I do next? | Career intelligence MVP |
| R3 | How do we build advanced AI capabilities? | Embeddings, semantic search, vector database, RAG, AI/ML, evaluation and agentic AI |
| R4 | How can I improve my resume for a target job? | ATS analysis and resume optimization |
| R5 | Which real jobs are relevant to me? | Job-market integrations, discovery and matching |
| R6 | How can I manage and automate applications? | Application preparation, user-approved automation and tracking |

### Release numbering alignment

This roadmap is the current product-scope authority. Some detailed sections later in this HLD were drafted under an earlier release numbering. Preserve their technical ideas, but interpret them using this current mapping:

- **R3 AI Engineering:** embeddings, semantic retrieval, vector storage, RAG, evaluation, learning-resource retrieval and agentic workflows. The technical material in the RAG sections remains relevant to R3.
- **R4 ATS and resume optimization:** job-specific resume analysis, evidence-backed keyword/skill alignment, resume variants and cover-letter support. This is a new product scope to detail when R4 begins.
- **R5 Job Market Intelligence:** job-description ingestion at scale, supported job-source integrations, market demand, role clusters, job discovery and matching. Earlier market-intelligence sections are future R5 material, not current R3 scope.
- **R6 Application Automation:** user-approved application preparation, form/workflow automation, application tracking and follow-up. Earlier agent, MCP, event and service-evolution designs are candidate implementation patterns for R6 where justified.

Do not start R3–R6 implementation before R2 acceptance. This crosswalk changes product release sequencing; it does not claim that those future capabilities are implemented.

---

# 5. RELEASE 1 — Career Profile Intelligence

## 5.1 Goal

Answer:

> **“What do we understand about my career today?”**

---

## 5.2 User Journey

```text
Upload Resume
      ↓
Validate
      ↓
Store
      ↓
Create Processing Job
      ↓
Async Worker
      ↓
Extract PDF Text
      ↓
Normalize Text
      ↓
Structured LLM Extraction
      ↓
Schema Validation
      ↓
Evidence Validation
      ↓
Skill Normalization
      ↓
Generate Embeddings
      ↓
PostgreSQL + pgvector
      ↓
Career Profile
      ↓
User Review
      ↓
User Correction
```

---

# 6. R1 Functional Scope

### Authentication

Users can securely access their profile.

### Resume ingestion

Users can upload resumes.

### Processing

Resume processing occurs asynchronously.

### Extraction

Extract:

- career summary
- companies
- roles
- dates
- responsibilities
- skills
- education
- evidence

### Skill intelligence

For each skill:

- canonical skill
- evidence
- confidence
- estimated proficiency
- semantic embedding

### User correction

The user can correct extracted information.

### Processing status

```text
PENDING
   ↓
PROCESSING
   ↓
COMPLETED

or

FAILED
```

---

# 7. R1 Architecture

```text
                         ┌───────────────┐
                         │     USER      │
                         └───────┬───────┘
                                 │ HTTPS
                                 ▼
                       ┌──────────────────┐
                       │ Next.js / React  │
                       └────────┬─────────┘
                                │ REST
                                ▼
                  ┌──────────────────────────┐
                  │        FastAPI           │
                  │     Modular Monolith     │
                  │                          │
                  │ Auth                     │
                  │ Resume                   │
                  │ Profile                  │
                  │ Skills                   │
                  │ Jobs                     │
                  └───────┬───────────┬──────┘
                          │           │
                       enqueue      database
                          │           │
                          ▼           ▼
                     ┌────────┐ ┌──────────────┐
                     │ Redis  │ │ PostgreSQL   │
                     │ Broker │ │ + pgvector   │
                     └───┬────┘ └──────▲───────┘
                         │              │
                         ▼              │
                  ┌──────────────┐     │
                  │ Celery       │─────┘
                  │ Worker Pool  │
                  │              │
                  │ PDF Parser   │
                  │ LLM          │
                  │ Validation   │
                  │ Embeddings   │
                  └──────┬───────┘
                         │
                         ▼
                  ┌──────────────┐
                  │ External AI  │
                  │ LLM + Embed  │
                  └──────────────┘
```

---

# 8. R1 AI Pipeline

```text
PDF
 ↓
File Validation
 ↓
PDF Extraction
 ↓
Text Normalization
 ↓
Structured LLM
 ↓
Pydantic Validation
 ↓
Evidence / Provenance
 ↓
Skill Normalization
 ↓
Embedding
 ↓
PostgreSQL + pgvector
```

Initial PDF technology:

- pypdf
- pdfplumber

OCR is deferred until actual input data proves it is required.

The attached stack document explicitly uses pypdf/pdfplumber for local extraction and structured LLM output for reliable entity creation.

---

# 9. R1 Data Model

Core entities:

```text
User
 │
 └── CareerProfile
       │
       ├── Experience
       │
       ├── Education
       │
       └── ProfileSkill
              │
              ├── Skill
              │
              └── SkillEvidence

User
 │
 └── Resume
       │
       └── ProcessingJob
```

Important principle:

> Resume binary storage and relational career metadata should be treated as separate concerns.

The exact object-storage technology remains an implementation decision until R1 storage requirements are finalized.

---

# 10. R1 Reliability

The system must tolerate:

- corrupted PDF
- parser failure
- LLM timeout
- LLM unavailable
- malformed LLM response
- embedding failure
- Redis failure
- worker crash
- PostgreSQL failure
- duplicate submission

---

## Retry

Transient failure:

```text
Retry
 ↓
Backoff
 ↓
Bounded Attempts
```

Permanent failure:

```text
FAILED
```

---

## Idempotency

Use:

- document fingerprint
- job identifier
- uniqueness constraints
- transactional persistence
- idempotency key where appropriate

Goal:

> A retry must not create duplicate career data.

---

# 11. R1 Security

Security starts from R1.

Controls include:

- TLS
- authentication
- authorization
- input validation
- file validation
- rate limiting
- least privilege
- encrypted storage
- secure secret handling
- sanitized logs
- deletion capability
- auditability

Never log:

- resume content
- access tokens
- API keys
- passwords
- sensitive LLM prompts

---

# 12. R1 Observability

### Logs

Application events without sensitive content.

### Metrics

- API latency
- p95/p99
- request rate
- error rate
- queue depth
- task age
- retries
- processing time
- LLM latency
- LLM failures
- embedding latency
- DB latency
- extraction success

### Tracing

```text
request_id
   ↓
job_id
   ↓
worker task
   ↓
LLM request
   ↓
database transaction
```

---

# 13. R1 Deployment

Local development:

```text
Docker Compose
```

Services:

```text
Frontend
API
Worker
Redis
PostgreSQL + pgvector
```

CI/CD:

```text
Git Push
 ↓
Lint
 ↓
Unit Tests
 ↓
Integration Tests
 ↓
Security Checks
 ↓
Build
 ↓
Deploy
```

---

# 14. RELEASE 2 — Career Gap & Target Role Intelligence

## Goal

Answer:

> **“Given a target role, what am I missing and how significant is the gap?”**

---

# 15. R2 New Capabilities

R2 adds:

- target-role create, edit, archive, restore and delete lifecycle
- job-description paste and PDF/DOCX ingestion
- deterministic requirement extraction with source traceability
- user review/correction and explicit requirement confirmation
- versioned starter skill aliases and explicit related-skill rules
- deterministic gap scoring against confirmed R1 profile evidence
- matched / partial / missing / unknown classifications
- evidence-backed explanations and immutable assessment history
- prioritized learning, practice and practical-project actions
- persisted action progress tracking

Semantic retrieval, embeddings, vector databases and RAG are intentionally reserved for R3.

---

# 16. R2 Architecture

```text
                 Confirmed R1 Profile
                         │
                         ▼
 Target Role + Job Description (pasted / PDF / DOCX)
                         │
                         ▼
              Deterministic Extraction
                         │
                         ▼
           User Review / Correction / Confirm
                         │
                         ▼
              Explicit Skill Normalization
                         │
                         ▼
              Deterministic Gap Engine
                         │
                         ▼
       Matched / Partial / Missing / Unknown
                         │
             ┌───────────┴───────────┐
             ▼                       ▼
     Evidence Explanation      Prioritized Actions
                                     │
                                     ▼
                             Progress Tracking
```

---

# 17. R2 Matching Model

R2 deliberately uses a transparent deterministic baseline. It does not claim semantic similarity.

Use:

```text
Exact / Alias Skill Identity
      +
Explicit Related-Skill Rules
      +
Deterministic Scoring
      +
Confirmed R1 Evidence
```

Example:

```text
Target: Kubernetes
User: Kubernetes
→ matched

Target: Playwright
User: Selenium
→ partial (explicitly related tools)

Target: Azure
User: no confirmed cloud skill
→ missing

Target: proprietary platform Zeta
User: no reliable taxonomy mapping
→ unknown
```

Semantic similarity and embedding-based matching are R3 capabilities, and should be introduced only with an evaluation set that demonstrates measurable improvement over this baseline.

---

# 18. R2 Gap Categories

| Classification | Meaning |
|---|---|
| matched | Confirmed profile evidence directly demonstrates the requirement |
| partial | Related or overlapping confirmed evidence exists, but does not fully demonstrate it |
| missing | No confirmed profile skill demonstrates the mapped requirement |
| unknown | Requirement is not mapped with adequate confidence and needs manual review |

Important:

> Unknown does not mean missing. The user can correct or map a requirement before confirming it.

---

# 19. R2 Output

The user sees:

- overall known-requirement fit and scoring version;
- mapped and unknown requirement counts;
- matched / partial / missing / unknown classifications;
- the confirmed R1 evidence and rationale behind each result;
- prioritized learning, practice and project actions;
- persisted action progress and previous assessment history.

The score is not a hiring probability. Unknown requirements are excluded from the known-requirement denominator.

### R2 assessment provenance

Each assessment records three separate provenance values:

- raw job-description `source_content_hash`;
- user-reviewed `requirements_snapshot_hash`;
- confirmed candidate `profile_snapshot_hash`.

Each `RequirementMatch` stores the exact requirement wording, normalized skill and importance used at assessment time. Later edits to the source affect only future assessments. Migrations `0014_r2_career_actions` and `0015_r2_assessment_snapshots` persist action tracking and immutable requirement snapshots.

---

# 20. RELEASE 3 — AI Engineering Deep Dive

## Goal

Answer:

> **“How do we build reliable AI systems that understand, retrieve, reason over and explain career knowledge?”**

---

# 21. R3 New Capabilities

R3 adds:

- embedding fundamentals and embedding-generation pipelines
- semantic search and similarity evaluation
- vector database evaluation and integration
- hybrid retrieval and reranking
- production RAG ingestion, chunking, retrieval and grounded generation
- structured LLM extraction and reasoning
- prompt/version management and model evaluation
- AI quality, latency, cost and observability measurement
- learning-resource retrieval and grounded explanations
- agentic workflows with bounded tools, approvals and guardrails

---

# 22. R3 Architecture

```text
Confirmed Career Profile + Confirmed Role Requirements
                         │
                         ▼
              Content Preparation
        (normalization, chunking, metadata)
                         │
                         ▼
               Embedding Generation
                         │
                         ▼
              Vector + Keyword Index
                         │
                         ▼
              Hybrid Retrieval / Filters
                         │
                         ▼
                 Reranking + Context
                         │
                         ▼
              Grounded LLM Generation
                         │
                         ▼
             Evaluation + Observability
                         │
                         ▼
            Explainable Career Guidance
```

---

# 23. R3 RAG

RAG is intentionally introduced here rather than R1.

By R3 there are meaningful knowledge domains:

```text
Career Profile
      +
Role Requirements
      +
Market Requirements
      +
Historical Career Paths
      +
Learning Resources
```

---

## Retrieval architecture

Instead of:

```text
Query
 ↓
Top-K vectors
 ↓
LLM
```

use:

```text
User Context
     │
     ├── Career knowledge
     ├── Market knowledge
     ├── Role knowledge
     └── Learning knowledge
              │
              ▼
       Filtered Retrieval
              │
              ▼
        Context Assembly
              │
              ▼
              LLM
```

The comprehensive attached HLD explicitly proposes multi-domain filtered RAG across skills, market requirements and historical paths.

---

# 24. R3 Learning Intelligence

The system should move beyond:

> “Learn Kubernetes.”

toward:

> “You are missing Kubernetes Pod Lifecycle knowledge. Here is the relevant learning material and why it matters for your target role.”

Learning resources may eventually include:

- documentation
- courses
- articles
- transcripts
- educational content

Educational RAG is a future capability identified in the broader HLD.

---

# 25. R5 Job Market Intelligence

The system can calculate:

```text
Skill frequency
Skill importance
Role demand
Emerging skills
Skill combinations
Role clusters
```

Potential clustering:

```text
Job Descriptions
       ↓
Embeddings
       ↓
Clustering
       ↓
Emerging Role Patterns
```

For example:

```text
LLM
+
RAG
+
LangChain
+
Python
```

may reveal an emerging role pattern.

The broader HLD proposes DBSCAN-style market clustering as a future intelligence capability.

---

# 26. RELEASE 4 — Resume and ATS Optimization

## Goal

Become a continuously improving personal career intelligence system.

Answer:

> **“Based on my current career, market changes, actions and outcomes, what should I do next?”**

---

# 27. R4 Capabilities

R4 focuses on making a candidate's resume more relevant to a specific target role:

- ATS-oriented resume structure and readability analysis
- job-description-to-resume keyword and skill alignment
- evidence-backed recommendations for missing or weak resume content
- user-approved resume rewrites and bullet improvements
- role-specific resume versions and version history
- cover-letter generation aligned to confirmed candidate evidence
- safeguards against inventing experience, skills or achievements

---

# 28. RELEASE 6 — Application Automation and Feedback Loop

R6 application workflow:

```text
Relevant Job Selected
       ↓
Candidate Evidence + ATS-Ready Resume
       ↓
Application Packet Preparation
       ↓
User Review and Explicit Approval
       ↓
Supported Portal/API Submission
       ↓
Application Status Tracking
       ↓
Follow-up / Interview Workflow
```

Submission must use officially supported APIs or permitted workflows. The user remains in control of final submission; the system must not bypass portal protections or apply without authorization.

```text
Recommendation
      ↓
User Action
      ↓
Learning / Application / Job Search
      ↓
Career Outcome
      ↓
User Feedback
      ↓
Observed Progress
      ↓
Recommendation Evaluation
      ↓
Improved Recommendation
```

Important terminology:

> **Feedback-driven recommendation learning**

Do not automatically call this RLHF unless a genuine reinforcement-learning/human-feedback training system is implemented.

The broader HLD describes both implicit career progression and explicit user ratings as inputs into a learning loop.

---

# 29. R6 Agents and Workflow Orchestration

Agents are not automatically required.

They become useful when FuturePath needs autonomous multi-step workflows such as:

```text
Find target role
 ↓
Research market
 ↓
Analyze user's gap
 ↓
Search learning resources
 ↓
Build learning plan
 ↓
Evaluate progress
 ↓
Reassess
```

Until that complexity exists:

> deterministic workflows are preferred.

---

# 30. R6 MCP and External Tool Integrations

MCP/tool calling becomes useful when FuturePath needs standardized access to external tools/data sources.

Potential examples:

```text
Job platforms
Learning platforms
Career data
Calendars
Productivity tools
External knowledge
```

MCP should be introduced because of an integration requirement, not simply because it is available.

---

# 31. R6 Event Architecture

Potential evolution:

```text
                    Event Bus
                       │
        ┌──────────────┼───────────────┐
        ▼              ▼               ▼
 Career Service   Market Service   Learning Service
```

Kafka becomes a candidate when we have:

- multiple independent consumers
- durable event history
- replay
- high event volume
- independent event-driven services

---

# 32. R6 Microservices Evolution

The modular monolith may eventually evolve into:

```text
                API Gateway
                     │
      ┌──────────────┼──────────────┐
      ▼              ▼              ▼
 Career Service   Market Service  Learning Service
      │              │              │
      └──────────────┼──────────────┘
                     ▼
              Event Infrastructure
```

But this is **trigger-based**, not predetermined.

---

# 33. Complete Architecture Evolution

```text
R1
┌────────────────────────────────────┐
│ Modular Monolith                   │
│ FastAPI                            │
│ Redis + Celery                     │
│ PostgreSQL + pgvector              │
│ Structured AI extraction           │
└────────────────────────────────────┘
                  │
                  ▼
R2
┌────────────────────────────────────┐
│ + Target Roles                     │
│ + JD Processing                    │
│ + Hybrid Matching                  │
│ + Gap Analysis                     │
└────────────────────────────────────┘
                  │
                  ▼
R3
┌────────────────────────────────────┐
│ + Market Intelligence              │
│ + RAG                              │
│ + Learning Knowledge               │
│ + Role Clustering                  │
│ + Personalized Learning            │
└────────────────────────────────────┘
                  │
                  ▼
R4
┌────────────────────────────────────┐
│ + Continuous Feedback              │
│ + Career Outcomes                  │
│ + Advanced Intelligence            │
│ + Agents where justified           │
│ + MCP where justified              │
│ + Events where justified           │
│ + Distributed architecture         │
└────────────────────────────────────┘
```

---

# 34. Cross-Release Data Architecture

The logical evolution is:

```text
                    USER
                     │
                     ▼
              CAREER PROFILE
                     │
          ┌──────────┼──────────┐
          ▼          ▼          ▼
      EXPERIENCE   SKILLS    EVIDENCE
                     │
                     ▼
                TARGET ROLE
                     │
                     ▼
              REQUIREMENTS
                     │
                     ▼
                GAP ANALYSIS
                     │
                     ▼
              MARKET CONTEXT
                     │
                     ▼
             LEARNING CONTENT
                     │
                     ▼
             RECOMMENDATIONS
                     │
                     ▼
                USER ACTION
                     │
                     ▼
              CAREER OUTCOME
                     │
                     └──────────────► FEEDBACK
```

---

# 35. Storage Evolution

## R1

```text
PostgreSQL + pgvector
```

## R2

Same primary architecture.

Additional entities:

```text
TargetRole
RoleRequirement
GapAnalysis
```

## R3

Additional knowledge domains:

```text
MarketRequirement
MarketSkill
JobDescription
LearningResource
LearningChunk
```

## R4

Potential supporting systems:

```text
Event Store / Kafka
Dedicated vector infrastructure
Caches
Analytics/feature stores
```

Only when justified.

---

# 36. Scaling Evolution

## R1

```text
API
 ↓
Redis
 ↓
Workers
 ↓
PostgreSQL
```

Scale API and workers independently.

---

## R2

Increase:

- matching workload
- JD ingestion
- vector queries
- database read workload

---

## R3

Introduce:

- worker pools by workload
- market ingestion workers
- RAG retrieval optimization
- caching
- potentially read replicas
- potentially specialized vector infrastructure

---

## R4

Potentially:

- Kubernetes/OpenShift
- autoscaling
- Kafka
- independent services
- specialized databases
- advanced caching
- multi-region architecture if required

---

# 37. Security Evolution

Security remains a cross-release concern.

R1:

```text
Authentication
Authorization
Encryption
Secrets
Safe logging
```

R2:

```text
Role/JD data isolation
```

R3:

```text
External knowledge provenance
Prompt injection defense
Source trust
Content filtering
```

R4:

```text
Tool authorization
Agent permissions
External-system access control
Audit trails
Fine-grained policies
```

---

# 38. Reliability Evolution

R1:

```text
Retry
Idempotency
Failure states
Worker isolation
```

R2:

```text
Matching failure isolation
```

R3:

```text
RAG fallback
Source failure handling
Market ingestion recovery
```

R4:

```text
Event replay
Dead-letter processing
Distributed failure isolation
Disaster recovery
Potential multi-region recovery
```

---

# 39. Observability Evolution

R1:

```text
Logs
Metrics
Traces
```

R2:

```text
Matching quality
Gap-analysis latency
```

R3:

```text
Retrieval quality
RAG latency
Token cost
Recommendation acceptance
```

R4:

```text
Recommendation usefulness
Career outcome metrics
Feedback quality
Agent/tool success
End-to-end business KPIs
```

---

# 40. Complete FuturePath Architecture

```text
                              USER
                                │
                                ▼
                         ┌─────────────┐
                         │  Next.js    │
                         └──────┬──────┘
                                │
                                ▼
                    ┌────────────────────────┐
                    │ FuturePath API         │
                    │                        │
                    │ Career                 │
                    │ Roles                  │
                    │ Matching               │
                    │ Market                 │
                    │ Learning               │
                    │ Recommendations        │
                    └───────────┬────────────┘
                                │
                    ┌───────────┴────────────┐
                    ▼                        ▼
               PostgreSQL               Redis
                    │                        │
                    │                   Async Jobs
                    │                        │
                    ▼                        ▼
               pgvector                 Workers
                                             │
                    ┌────────────────────────┼───────────────┐
                    │                        │               │
                    ▼                        ▼               ▼
                  LLM                    Embeddings       RAG
                    │                        │               │
                    └────────────────────────┼───────────────┘
                                             │
                                             ▼
                                    Intelligence Engine
                                             │
                          ┌──────────────────┼──────────────────┐
                          ▼                  ▼                  ▼
                       Career             Market            Learning
                       Gap                 Trends            Paths
                          │                  │                  │
                          └──────────────────┼──────────────────┘
                                             ▼
                                      Recommendations
                                             │
                                             ▼
                                           USER
                                             │
                                             ▼
                                         FEEDBACK
                                             │
                                             ▼
                                  Continuous Intelligence
```

---

# 41. Final Architecture Philosophy

FuturePath AI is not designed as a collection of technologies.

It is designed as an evolving system:

```text
Understand Person
      ↓
Understand Target
      ↓
Understand Gap
      ↓
Understand Market
      ↓
Understand Learning
      ↓
Recommend Action
      ↓
Observe Outcome
      ↓
Learn
      ↓
Repeat
```

The architecture follows the same progression.

---

# 42. Final Design Statement

> **R1 establishes trustworthy career data.**
>
> **R2 turns that data into measurable capability gaps.**
>
> **R3 adds market and learning context through retrieval and intelligence.**
>
> **R4 creates a continuous feedback-driven career intelligence system.**

The architecture deliberately starts simple and becomes distributed only when the product earns that complexity.

---

# 43. Living Architecture Rule

This document is the **architecture baseline**, not an immutable contract.

During implementation, if testing, workload measurements, real user data or operational experience proves that a decision should change:

```text
Observe
 ↓
Measure
 ↓
Challenge decision
 ↓
Document reason
 ↓
Update HLD
 ↓
Update Architecture Decision Runbook
 ↓
Implement
```

No architecture decision should change silently.

# 44. Learning Analytics & Reading Intelligence

FuturePath now includes a first-party learning-engagement capability inside the authenticated Behind the Scenes knowledge experiences. The Next.js ReadingCoach records one visit per stable content item, accumulates bounded active-time heartbeats, tracks maximum exploration progress and stores a completion marker after a learner writes a short explanation and self-attests understanding. FastAPI exposes authenticated /learning routes and PostgreSQL stores one compact learning_sessions row per visit. This remains part of the existing modular monolith; Redis, Celery, Kafka and a separate analytics store are not justified for this workload today.

The metrics are deliberately modest: visits, total accepted active seconds, average and median active time per visit, completed checks, unique topics and last-viewed timestamps. A visit is not a unique person count. Average duration can be skewed by long sessions. Completion is not an objective mastery score. The browser's visibility/focus state is an estimate and cannot prove attention. The server caps each heartbeat against server-observed elapsed time and uses sequence numbers and row locks to reduce replay/concurrency errors.

Privacy boundary: the server stores engagement aggregates and reflection character count only. It does not store raw reflection text, notebook notes, keystrokes or scroll trails. Learning records are user-scoped and cascade on account deletion. A formal retention/export/delete policy and durable offline heartbeat queue remain launch hardening items. See docs/architecture/learning-analytics-reading-intelligence.md for the detailed API, data model, threat controls, failure modes, test strategy and roadmap.
