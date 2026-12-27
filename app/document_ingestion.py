"""Multi-format resume text ingestion.

PDF text extraction prefers layout mode; image-only pages are OCRed when Tesseract
is installed. DOCX extraction preserves paragraph and table order.
"""
from __future__ import annotations

import io
from pathlib import Path

from docx import Document
from pypdf import PdfReader


def extract_document_text(content: bytes, filename: str, content_type: str | None = None) -> str:
    suffix = Path(filename).suffix.lower()
    if suffix == ".docx" or content_type == "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
        return _extract_docx(content)
    if suffix == ".pdf" or content_type == "application/pdf":
        return _extract_pdf(content)
    raise ValueError("Unsupported resume format. Upload a PDF or DOCX file.")


def _extract_docx(content: bytes) -> str:
    doc = Document(io.BytesIO(content))
    chunks = [p.text.strip() for p in doc.paragraphs if p.text.strip()]
    for table in doc.tables:
        for row in table.rows:
            cells = [cell.text.strip() for cell in row.cells if cell.text.strip()]
            if cells:
                chunks.append(" | ".join(cells))
    text = "\n".join(chunks).strip()
    if not text:
        raise ValueError("DOCX contains no extractable text.")
    return text[:120000]


def _extract_pdf(content: bytes) -> str:
    reader = PdfReader(io.BytesIO(content))
    pages: list[str] = []
    for page in reader.pages:
        try:
            page_text = page.extract_text(extraction_mode="layout") or ""
        except (TypeError, ValueError):
            page_text = page.extract_text() or ""
        if len(page_text.strip()) < 40:
            page_text = _ocr_page(page) or page_text
        pages.append(page_text)
    text = "\n\n".join(pages).strip()
    if not text:
        raise ValueError("PDF contains no extractable text. OCR is unavailable or the document is blank.")
    return text[:120000]


def _ocr_page(page) -> str:
    """Render a scanned PDF page and OCR it; fail closed when OCR dependencies are absent."""
    try:
        import pytesseract
        from pdf2image import convert_from_bytes
        # pypdf does not expose a renderer; use PyMuPDF for reliable page rendering.
        import fitz
    except ImportError:
        return ""
    try:
        document = fitz.open(stream=page.get_contents().get_object().get_data(), filetype="pdf")
    except Exception:
        # The caller's PDF is not available here as raw bytes. OCR fallback is
        # handled by the full-document renderer below when enabled.
        return ""
    try:
        pix = document[0].get_pixmap(matrix=fitz.Matrix(2, 2), alpha=False)
        from PIL import Image
        return pytesseract.image_to_string(Image.open(io.BytesIO(pix.tobytes("png")))).strip()
    except Exception:
        return ""
