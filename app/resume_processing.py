import hashlib
import json
import math
import re
import unicodedata
from datetime import date, datetime, timezone
from typing import Any

import httpx
from pypdf import PdfReader
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from .config import settings
from .db.session import SessionLocal
from .models.career import CareerProfile, Education, Experience, Project, Certification, Skill, UserSkill, ResumeExtraction, CareerFactEvidence
from .models.core import ProcessingJob, Resume
from .storage import resume_storage
from .document_ingestion import extract_document_text


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def extract_pdf_text(content: bytes) -> str:
    """Extract PDF text using pypdf's layout mode before its plain-text fallback.

    Layout mode retains more of the page's spatial structure for multi-column
    resumes. It is not OCR and cannot reliably read image-only/scanned PDFs.
    """
    import io

    reader = PdfReader(io.BytesIO(content))
    pages: list[str] = []
    for page in reader.pages:
        try:
            page_text = page.extract_text(extraction_mode="layout") or ""
        except (TypeError, ValueError):
            page_text = page.extract_text() or ""
        if not page_text.strip():
            page_text = page.extract_text() or ""
        pages.append(page_text)
    text = "\n\n".join(pages).strip()
    if not text:
        raise ValueError("PDF contains no extractable text; this may be a scanned PDF requiring OCR")
    return text[:120000]


def _json_from_response(text: str) -> dict[str, Any]:
    text = text.strip()
    if text.startswith("```"):
        text = text.strip("`")
        if text.startswith("json"):
            text = text[4:]
    return json.loads(text)


def _clean_line(value: str) -> str:
    return re.sub(r"\s+", " ", value.replace("\x7f", "")).strip(" -•\t")


_RESUME_DATE_TOKEN = r"(?:[A-Za-z]{3,9}\s+\d{4}|\d{1,2}[./-]\d{4}|\d{4}[/-]\d{1,2}|\d{4})"
_RESUME_DATE_RANGE = re.compile(
    rf"(?P<start>{_RESUME_DATE_TOKEN})\s*(?:-|to|–|—)\s*(?P<end>Present|Current|{_RESUME_DATE_TOKEN})",
    re.I,
)


def _parse_resume_date(value: Any) -> date | None:
    if value is None:
        return None
    raw = str(value).strip()
    if not raw or raw.casefold() in {"present", "current", "ongoing", "now"}:
        return None
    try:
        return date.fromisoformat(raw[:10])
    except ValueError:
        pass
    from datetime import datetime
    for fmt in ("%b %Y", "%B %Y", "%m/%Y", "%m.%Y", "%m-%Y", "%Y/%m", "%Y-%m", "%Y"):
        try:
            return datetime.strptime(raw, fmt).date().replace(day=1)
        except ValueError:
            continue
    return None


def _parse_date_range(value: str) -> tuple[date | None, date | None, bool]:
    match = _RESUME_DATE_RANGE.search(value)
    if not match:
        return None, None, False
    end_text = match.group("end")
    is_current = end_text.casefold() in {"present", "current"}
    return _parse_resume_date(match.group("start")), _parse_resume_date(end_text), is_current


