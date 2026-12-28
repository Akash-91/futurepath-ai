# LLM Engineering in FuturePath AI: Code Map

This guide maps six LLM application engineering concepts to the code that
implements them in FuturePath AI's R1 resume-to-career-profile flow. It also
calls out where an idea is only partially implemented, so the code is not
mistaken for a capability it does not provide yet.

## At a glance

| Area | Main implementation | What it does today |
|---|---|---|
| Prompt engineering | `app/resume_processing.py` — `llm_extract()` | Instructs the model to extract career facts conservatively from resume text. |
| Structured output / constrained generation | `app/resume_processing.py` — `_career_extraction_schema()`, `llm_extract()` | Requests strict JSON Schema output when the OpenAI-compatible provider is configured. |
| Output validation / guardrails | `app/resume_processing.py` — `validate_extraction()` | Normalizes missing fields and rejects malformed top-level collections and empty extractions. |
| Grounding and provenance | `app/resume_processing.py` — `_fact_schema()`, `persist_extraction()`; `app/r1_routes.py`; `frontend/app/r1/page.tsx` | Requests evidence snippets, retains the raw extraction, links persisted facts to their source resume, and displays source-resume badges. |
| Human-in-the-loop (HITL) | `app/r1_profile.py`, `app/r1_routes.py`; `frontend/app/r1/edit/page.tsx`, `frontend/app/r1/page.tsx` | Lets users edit and explicitly confirm the profile; confirmed profile data is protected from later resume overwrites. |
| LLM evaluation | `backend/tests/test_resume_extraction_schema.py`, `backend/tests/r1_e2e_smoke.py` | Tests schema/validation contracts and end-to-end behavior; there is not currently a manually labeled extraction benchmark or quality-scoring evaluation suite. |

## End-to-end flow

1. `app/main.py` — `upload_resume()` accepts PDF/DOCX, stores the file, creates
   a processing job, and queues it.
2. `app/tasks.py` — `process_resume_job()` runs the asynchronous job and
   protects an already-confirmed profile from silent replacement.
3. `app/document_ingestion.py` — `extract_document_text()` extracts text from
   DOCX/PDF and tries OCR for PDF pages with little extractable text.
4. `app/resume_processing.py` — `llm_extract()` uses either the configured
   structured-output model or `deterministic_extract()` as a local fallback.
   Both paths pass through `validate_extraction()`.
5. `app/resume_processing.py` — `persist_extraction()` saves normalized career
   records. `process_resume()` also stores the full extraction JSON in a
   `ResumeExtraction` record.
6. `app/r1_routes.py` and `frontend/app/r1/page.tsx` expose the profile, source
   resume links, and confirmation action. `frontend/app/r1/edit/page.tsx`
   provides the correction UI.

## 1. Prompt engineering

**Where:** `app/resume_processing.py`, inside `llm_extract()` in the
`messages` payload.

The system prompt describes the model's task and the desired behavior. It asks
the model to interpret unusual headings and layouts, find distinct records,
avoid inventing facts, use `null` for unsupported values, preserve achievement
wording, avoid confusing job requirements with candidate experience, and
include supporting evidence and confidence for each record.

The resume text is passed as the user message. The extraction prompt applies
only when `settings.openai_api_key` is configured. Otherwise `llm_extract()`
uses the deterministic parser, which is not an LLM and does not follow that
prompt.

## 2. Structured output / constrained generation

**Where:**

- `app/resume_processing.py` — `_object_schema()`, `_fact_schema()`, and
  `_career_extraction_schema()`
- `app/resume_processing.py` — `llm_extract()` sets `response_format` to
  `json_schema` with `strict: True`

The schema describes the expected profile fields and arrays of experiences,
education, skills, projects, and certifications. Object schemas disallow
additional properties and require every declared property. `_fact_schema()`
adds `evidence` and `confidence` to each record type.

This constrains the provider response shape; it does not establish that the
returned facts are true. The deterministic fallback does not use this
provider-side JSON Schema constraint.

## 3. Output validation / guardrails

**Where:** `app/resume_processing.py` — `validate_extraction()`, called by both
branches of `llm_extract()`.

Current checks:

- Missing or `null` record arrays are normalized to empty arrays.
- Non-array values for those fields are rejected.
- Non-dictionary array entries are discarded.
- Headline, summary, and location are normalized to strings.
- An extraction with no usable records and no summary is rejected.

