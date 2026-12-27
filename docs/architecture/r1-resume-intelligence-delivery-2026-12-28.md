# R1 Resume Intelligence delivery status

Updated: 2026-12-28

## Implemented in this delivery

- PDF and DOCX uploads are accepted by the authenticated resume upload endpoint.
- DOCX text extraction reads paragraphs and tables.
- PDF extraction uses pypdf layout mode and falls back to page OCR for pages with little selectable text when PyMuPDF, Pillow, pytesseract and the Tesseract binary are available.
- Celery processing and the extraction pipeline route through the multi-format ingestion service.
- Structured extraction records now request per-record evidence snippets and confidence values. These are retained in the versioned ResumeExtraction JSON payload.
- Resume Library lifecycle metadata is additive: primary and archived flags, a partial unique index for one primary resume per user, and an index for active/archive listing.
- Authenticated APIs support listing, file download, setting primary, archiving, and deleting a user's own resume. Upload rejects duplicate SHA-256 content for the same user.
- Resume Library frontend page is linked from the authenticated workspace navigation.
- DOCX ingestion tests cover paragraph/table extraction and unsupported format rejection.

## Explicitly not complete / acceptance work remaining

- Field-level evidence is stored in extraction payloads; the Career Profile UI does not yet expose a complete evidence-review and correction workflow.
- Multi-resume facts still use legacy single source_resume_id columns. A normalized many-to-many fact/source evidence model and conflict resolution are not yet implemented.
- Extraction history is versioned by the existing ResumeExtraction record, but user-facing compare/reprocess/approve/import controls are not yet implemented.
- OCR quality and multi-column reconstruction need regression tests against scanned and complex-layout fixtures. Tesseract fallback is best-effort and must be validated in the Docker image.
- Resume Library preview is not implemented; download is available.
- Employment timeline reconstruction, role-specific responsibility attribution, and achievement classification must pass the latest supplied resume as a regression fixture before acceptance.
- Run Alembic upgrade, backend tests, frontend lint/typecheck/build, Docker compose build and authenticated end-to-end tests before merging.

## Operational notes

The migration 0004_resume_library_lifecycle is additive and does not reset or delete existing data. Build the API image after dependency changes so the Python packages and Tesseract binary are installed. Existing stored files remain accessible because storage keys are opaque and file content type is persisted in the resume record.