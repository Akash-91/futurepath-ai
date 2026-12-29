# FuturePath AI — Product Roadmap & Execution Agreement

**Status:** Agreed product direction and delivery guardrails  
**Current delivery branch:** `feature/development-phase-1-2`  
**Current objective:** Complete a usable Release 2.0 career-intelligence MVP, then move deliberately into deep AI engineering.

This document is the roadmap source of truth for planning FuturePath AI work. Consult it before proposing scope changes. Existing implementation and detailed engineering documents remain authoritative for what is actually built; this roadmap defines what we intend to deliver and in what order.

---

## 1. Product vision

FuturePath AI helps a candidate move from a resume to a stronger career position:

1. Build and maintain a verified career profile from a resume.
2. Select a target role and provide a relevant job description.
3. Understand the difference between the candidate's demonstrated capabilities and the job's requirements.
4. Turn those gaps into prioritized, actionable learning and project work.
5. Improve the candidate's employability and, in later releases, discover and apply to relevant jobs.

The product must provide useful, explainable career intelligence. It must not present unsupported AI guesses as facts.

## 2. Release plan

### Release 1.0 — Career Profile Foundation

**Purpose:** Give each resume a reliable, independent, editable career profile.

Scope:
- Resume upload and PDF/DOCX text extraction.
- One career profile per resume; the selected primary resume controls the active profile shown in Career Profile and used by R2.
- Keep experience, education, projects, certifications and skills isolated by source resume. Switching primary resumes never merges or overwrites profiles; deleting a resume removes its dependent profile data.
- Background processing with visible processing status and failure handling.
- Structured career profile: headline, summary, location, experience, skills and relevant career information.
- User review, confirmation and editing of extracted information.
- Persistent user-owned profile and resume history/reprocessing as supported by the existing design.
- Essential authentication, authorization and data isolation.

**Exit outcome:** A user can upload a resume and maintain a usable, confirmed career profile.

R1 is not considered accepted merely because the main upload path works. Its essential reliability, security, migration and validation gates must be evidenced as part of the Release 2.0 sign-off.

### Release 2.0 — Career Intelligence MVP (current priority)

**Purpose:** Deliver the complete basic journey from a confirmed career profile to an actionable target-role development plan.

#### A. Target role management
- Create, view, edit, archive and restore target roles.
- Support more than one active career objective.
- Capture role title and relevant seniority/level.

#### B. Job description management
- Paste job-description text.
- Upload supported PDF/DOCX job-description files.
- Extract skills, experience, qualifications and responsibilities.
- Associate a job description with a target role.
- List, archive and restore job-description sources.
- Let the user review, correct and confirm extracted requirements before analysis treats them as authoritative.

#### C. Skill-gap analysis
- Compare confirmed job requirements with evidence in the confirmed career profile.
- Classify each requirement as **Matched**, **Partial**, **Missing** or **Unknown**.
- Explain classifications with traceable profile evidence and identify insufficient evidence.
- Provide a transparent readiness indicator whose meaning and limitations are explained. Do not imply it is a probability of being hired.

#### D. Actionable development plan
- Convert material gaps into prioritized actions.
- Recommend relevant learning topics/resources and practical projects.
- Include interview-preparation topics where relevant.
- Track actions as Not started, In progress or Completed.
- Retain enough assessment/progress history to show improvement over time.

#### E. Basic career-intelligence workspace
- Show the career profile, target roles, latest analysis, priority gaps, recommended actions and progress.
- Complete the primary user workflow in the frontend.
- Keep the interface clear and functional; avoid building elaborate analytics before the core journey works.

#### R2 exit outcome
A user can:
1. Upload and confirm a resume-based career profile.
2. Create a target role.
3. add or upload a job description.
4. Review and confirm extracted requirements.
5. Generate and understand an evidence-based gap analysis.
6. Receive practical next steps and track progress.

The end-to-end journey must work with persisted data, not only mocked UI or isolated API calls.

### Release 3.0 — AI Engineering Deep Dive

**Purpose:** Build and deeply understand the AI engineering capabilities that make FuturePath intelligent.