These are output-shape and minimum-usability checks. The application does not
currently validate that each `evidence` quote occurs in the resume text,
enforce confidence ranges, apply a general unsafe-content filter, or prove
that individual extracted values are factually correct. The prompt requests
these behaviors, but a prompt is not itself a runtime validator.

## 4. Grounding and provenance

**Where:**

- `app/resume_processing.py` — `_fact_schema()` and the system prompt request a
  verbatim evidence snippet and confidence value per extracted record.
- `app/resume_processing.py` — `process_resume()` saves the complete
  provider/fallback result to `ResumeExtraction.extracted_data`.
- `app/models/career.py` — `ResumeExtraction` defines the JSON extraction
  storage; career record models have `source_resume_id` fields.
- `app/resume_processing.py` — `persist_extraction()` sets `source_resume_id`
  on normalized experiences, education, projects, certifications, and skills.
- `app/r1_routes.py` — `get_r1_profile()` returns the resume filename and
  creation time for linked source resume IDs.
- `frontend/app/r1/page.tsx` — `EvidenceBadge` displays the linked source
  resume filename.

**Important limitation:** when the configured LLM path is used, its raw
extraction JSON (stored in `ResumeExtraction.extracted_data`) includes the
requested `evidence` and `confidence` fields. The deterministic fallback
does not produce those values. The normalized records do not have dedicated
evidence-quote or confidence columns, and the profile page shows which resume
a fact came from, not the quote or confidence score. `UserSkill.evidence_notes`
is a separate field and does not automatically mean the raw evidence quote
has been verified.

## 5. Human-in-the-loop AI

**Where:**

- `frontend/app/r1/edit/page.tsx` — loads `/r1/career-profile` and lets the
  user edit the profile JSON before saving it.
- `app/r1_routes.py` — `update_r1_profile()` handles `PUT
  /r1/career-profile`; `confirm_r1_profile()` handles
  `POST /r1/career-profile/confirm`.
- `app/r1_profile.py` — `save_user_corrections()` persists edits and clears
  prior confirmation; `confirm_profile()` marks the profile and its records
  as user-confirmed.
- `frontend/app/r1/page.tsx` — shows the profile and provides the explicit
  confirmation action.
- `app/tasks.py` and `app/resume_processing.py` — later resume processing
  preserves a populated confirmed profile rather than silently replacing
  user-approved data.

The editor currently uses a JSON text area rather than field-by-field controls.
Saving a correction does not equal confirmation: the user must explicitly
confirm after reviewing.

## 6. LLM evaluation

**Where tests exist:**

- `backend/tests/test_resume_extraction_schema.py` checks strict schema shape,
  required evidence/confidence fields, normalization, and rejection of
  malformed or empty extractions.
- `backend/tests/r1_e2e_smoke.py` exercises the broader upload, extraction,
  correction, confirmation, and confirmed-profile-protection flow.
- `backend/tests/test_document_ingestion.py` checks document text ingestion.

These tests provide useful **contract and integration coverage**, but they
are not a labeled-data evaluation of model quality. In particular, the code
does not currently show a manually annotated resume set with expected field
values, automated precision/recall or exact-match scoring, or a regression
report comparing model versions against that set. The confidence number
requested from the model is not an evaluation metric for extraction
correctness.

## Nearby but distinct: R2 requirement extraction

`app/r2_routes.py` contains `_requirements()` and a fixed skill-alias
dictionary for parsing job requirement text. This is deterministic parsing,
not the R1 resume LLM extraction flow. Its focused tests are in
`backend/tests/test_r2_requirement_extraction.py`.

## Files to open first

For the shortest code walkthrough, read these in order:

1. `app/main.py` — resume upload and job enqueueing.
2. `app/tasks.py` — asynchronous job orchestration and confirmed-profile
   protection.
3. `app/document_ingestion.py` — PDF/DOCX text extraction and OCR fallback.
4. `app/resume_processing.py` — prompt, JSON schema, validation, extraction,
   persistence, and pipeline entry point.
5. `app/r1_profile.py` and `app/r1_routes.py` — profile corrections,
   confirmation, and provenance response.
6. `frontend/app/r1/page.tsx` and `frontend/app/r1/edit/page.tsx` — review,
   evidence badge, confirmation, and correction UI.
7. `backend/tests/test_resume_extraction_schema.py` and
   `backend/tests/r1_e2e_smoke.py` — current contract and end-to-end coverage.