def deterministic_extract(text: str) -> dict[str, Any]:
    """Conservative local R1 parser for text-based resumes when no LLM is configured."""
    lines = [_clean_line(line) for line in text.splitlines() if _clean_line(line)]
    upper = [line.upper().strip(":") for line in lines]
    sections = {"TECHNICAL SKILLS", "PROFESSIONAL EXPERIENCE", "EDUCATION", "PROJECTS", "CERTIFICATIONS", "ACHIEVEMENTS"}

    summary = ""
    if "PROFESSIONAL SUMMARY" in upper:
        i = upper.index("PROFESSIONAL SUMMARY") + 1
        chunks = []
        while i < len(lines) and upper[i] not in sections:
            chunks.append(lines[i]); i += 1
        summary = " ".join(chunks).strip()

    headline = ""
    if "PROFESSIONAL SUMMARY" in upper:
        i = upper.index("PROFESSIONAL SUMMARY")
        if i > 0 and "|" in lines[i - 1]:
            headline = " | ".join(p.strip() for p in lines[i - 1].split("|")[:2])

    skills: list[dict[str, Any]] = []
    if "TECHNICAL SKILLS" in upper:
        i = upper.index("TECHNICAL SKILLS") + 1
        while i < len(lines) and upper[i] not in {"PROFESSIONAL EXPERIENCE", "EDUCATION", "PROJECTS", "CERTIFICATIONS", "ACHIEVEMENTS"}:
            if ":" in lines[i]:
                category, values = lines[i].split(":", 1)
                for value in re.split(r",|;", values):
                    name = _clean_line(value)
                    if name:
                        skills.append({"name": name, "category": category.strip()})
            i += 1

    experiences: list[dict[str, Any]] = []
    if "PROFESSIONAL EXPERIENCE" in upper:
        i = upper.index("PROFESSIONAL EXPERIENCE") + 1
        while i < len(lines) and upper[i] not in {"EDUCATION", "PROJECTS", "CERTIFICATIONS", "ACHIEVEMENTS"}:
            line = lines[i]
            m = _RESUME_DATE_RANGE.search(line)
            if m:
                prefix = line[:m.start()].strip(" -—–")
                title, company, location = prefix, "", None
                if "|" in prefix:
                    parts = [part.strip() for part in prefix.split("|") if part.strip()]
                    if len(parts) >= 3:
                        # Canonical format: title | company | location.
                        title, company, location = parts[0], parts[1], parts[2]
                    elif len(parts) == 2:
                        # Also support common format: title - company | location.
                        title_company, trailing_value = parts
                        title_company_parts = re.split(r"\s+[—–-]\s+", title_company, maxsplit=1)
                        if len(title_company_parts) == 2:
                            title, company = [part.strip() for part in title_company_parts]
                            location = trailing_value
                        else:
                            # Two fields without a title/company separator mean title | company.
                            title, company = title_company, trailing_value
                    elif parts:
                        title = parts[0]
                else:
                    title_company_parts = re.split(r"\s+[—–-]\s+", prefix, maxsplit=1)
                    if len(title_company_parts) == 2:
                        title, company = [part.strip() for part in title_company_parts]
                start_date, end_date, is_current = _parse_date_range(m.group(0))
                i += 1; description = []
                while i < len(lines) and upper[i] not in {"EDUCATION", "PROJECTS", "CERTIFICATIONS", "ACHIEVEMENTS"}:
                    if _RESUME_DATE_RANGE.search(lines[i]): break
                    description.append(lines[i]); i += 1
                if company and title:
                    experiences.append({"company_name": company, "job_title": title, "location": location, "start_date": start_date.isoformat() if start_date else None, "end_date": end_date.isoformat() if end_date else None, "is_current": is_current, "description": " ".join(description) or None})
                continue
            i += 1

    education: list[dict[str, Any]] = []
    if "EDUCATION" in upper:
        i = upper.index("EDUCATION") + 1
        while i < len(lines) and upper[i] not in {"PROJECTS", "CERTIFICATIONS", "ACHIEVEMENTS"}:
            m = re.search(r"(\d{4})\s*[–—-]\s*(\d{4}|Present|Current)", lines[i], re.I)
            if m:
                prefix = lines[i][:m.start()].strip(" -—–")
                qualification = None; institution = prefix
                if "|" in prefix:
                    qualification, institution = [p.strip() for p in prefix.split("|", 1)]
                elif "," in prefix:
                    qualification, institution = [p.strip() for p in prefix.split(",", 1)]
                education.append({"institution": institution, "qualification": qualification, "start_date": f"{m.group(1)}-01-01", "end_date": None if m.group(2).lower() in {"present", "current"} else f"{m.group(2)}-01-01"})
            i += 1

    projects: list[dict[str, Any]] = []
    if "PROJECTS" in upper:
        i = upper.index("PROJECTS") + 1
        while i < len(lines) and upper[i] not in {"CERTIFICATIONS", "ACHIEVEMENTS"}:
            line = lines[i]
            if line and not line.startswith(("-", "•")):
                projects.append({"name": re.split(r"\s+[|:-]\s+", line, maxsplit=1)[0].strip(), "description": lines[i + 1] if i + 1 < len(lines) else None})
            i += 1

    certifications: list[dict[str, Any]] = []
    if "CERTIFICATIONS" in upper:
        i = upper.index("CERTIFICATIONS") + 1
        while i < len(lines) and upper[i] not in {"ACHIEVEMENTS"}:
            if lines[i]: certifications.append({"name": lines[i]})
            i += 1

    return {"summary": summary, "headline": headline, "experiences": experiences, "education": education, "skills": skills, "projects": projects, "certifications": certifications}