Primary learning and implementation themes:
- LLM fundamentals, tokens, context windows and structured outputs.
- Embeddings: what they represent, how they are generated, model choices, dimensions and limitations.
- Vector similarity and distance metrics; semantic search and retrieval evaluation.
- Vector database concepts, indexing, filtering, metadata and lifecycle management.
- RAG architecture: ingestion, parsing, chunking, metadata, embedding, retrieval, reranking, context construction and grounded generation.
- RAG evaluation: retrieval quality, answer faithfulness, relevance, latency, cost and failure analysis.
- AI/ML integration, prompt/version management, guardrails and observability.
- Agentic AI foundations: tools, workflows, state, planning, permissions and human approval.

R3 is both a product/engineering release and a structured learning phase. Explain the actual implementation, alternatives, trade-offs, mathematics where useful, failure modes and production implications. Do not add a vector database or agent framework merely for fashion; select components based on a concrete use case and measured need.

### Release 4.0 — Resume and ATS Optimization

**Purpose:** Help candidates tailor application material to a specific opportunity.

Planned capabilities:
- Resume quality and ATS compatibility analysis.
- Job-specific resume alignment and keyword coverage.
- Suggestions to improve clarity, relevance and evidence.
- Multiple tailored resume versions for different target roles.
- Cover-letter assistance.
- Preserve factual integrity: never invent experience, skills, credentials or achievements.

### Release 5.0 — Job Market Intelligence

**Purpose:** Find relevant real-world opportunities for a candidate.

Planned capabilities:
- Job discovery from supported job sources and official/authorized APIs or partner integrations.
- Evaluate available integrations for LinkedIn, Naukri and other relevant job platforms.
- Search and filter vacancies by role, skills, seniority, location, work mode and other useful criteria.
- Match vacancies against the candidate profile and preferences.
- Explain why a job is relevant and identify remaining gaps.
- Save jobs and track application status.

**Integration constraint:** Do not assume a platform provides an unrestricted public API. Use officially supported APIs, partner access or permitted integration methods. Respect platform terms, rate limits, privacy and user consent. Do not promise an integration until access is verified.

### Release 6.0 — Job Application Assistance and Automation

**Purpose:** Reduce repetitive application work while keeping the candidate in control.

Planned capabilities:
- Prepare application-specific resume and supporting material.
- Assist with application forms and repetitive workflow steps where permitted.
- Show the user the completed application for review.
- Require explicit user approval before submitting an application unless a future, explicitly configured policy safely permits otherwise.
- Track submissions, outcomes and follow-ups.
- Respect portal terms, authentication controls, privacy and anti-automation restrictions. Never bypass access controls or platform protections.

---

## 3. Release 2.0 minimum deployment baseline

Release 2.0 is a functional MVP, not a claim of enterprise-grade perfection. The following are release blockers because they affect whether real users can safely use the core product:

- Authentication and user-level authorization/data isolation.
- Safe resume and job-description upload handling, file limits and access controls.
- Reliable background processing, retries and recovery for essential jobs.
- Database integrity and migrations that work on a fresh and existing database.
- Useful API validation and understandable error handling.
- Essential automated tests for critical backend, frontend and integration paths.
- A successful end-to-end primary user journey using persisted data.
- Reproducible Docker-based deployment and documented environment configuration.
- Basic health checks and useful operational logs.
- BTS, Architecture Explorer and deployment documentation that match the actual implementation.

Do not turn every minor refactor, cosmetic issue or speculative hardening task into a release blocker. Record non-critical improvements in a backlog and return to them when justified.

## 4. Delivery rules — keep execution focused

