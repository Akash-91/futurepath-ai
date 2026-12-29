# R1 Resume Intelligence delivery status

Updated: 2026-12-29

## Implemented in this delivery

- PDF and DOCX uploads are accepted by the authenticated resume upload endpoint.
- DOCX text extraction reads paragraphs and tables.
- PDF extraction uses pypdf layout mode and falls back to page OCR for pages with little selectable text when PyMuPDF, Pillow, pytesseract and the Tesseract binary are available.
- Celery processing and the extraction pipeline route through the multi-format ingestion service.
- Structured extraction records now request per-record evidence snippets and confidence values. These are retained in the versioned ResumeExtraction JSON payload.
- Resume Library lifecycle metadata is additive: primary and archived flags, a partial unique index for one primary resume per user, and an index for active/archive listing.
- Each resume now owns an independent `CareerProfile`; experience, education, projects, certifications and skills are scoped to that resume.
- The Career Profile screen reads only the selected primary resume's profile. Editing and confirmation update only that profile; switching primary resumes does not merge or overwrite career facts.
- R2 target-role suggestions and new gap assessments use the active primary resume's profile and confirmed facts. Primary selection refreshes the user-level embedding invalidation record.
- Physical resume deletion cascades to its profile and source-resume facts. Existing R2 assessment snapshots remain independent of live profile rows.
- Migration `0017_resume_scoped_career_profiles` preserves the old profile on the primary/latest active resume, seeds other resume profiles from their own extraction, and reconstructs per-resume skill rows from immutable extraction data.
- Authenticated APIs support listing, file download, setting primary, archiving, and deleting a user's own resume. Upload rejects duplicate SHA-256 content for the same user.
- Resume Library frontend page is linked from the authenticated workspace navigation.
- DOCX ingestion tests cover paragraph/table extraction and unsupported format rejection.

## Explicitly not complete / acceptance work remaining

- Field-level evidence is stored in extraction payloads; the Career Profile UI does not yet expose a complete evidence-review and correction workflow.
- Cross-resume conflict discovery remains available for audit, but merging facts across resume profiles is blocked by the API to preserve profile isolation.
- Field-level evidence review still needs browser acceptance against multiple resumes; extracted evidence is retained and canonical links are detached during migration when they point to a different resume's fact.
- Extraction history is versioned by the existing ResumeExtraction record, but user-facing compare/reprocess/approve/import controls are not yet implemented.
- OCR quality and multi-column reconstruction need regression tests against scanned and complex-layout fixtures. Tesseract fallback is best-effort and must be validated in the Docker image.
- Resume Library preview is not implemented; download is available.
- Employment timeline reconstruction, role-specific responsibility attribution, and achievement classification must pass the latest supplied resume as a regression fixture before acceptance.
- Run Alembic upgrade, backend tests, frontend lint/typecheck/build, Docker Compose build and authenticated end-to-end tests before treating this implementation as accepted. The changes in migration 0017 and the structured profile editor have been pushed but have not yet been executed in the user's local environment or validated by CI.

## Operational notes

The migration 0004_resume_library_lifecycle is additive and does not reset or delete existing data. Build the API image after dependency changes so the Python packages and Tesseract binary are installed. Existing stored files remain accessible because storage keys are opaque and file content type is persisted in the resume record.