def _object_schema(properties: dict[str, Any], required: list[str] | None = None) -> dict[str, Any]:
    return {
        "type": "object",
        "properties": properties,
        "required": required if required is not None else list(properties),
        "additionalProperties": False,
    }


def _fact_schema(properties: dict[str, Any]) -> dict[str, Any]:
    properties["evidence"] = {"type": ["string", "null"]}
    properties["confidence"] = {"type": ["number", "null"], "minimum": 0, "maximum": 1}
    return _object_schema(properties)


def _career_extraction_schema() -> dict[str, Any]:
    nullable_string = {"type": ["string", "null"]}
    date_value = {"type": ["string", "null"]}
    return _object_schema({
        "headline": {"type": "string"},
        "summary": {"type": "string"},
        "current_location": nullable_string,
        "years_experience": {"type": ["number", "null"]},
        "experiences": {"type": "array", "items": _fact_schema({
            "company_name": {"type": "string"},
            "job_title": {"type": "string"},
            "employment_type": nullable_string,
            "location": nullable_string,
            "start_date": date_value,
            "end_date": date_value,
            "is_current": {"type": "boolean"},
            "description": nullable_string,
            "achievements": {"type": ["array", "null"], "items": {"type": "string"}},
        })},
        "education": {"type": "array", "items": _fact_schema({
            "institution": {"type": "string"},
            "qualification": nullable_string,
            "field_of_study": nullable_string,
            "start_date": date_value,
            "end_date": date_value,
            "grade": nullable_string,
            "description": nullable_string,
        })},
        "skills": {"type": "array", "items": _fact_schema({
            "name": {"type": "string"},
            "category": nullable_string,
            "proficiency_level": {"type": ["integer", "null"]},
            "years_experience": {"type": ["number", "null"]},
            "last_used_date": date_value,
            "evidence_notes": nullable_string,
        })},
        "projects": {"type": "array", "items": _fact_schema({
            "name": {"type": "string"},
            "role": nullable_string,
            "description": nullable_string,
            "technologies": {"type": ["array", "null"], "items": {"type": "string"}},
            "project_url": nullable_string,
            "start_date": date_value,
            "end_date": date_value,
        })},
        "certifications": {"type": "array", "items": _fact_schema({
            "name": {"type": "string"},
            "issuing_organization": nullable_string,
            "credential_id": nullable_string,
            "credential_url": nullable_string,
            "issue_date": date_value,
            "expiry_date": date_value,
            "does_not_expire": {"type": "boolean"},
        })},
    })


def _normalize_evidence_text(value: str) -> str:
    """Normalize Unicode, whitespace and punctuation for literal source matching."""
    normalized = unicodedata.normalize("NFKC", value).casefold()
    return re.sub(r"[^\w]+", " ", normalized, flags=re.UNICODE).strip()