1. **This roadmap is the scope guardrail.** Do not silently drop agreed capabilities or introduce unrelated features.
2. **Finish the usable journey first.** Prefer end-to-end functionality over polishing isolated components.
3. **Batch work.** Inspect the relevant implementation, identify the material gaps, implement a coherent batch, and validate it. Avoid repeated cycles for tiny issues unless they block the product or expose material risk.
4. **Prioritize by user impact.** Fix blockers, data-loss/security risks and broken core workflows. Defer low-impact polish.
5. **Do not overengineer.** Reuse the current stack and working modules. Add infrastructure only when the requirement justifies it.
6. **Preserve user data.** No destructive database resets, volume deletion or migrations that discard user data.
7. **Protect Git workflow.** Continue on `feature/development-phase-1-2`. Do not merge to `main`, close or retarget the existing PR, or change GitHub Actions trigger configuration without explicit approval.
8. **Keep documentation aligned.** For meaningful implementation changes, update the existing BTS Engineering Academy and Architecture Explorer documents, plus relevant API/database/deployment notes. Describe what is implemented, not an aspirational design.
9. **Report status honestly.** Use distinct states: Implemented, Tested, Validated and Accepted. A code change or passing lint is not proof of end-to-end acceptance.
10. **Keep one practical backlog.** Record non-blocking improvements and future-release work without allowing them to derail the current release.

## 5. Learning and interview plan after Release 2.0

After the R2 acceptance checkpoint, pause feature expansion and conduct a structured learning/interview phase in a separate conversation, as requested.

The sessions will use FuturePath AI's actual code and architecture:
- Walk through the end-to-end request and data flows.
- Explain backend, frontend, persistence, transactions and migrations.
- Explain Redis, Celery, retries, idempotency, outbox/recovery and distributed-system trade-offs.
- Explain Docker, deployment, configuration, observability and operational decisions.
- Review architecture decisions and alternatives.
- Conduct mock interviews: ask one question at a time, assess the answer, identify gaps, explain the correct reasoning and revisit weak areas.
- Build the foundation needed for deep R3 study.

The goal is that the developer can explain and defend the system—not merely operate code generated by an assistant.

## 6. Current execution status

This section is a checkpoint, not a claim that the release is complete. Update it when repository inspection and validation provide evidence.

- **R1:** Core resume/profile functionality and reliability hardening are implemented. The last known CI run passed lint/build, backend unit tests, clean PostgreSQL migrations and PostgreSQL reliability tests, but failed at the browser smoke selector; the full R1 API/worker E2E step was skipped. The selector is corrected, but a successful run on the latest branch is still required.
- **R2:** Target-role lifecycle, job-description paste/PDF/DOCX ingestion, user requirement review/confirmation, evidence-backed gap assessment, persisted learning/project actions, action progress and assessment history are now implemented in the active branch. The migration and automated tests have been updated; validation on this latest branch is pending.
- **R3–R6:** Roadmap only; do not start these workstreams before R2 acceptance, except for necessary design notes that do not distract from delivery.

### R2 implementation hardening — 28 December 2026

A multi-source correctness gap was identified during code inspection: the review UI could load an older job-description source, while the assessment endpoint always selected the newest active source for that role. The API and frontend now pass and validate the exact source ID under review. The workspace visibly identifies the selected source and clears the review state when that source is archived.

The end-to-end acceptance script now includes two active job-description sources, explicit selection of the older source, malformed/empty/archived/cross-role/cross-user source ID rejection, and separate R1/R2 result labels.

A second integrity issue was closed: old RequirementMatch rows previously retained a live UserSkill foreign key but not the exact skill evidence. R1 profile edits can delete that row. Migration `0016_r2_match_evidence_snapshots` now adds a JSONB snapshot of the matched skill and its user-provided evidence; the API returns it and the workspace displays it. The E2E script verifies the historical snapshot survives deletion of the live skill from the R1 profile.

These changes are implemented and committed; they are **not yet validated** until the updated migration, backend and browser acceptance checks run successfully.

### Definition of done for Release 2.0

Release 2.0 can be called accepted only when:
- The R1 and R2 end-to-end user journey works.
- Critical data-isolation, persistence, migration and background-processing checks pass.
- Essential automated tests and deployment checks have evidence.
- The existing product/architecture/BTS/deployment documentation reflects the delivered behavior.
- Remaining known issues are explicitly classified as blockers or deferred non-blockers.

At that point, record the release checkpoint and move to the separate learning/interview phase, followed by R3 AI Engineering.

---

**Working principle:** Ship a coherent, useful product. Do not confuse perfection with completion. Keep the important roadmap intact, finish the current release, and spend the saved time learning the AI engineering deeply.
