# R1 — Universal Resume Intelligence and Career Profile

## Scope

R1 owns the path from resume ingestion to a reliable, user-reviewed canonical Career Profile. A processing job reporting success is not sufficient; structured facts must be validated, persisted, traceable to their source, and reviewable by the user.

## Implemented in the current R1 foundation pass

- PDF extraction now tries pypdf layout mode before falling back to plain text.
- OpenAI extraction uses a nested strict JSON Schema for headline, summary, location, experience, education, skills, projects and certifications.
- The extraction prompt explicitly supports unconventional headings and multi-column text and prohibits unsupported facts.
- Provider output is normalized and empty/malformed extraction results are rejected.
- The deterministic parser no longer substitutes the first 1,000 characters of the entire resume as a fake professional summary.
- Headline, summary, location and years of experience can populate missing profile fields even if an earlier empty profile was marked confirmed.
- A previously confirmed profile with actual content is not silently overwritten by a new resume extraction; its extraction remains staged in ResumeExtraction.
- Existing skill evidence is not reassigned to a new resume when a skill is already present.
- The API rejects attempts to confirm a completely empty Career Profile.
- Added tests for strict schema structure and extraction result validation.

## Known limitations — R1 is not complete

1. DOCX ingestion is not implemented.
2. OCR for scanned/image-only PDFs is not implemented.
3. PDF layout extraction is still text extraction; it is not a guaranteed multi-column reconstruction engine.
4. A field-level extraction review/import workflow is not yet implemented for new resumes when a populated profile is already confirmed.
5. Multiple source references per skill/fact are not yet modeled; current schema has a single source_resume_id.
6. Resume Library capabilities (history, primary selection, archive/delete, preview/download and duplicate handling) remain incomplete.
7. Extraction confidence, provenance at field level, correction history and safe reprocessing/version history remain incomplete.
8. End-to-end tests against representative resume layouts and actual OpenAI API responses have not yet been run.
9. API billing/quota must be verified with a real, non-secret test request.

## Validation status

The code changes are committed to `feature/development-phase-1-2`. Automated tests have been added but have not yet been run in the user's Docker environment. Do not mark R1 complete until backend tests, provider integration, user resume regression tests, data isolation tests and Career Profile UI checks pass.

## Next implementation milestones

- R1-A: run tests and verify provider request/response; add robust date, value and extraction-quality validation.
- R1-B: add DOCX ingestion and OCR provider abstraction for scanned PDFs.
- R1-C: implement extraction review with evidence, confidence, corrections and explicit import.
- R1-D: implement safe multi-resume merge and multi-source evidence model.
- R1-E: complete Resume Library operations and processing history.
- R1-F: run acceptance suite across standard, two-column, unusual-heading, scanned and DOCX resumes.