def validate_extraction(
    data: dict[str, Any],
    source_text: str | None = None,
) -> dict[str, Any]:
    """Validate model output before it can enter persistence/business logic.

    Confidence is an uncalibrated model estimate, not a probability. Evidence
    is retained with a literal source-match status, not treated as semantic proof.
    """
    if not isinstance(data, dict):
        raise ValueError("Resume extraction response must be a JSON object")

    list_fields = ("experiences", "education", "skills", "projects", "certifications")
    normalized_source = _normalize_evidence_text(source_text) if source_text else None

    for field in list_fields:
        value = data.get(field, [])
        if value is None:
            value = []
        if not isinstance(value, list):
            raise ValueError(f"Resume extraction field '{field}' must be an array")

        validated_items = []
        for index, item in enumerate(value):
            if not isinstance(item, dict):
                raise ValueError(
                    f"Resume extraction field '{field}' item {index} must be an object"
                )

            confidence = item.get("confidence")
            if confidence is not None:
                if isinstance(confidence, bool) or not isinstance(confidence, (int, float)):
                    raise ValueError(
                        f"Resume extraction field '{field}' item {index} has invalid confidence"
                    )
                try:
                    valid_confidence = math.isfinite(confidence) and 0 <= confidence <= 1
                except OverflowError:
                    valid_confidence = False
                if not valid_confidence:
                    raise ValueError(
                        f"Resume extraction field '{field}' item {index} confidence must be between 0 and 1"
                    )

            evidence = item.get("evidence")
            if evidence is not None and not isinstance(evidence, str):
                raise ValueError(
                    f"Resume extraction field '{field}' item {index} evidence must be a string or null"
                )
            if isinstance(evidence, str):
                evidence = evidence.strip()
                if len(evidence) > 2000:
                    raise ValueError(
                        f"Resume extraction field '{field}' item {index} evidence exceeds 2000 characters"
                    )
                item["evidence"] = evidence or None

            if not item.get("evidence"):
                item["evidence_status"] = "missing"
            elif normalized_source is None:
                item["evidence_status"] = "not_checked"
            else:
                normalized_evidence = _normalize_evidence_text(item["evidence"])
                item["evidence_status"] = (
                    "source_match"
                    if normalized_evidence and normalized_evidence in normalized_source
                    else "no_source_match"
                )
            validated_items.append(item)

        data[field] = validated_items

    for field in ("headline", "summary", "current_location"):
        value = data.get(field)
        data[field] = value.strip() if isinstance(value, str) else ""

    if not any(data.get(field) for field in list_fields) and not data.get("summary"):
        raise ValueError("Resume extraction produced no usable career information")
    return data


def llm_extract(text: str) -> dict[str, Any]:
    if not settings.openai_api_key:
        data = deterministic_extract(text)
        data["extraction_method"] = "deterministic_fallback"
        return validate_extraction(data, source_text=text)

    payload = {
        "model": settings.openai_model,
        "temperature": 0,
        "response_format": {
            "type": "json_schema",
            "json_schema": {
                "name": "career_profile",
                "strict": True,
                "schema": _career_extraction_schema(),
            },
        },
        "messages": [
            {
                "role": "system",
                "content": (
                    "You are a precise resume information extraction engine. "
                    "The input may contain unusual headings, multiple columns, inconsistent formatting, "
                    "and repeated sections. Infer section meaning semantically, not by requiring fixed headings. "
                    "Extract every distinct employment, education, skill, project and certification record. "
                    "Associate each employer, title, date range and description carefully. "
                    "Return dates as ISO 8601 YYYY-MM-DD. For month/year-only dates use the first day of that month; for year-only dates use January 1. "
                    "For Present or Current, set is_current=true and end_date=null. "
                    "Never invent facts, dates, proficiency levels, years of experience or achievements. "
                    "Use null when a field is not explicitly supported. Preserve achievement wording and metrics. "
                    "Do not treat job requirements or examples as candidate experience. "
                    "For every extracted record, include a short verbatim evidence snippet copied from the resume and a confidence score from 0 to 1. "
                    "Evidence must support the associated record; use null evidence and low confidence when the source is ambiguous. "
                    "Never reuse one employer's responsibilities under another role."
                ),
            },
            {"role": "user", "content": text},
        ],
    }
    with httpx.Client(timeout=90) as client:
        response = client.post(
            "https://api.openai.com/v1/chat/completions",
            headers={"Authorization": f"Bearer {settings.openai_api_key}"},
            json=payload,
        )
        response.raise_for_status()
        content = response.json()["choices"][0]["message"]["content"]
    data = _json_from_response(content)
    data["extraction_method"] = "openai_structured"
    return validate_extraction(data, source_text=text)


