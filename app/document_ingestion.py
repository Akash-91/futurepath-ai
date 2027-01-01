"""Multi-format resume text ingestion with layout-aware PDF and OCR fallback."""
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
    for index, page in enumerate(reader.pages):
        try:
            page_text = page.extract_text(extraction_mode="layout") or ""
        except (TypeError, ValueError):
            page_text = page.extract_text() or ""
        if len(page_text.strip()) < 40:
            page_text = _ocr_pdf_page(content, index) or page_text
        pages.append(page_text)
    text = "\n\n".join(pages).strip()
    if not text:
        raise ValueError("PDF contains no extractable text. OCR dependencies may be unavailable.")
    return text[:120000]


def _ocr_pdf_page(content: bytes, page_index: int) -> str:
    """OCR one page using PyMuPDF + Tesseract; return empty text if unavailable."""
    try:
        import fitz
        import pytesseract
        from PIL import Image
        document = fitz.open(stream=content, filetype="pdf")
        page = document.load_page(page_index)
        pixmap = page.get_pixmap(matrix=fitz.Matrix(2, 2), alpha=False)
        text = pytesseract.image_to_string(Image.open(io.BytesIO(pixmap.tobytes("png"))))
        document.close()
        return text.strip()
    except (ImportError, RuntimeError, OSError, ValueError):
        return ""
