from app.document_ingestion import extract_document_text
from docx import Document
import io


def test_docx_ingestion_extracts_paragraphs_and_tables():
    document = Document()
    document.add_paragraph("PROFESSIONAL EXPERIENCE")
    document.add_paragraph("Senior Engineer | Example Corp | Jan 2020 – Present")
    table = document.add_table(rows=1, cols=2)
    table.cell(0, 0).text = "Java"
    table.cell(0, 1).text = "Kafka"
    buffer = io.BytesIO()
    document.save(buffer)

    text = extract_document_text(
        buffer.getvalue(),
        "resume.docx",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    )

    assert "PROFESSIONAL EXPERIENCE" in text
    assert "Senior Engineer" in text
    assert "Java | Kafka" in text


def test_unsupported_document_type_is_rejected():
    try:
        extract_document_text(b"not a resume", "resume.txt", "text/plain")
    except ValueError as exc:
        assert "PDF or DOCX" in str(exc)
    else:
        raise AssertionError("Expected unsupported file type to be rejected")