def _date(value: Any) -> date | None:
    if not value: return None
    return _parse_resume_date(value)


def normalize_skill(name: str) -> str:
    return " ".join(name.strip().lower().split())


def _first_value(item: dict[str, Any], *keys: str) -> Any:
    for key in keys:
        value = item.get(key)
        if value is not None and str(value).strip():
            return value
    return None


def _education_value(item: dict[str, Any], *keys: str) -> Any:
    """Read education aliases, including nested {name: ...} provider objects."""
    value = _first_value(item, *keys)
    if isinstance(value, dict):
        return _first_value(value, "name", "value", "text")
    return value



def _resolve_canonical_fact(db: Session, resume: Resume, fact_type: str, item: dict[str, Any]):
    """Resolve an extracted fact to its canonical user-owned record, if one exists."""
    if fact_type == "experience":
        query = select(Experience).where(
            Experience.user_id == resume.user_id,
            Experience.source_resume_id == resume.id,
            Experience.is_superseded.is_(False),
            Experience.company_name == str(item.get("company_name") or item.get("company") or "").strip()[:200],
            Experience.job_title == str(item.get("job_title") or item.get("title") or "").strip()[:200],
        )
        start_date = _date(item.get("start_date"))
        query = query.where(Experience.start_date.is_(None) if start_date is None else Experience.start_date == start_date)
        return "experience", db.scalar(query)
    if fact_type == "education":
        institution = _education_value(item, "institution", "institution_name", "school", "school_name", "university", "university_name", "college", "college_name")
        qualification = _education_value(item, "qualification", "degree", "degree_name")
        if not institution:
            candidate_name = _education_value(item, "name")
            if candidate_name and qualification:
                institution = candidate_name
        if not institution:
            return "education", None
        query = select(Education).where(
            Education.user_id == resume.user_id,
            Education.source_resume_id == resume.id,
            Education.is_superseded.is_(False),
            Education.institution == str(institution)[:240],
            Education.qualification.is_(None) if not qualification else Education.qualification == str(qualification)[:160],
        )
        start_date = _date(item.get("start_date") or item.get("start_year"))
        query = query.where(Education.start_date.is_(None) if start_date is None else Education.start_date == start_date)
        return "education", db.scalar(query)
    if fact_type == "skill":
        normalized = normalize_skill(str(item.get("name") or ""))
        if not normalized:
            return "user_skill", None
        record = db.scalar(
            select(UserSkill)
            .join(Skill, Skill.id == UserSkill.skill_id)
            .where(UserSkill.user_id == resume.user_id, UserSkill.source_resume_id == resume.id, Skill.normalized_name == normalized)
        )
        return "user_skill", record
    if fact_type == "project":
        name = str(item.get("name") or "").strip()
        record = db.scalar(select(Project).where(
            Project.user_id == resume.user_id,
            Project.source_resume_id == resume.id,
            Project.is_superseded.is_(False),
            Project.name == name[:200],
        )) if name else None
        return "project", record
    if fact_type == "certification":
        name = str(item.get("name") or "").strip()
        organization = item.get("issuing_organization")
        query = select(Certification).where(
            Certification.user_id == resume.user_id,
            Certification.source_resume_id == resume.id,
            Certification.is_superseded.is_(False),
            Certification.name == name[:200],
            Certification.issuing_organization.is_(None) if not organization else Certification.issuing_organization == organization,
        )
        return "certification", db.scalar(query) if name else None
    return None, None


def create_extraction_run(
    db: Session,
    resume: Resume,
    data: dict[str, Any],
) -> ResumeExtraction:
    """Create an immutable extraction run and persist its fact-level evidence."""
    # Serialize run-number allocation per resume. The API prevents ordinary
    # duplicate submissions, but this row lock also protects concurrent workers
    # and retry deliveries from allocating the same run number.
    locked_resume = db.scalar(
        select(Resume).where(Resume.id == resume.id).with_for_update()
    )
    if not locked_resume or locked_resume.user_id != resume.user_id:
        raise ValueError("Resume disappeared while creating extraction history")
    latest_run = db.scalar(
        select(func.max(ResumeExtraction.run_number)).where(
            ResumeExtraction.resume_id == resume.id
        )
    ) or 0
    extraction = ResumeExtraction(
        resume_id=resume.id,
        run_number=latest_run + 1,
        extractor_version="r1-v1",
        source_checksum=resume.checksum_sha256,
        status="pending",
    )
    db.add(extraction)
    db.flush()

    fact_fields = {
        "experiences": ("company_name", "job_title", "start_date"),
        "education": ("institution", "qualification", "start_date"),
        "skills": ("name",),
        "projects": ("name",),
        "certifications": ("name", "issuing_organization"),
    }
    fact_types = {
        "experiences": "experience",
        "education": "education",
        "skills": "skill",
        "projects": "project",
        "certifications": "certification",
    }
    for collection, identity_fields in fact_fields.items():
        for index, item in enumerate(data.get(collection) or []):
            if not isinstance(item, dict):
                continue
            identity = {
                field: str(item.get(field) or "").strip().casefold()
                for field in identity_fields
            }
            fact_key = json.dumps(identity, sort_keys=True, separators=(",", ":"))
            evidence_text = item.get("evidence")
            source_status = item.get("evidence_status")
            if source_status not in {"missing", "not_checked", "source_match", "no_source_match"}:
                source_status = "missing" if not evidence_text else "not_checked"
            confidence = item.get("confidence")
            entity_type, entity = _resolve_canonical_fact(
                db, resume, fact_types[collection], item
            )
            db.add(CareerFactEvidence(
                user_id=resume.user_id,
                resume_id=resume.id,
                extraction_id=extraction.id,
                fact_type=fact_types[collection],
                fact_index=index,
                fact_key=fact_key,
                fact_entity_type=entity_type,
                fact_entity_id=entity.id if entity else None,
                extracted_fact=item,
                evidence_text=evidence_text,
                confidence=confidence,
                source_match_status=source_status,
                review_status="pending",
            ))
    db.flush()
    return extraction


def _upsert_source_fact(
    db: Session,
    model_cls: Any,
    resume: Resume,
    identity: dict[str, Any],
    values: dict[str, Any],
) -> Any:
    query = select(model_cls).where(
        model_cls.user_id == resume.user_id,
        model_cls.source_resume_id == resume.id,
        model_cls.is_superseded.is_(False),
    )
    for field, value in identity.items():
        column = getattr(model_cls, field)
        query = query.where(column.is_(None) if value is None else column == value)
    record = db.scalar(query)
    if record is None and model_cls is Experience and identity.get("start_date") is not None:
        # Reconcile a date-less fact from the same resume after a parser improvement,
        # rather than creating a second experience for the same employer and title.
        record = db.scalar(select(Experience).where(
            Experience.user_id == resume.user_id,
            Experience.source_resume_id == resume.id,
            Experience.is_superseded.is_(False),
            Experience.company_name == identity.get("company_name"),
            Experience.job_title == identity.get("job_title"),
            Experience.start_date.is_(None),
        ))
        if record is not None:
            # Backfill only empty fields from the same source resume. Existing user
            # corrections and non-empty confirmed values remain authoritative.
            if record.start_date is None:
                record.start_date = identity["start_date"]
            if not record.is_user_managed and not record.is_user_confirmed:
                for field, value in values.items():
                    setattr(record, field, value)
            else:
                for field, value in values.items():
                    if getattr(record, field) is None and value is not None:
                        setattr(record, field, value)
    if record is None:
        record = model_cls(user_id=resume.user_id, source_resume_id=resume.id, **identity, **values)
        db.add(record)
        db.flush()
        return record
    # Extraction may refresh its own unreviewed facts, but never edits made or
    # confirmed by the user. Missing facts are not deleted on reprocessing.
    if not record.is_user_managed and not record.is_user_confirmed:
        for field, value in values.items():
            setattr(record, field, value)
    db.flush()
    return record


def persist_extraction(db: Session, resume: Resume, data: dict[str, Any]) -> None:
    user_id = resume.user_id
    profile = db.scalar(select(CareerProfile).where(CareerProfile.user_id == user_id, CareerProfile.resume_id == resume.id))
    if not profile:
        profile = CareerProfile(user_id=user_id, resume_id=resume.id)
        db.add(profile)
        db.flush()
    profile_is_protected = profile.is_user_managed or profile.is_user_confirmed
    if not profile_is_protected:
        if data.get("headline"):
            profile.headline = str(data["headline"])[:200]
        if data.get("summary"):
            profile.professional_summary = str(data["summary"])
        if data.get("current_location"):
            profile.current_location = str(data["current_location"])[:160]
        if data.get("years_experience") is not None:
            try:
                profile.years_experience = max(0, float(data["years_experience"]))
            except (TypeError, ValueError):
                pass

    for item in data.get("experiences", []):
        if not isinstance(item, dict):
            continue
        company = str(item.get("company_name") or item.get("company") or "").strip()
        title = str(item.get("job_title") or item.get("title") or "").strip()
        if not company or not title:
            continue
        start_date = _date(item.get("start_date"))
        values = {
            "employment_type": item.get("employment_type"),
            "location": item.get("location"),
            "end_date": _date(item.get("end_date")),
            "is_current": bool(item.get("is_current", False)),
            "description": item.get("description"),
            "achievements": item.get("achievements"),
        }
        _upsert_source_fact(
            db, Experience, resume,
            {"company_name": company[:200], "job_title": title[:200], "start_date": start_date},
            values,
        )

    education_items = data.get("education", [])
    education_added = 0
    for item in education_items:
        if isinstance(item, str):
            institution = item.strip()
            qualification = None
            field_of_study = None
            start_date = end_date = None
            grade = description = None
        elif isinstance(item, dict):
            institution = _education_value(item, "institution", "institution_name", "school", "school_name", "university", "university_name", "college", "college_name")
            qualification = _education_value(item, "qualification", "degree", "degree_name")
            field_of_study = _education_value(item, "field_of_study", "field", "major", "specialization")
            if not institution:
                candidate_name = _education_value(item, "name")
                if candidate_name and (qualification or field_of_study):
                    institution = candidate_name
            start_date = _date(item.get("start_date") or item.get("start_year"))
            end_date = _date(item.get("end_date") or item.get("end_year"))
            grade = item.get("grade")
            description = item.get("description")
        else:
            continue
        if not institution:
            continue
        _upsert_source_fact(
            db, Education, resume,
            {
                "institution": str(institution)[:240],
                "qualification": str(qualification)[:160] if qualification else None,
                "start_date": start_date,
            },
            {
                "field_of_study": str(field_of_study)[:160] if field_of_study else None,
                "end_date": end_date,
                "grade": grade,
                "description": description,
            },
        )
        education_added += 1
    if education_items and education_added == 0:
        keys = sorted({key for item in education_items if isinstance(item, dict) for key in item.keys()})
        raise ValueError(f"R1 education item could not be normalized; received keys: {keys}")

    for item in data.get("projects", []):
        if not isinstance(item, dict):
            continue
        name = str(item.get("name") or "").strip()
        if not name:
            continue
        _upsert_source_fact(
            db, Project, resume, {"name": name[:200]},
            {
                "role": item.get("role"),
                "description": item.get("description"),
                "technologies": item.get("technologies"),
                "project_url": item.get("project_url"),
                "start_date": _date(item.get("start_date")),
                "end_date": _date(item.get("end_date")),
            },
        )

    for item in data.get("certifications", []):
        if not isinstance(item, dict):
            continue
        name = str(item.get("name") or "").strip()
        if not name:
            continue
        _upsert_source_fact(
            db, Certification, resume,
            {
                "name": name[:200],
                "issuing_organization": item.get("issuing_organization"),
            },
            {
                "credential_id": item.get("credential_id"),
                "credential_url": item.get("credential_url"),
                "issue_date": _date(item.get("issue_date")),
                "expiry_date": _date(item.get("expiry_date")),
                "does_not_expire": bool(item.get("does_not_expire", False)),
            },
        )

    for item in data.get("skills", []):
        if not isinstance(item, dict):
            continue
        name = str(item.get("name") or "").strip()
        if not name:
            continue
        normalized = normalize_skill(name)
        skill = db.scalar(select(Skill).where(Skill.normalized_name == normalized))
        if not skill:
            skill = Skill(name=name[:120], normalized_name=normalized[:120], category=item.get("category"))
            db.add(skill)
            db.flush()
        existing = db.scalar(
            select(UserSkill).where(
                UserSkill.user_id == user_id,
                UserSkill.skill_id == skill.id,
                UserSkill.source_resume_id == resume.id,
            )
        )
        values = {
            "proficiency_level": item.get("proficiency_level"),
            "years_experience": item.get("years_experience"),
            "last_used_date": _date(item.get("last_used_date")),
            "evidence_notes": item.get("evidence_notes"),
        }
        if existing:
            if not existing.is_user_managed and not existing.is_user_confirmed:
                for field, value in values.items():
                    setattr(existing, field, value)
            if existing.source_resume_id is None:
                existing.source_resume_id = resume.id
        else:
            db.add(UserSkill(
                user_id=user_id,
                skill_id=skill.id,
                source_resume_id=resume.id,
                **values,
            ))
    db.flush()


def process_resume(db: Session, job: ProcessingJob) -> None:
    """Run the R1 extraction pipeline for one queued resume job.

    The Celery task owns the transaction boundary. This function deliberately
    does not commit, so any extraction/persistence failure rolls back together
    with the job attempt and is recorded by app.tasks.
    """
    if not job.resume_id:
        raise ValueError("Resume processing job has no resume_id")

    resume = db.get(Resume, job.resume_id)
    if not resume or resume.user_id != job.user_id:
        raise ValueError("Resume associated with processing job was not found")

    content = resume_storage.read(resume.storage_key)
    if resume.checksum_sha256 and sha256_bytes(content) != resume.checksum_sha256:
        raise ValueError("Stored resume checksum does not match the uploaded file")

    text = extract_document_text(content, resume.original_filename, resume.content_type)
    data = llm_extract(text)
    if not isinstance(data, dict):
        raise ValueError("Resume extractor returned an invalid result")

    persist_extraction(db, resume, data)
    extraction = create_extraction_run(db, resume, data)
    extraction.extracted_data = data
    extraction.status = "succeeded"
    extraction.completed_at = datetime.now(timezone.utc)
    extraction.error_code = None
    extraction.error_message = None
    db.flush()
