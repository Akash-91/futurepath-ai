import hashlib
import json
from datetime import date, datetime, timezone
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

from .config import settings
from .db import get_db
from .models.core import ProcessingJob, Resume, User
from .r1_profile import confirm_profile, profile_snapshot, save_user_corrections
from .models.career import (
    CareerFactEvidence, ResumeExtraction, Experience, Education, UserSkill,
    Project, Certification,
)
from .tasks import process_resume_job
from .outbox import enqueue_processing_job
from .resume_processing import persist_extraction, _resolve_canonical_fact
from .security import decode_access_token

router = APIRouter(prefix="/r1", tags=["r1-career-profile"])


def current_user(request: Request, db: Session = Depends(get_db)) -> User:
    token = request.cookies.get(settings.auth_cookie_name)
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated.")
    user_id = decode_access_token(token)
    if not user_id:
        raise HTTPException(status_code=401, detail="Session expired. Please sign in again.")
    try:
        user = db.get(User, UUID(user_id))
    except (ValueError, TypeError):
        user = None
    if not user or not user.is_active:
        raise HTTPException(status_code=401, detail="User account is unavailable.")
    return user


def _serialize_model(item):
    if not item:
        return None
    result = {}
    for column in item.__table__.columns:
        value = getattr(item, column.name)
        if isinstance(value, date):
            value = value.isoformat()
        result[column.name] = value
    return result


def _snapshot_json(snapshot: dict) -> str:
    def default(value):
        if isinstance(value, UUID):
            return str(value)
        if isinstance(value, date):
            return value.isoformat()
        return str(value)
    return json.dumps(snapshot, sort_keys=True, separators=(",", ":"), default=default)


def _refresh_embedding_state(db: Session, user_id: UUID, snapshot: dict) -> None:
    canonical = _snapshot_json({
        "profile": _serialize_model(snapshot["profile"]),
        "experiences": [_serialize_model(x) for x in snapshot["experiences"]],
        "education": [_serialize_model(x) for x in snapshot["education"]],
        "projects": [_serialize_model(x) for x in snapshot["projects"]],
        "certifications": [_serialize_model(x) for x in snapshot["certifications"]],
        "skills": snapshot["skills"],
    })
    content_hash = hashlib.sha256(canonical.encode("utf-8")).hexdigest()
    db.execute(text("""
        INSERT INTO career_profile_embeddings
            (id, user_id, content_hash, embedding_model, dimensions, status, embedding)
        VALUES
            (:id, :user_id, :content_hash, 'pending-r1-foundation', 0, 'pending', NULL)
        ON CONFLICT (user_id) DO UPDATE SET
            content_hash = EXCLUDED.content_hash,
            status = CASE WHEN career_profile_embeddings.content_hash = EXCLUDED.content_hash
                          THEN career_profile_embeddings.status ELSE 'pending' END,
            updated_at = now()
    """), {"id": str(uuid4()), "user_id": str(user_id), "content_hash": content_hash})



@router.get("/resumes/{resume_id}/extractions")
def list_resume_extractions(resume_id: UUID, request: Request, db: Session = Depends(get_db)):
    user = current_user(request, db)
    resume = db.scalar(select(Resume).where(Resume.id == resume_id, Resume.user_id == user.id))
    if not resume:
        raise HTTPException(status_code=404, detail="Resume not found.")
    runs = list(db.scalars(
        select(ResumeExtraction)
        .where(ResumeExtraction.resume_id == resume.id)
        .order_by(ResumeExtraction.run_number.desc())
    ).all())
    result = []
    for run in runs:
        fact_count = db.scalar(
            select(func.count(CareerFactEvidence.id)).where(
                CareerFactEvidence.extraction_id == run.id
            )
        ) or 0
        pending_count = db.scalar(
            select(func.count(CareerFactEvidence.id)).where(
                CareerFactEvidence.extraction_id == run.id,
                CareerFactEvidence.review_status == "pending",
            )
        ) or 0
        result.append({
            "id": str(run.id),
            "run_number": run.run_number,
            "extractor_version": run.extractor_version,
            "status": run.status,
            "source_checksum": run.source_checksum,
            "created_at": run.created_at,
            "completed_at": run.completed_at,
            "error_code": run.error_code,
            "error_message": run.error_message,
            "fact_count": fact_count,
            "pending_review_count": pending_count,
        })
    return {"resume_id": str(resume.id), "runs": result}


@router.get("/extractions/{extraction_id}")
def get_extraction_detail(extraction_id: UUID, request: Request, db: Session = Depends(get_db)):
    user = current_user(request, db)
    extraction = db.scalar(
        select(ResumeExtraction)
        .join(Resume, Resume.id == ResumeExtraction.resume_id)
        .where(ResumeExtraction.id == extraction_id, Resume.user_id == user.id)
    )
    if not extraction:
        raise HTTPException(status_code=404, detail="Extraction run not found.")
    evidence_rows = list(db.scalars(
        select(CareerFactEvidence)
        .where(
            CareerFactEvidence.extraction_id == extraction.id,
            CareerFactEvidence.user_id == user.id,
        )
        .order_by(CareerFactEvidence.fact_type, CareerFactEvidence.fact_index)
    ).all())
    return {
        "id": str(extraction.id),
        "resume_id": str(extraction.resume_id),
        "run_number": extraction.run_number,
        "extractor_version": extraction.extractor_version,
        "status": extraction.status,
        "source_checksum": extraction.source_checksum,
        "extracted_data": extraction.extracted_data,
        "created_at": extraction.created_at,
        "completed_at": extraction.completed_at,
        "evidence": [{
            "id": str(row.id),
            "fact_type": row.fact_type,
            "fact_index": row.fact_index,
            "fact_key": row.fact_key,
            "fact_entity_type": row.fact_entity_type,
            "extracted_fact": row.extracted_fact,
            "corrected_fact": row.corrected_fact,
            "review_note": row.review_note,
            "evidence_text": row.evidence_text,
            "confidence": float(row.confidence) if row.confidence is not None else None,
            "source_match_status": row.source_match_status,
            "review_status": row.review_status,
            "fact_entity_id": str(row.fact_entity_id) if row.fact_entity_id else None,
        } for row in evidence_rows],
    }


@router.get("/resumes/{resume_id}/extractions/compare")
def compare_resume_extractions(
    resume_id: UUID,
    request: Request,
    from_run: UUID,
    to_run: UUID,
    db: Session = Depends(get_db),
):
    user = current_user(request, db)
    resume = db.scalar(select(Resume).where(Resume.id == resume_id, Resume.user_id == user.id))
    if not resume:
        raise HTTPException(status_code=404, detail="Resume not found.")
    runs = list(db.scalars(
        select(ResumeExtraction).where(
            ResumeExtraction.resume_id == resume.id,
            ResumeExtraction.id.in_([from_run, to_run]),
        )
    ).all())
    by_id = {run.id: run for run in runs}
    if from_run not in by_id or to_run not in by_id:
        raise HTTPException(status_code=404, detail="Both extraction runs must belong to this resume.")
    if from_run == to_run:
        raise HTTPException(status_code=422, detail="Choose two different extraction runs.")

    def facts_for(run_id):
        rows = list(db.scalars(select(CareerFactEvidence).where(
            CareerFactEvidence.extraction_id == run_id,
            CareerFactEvidence.user_id == user.id,
        )).all())
        grouped = {}
        for row in rows:
            grouped.setdefault((row.fact_type, row.fact_key), []).append(row.extracted_fact)
        # Exclude array position; canonical sorting keeps duplicate identities stable.
        return {
            key: sorted(values, key=lambda value: json.dumps(value, sort_keys=True, separators=(",", ":"), default=str))
            for key, values in grouped.items()
        }

    before = facts_for(from_run)
    after = facts_for(to_run)
    added, removed, changed = [], [], []
    for key in sorted(set(before) | set(after)):
        old_values, new_values = before.get(key, []), after.get(key, [])
        common = min(len(old_values), len(new_values))
        for index in range(common):
            if old_values[index] != new_values[index]:
                changed.append({"fact_type": key[0], "fact_key": key[1], "before": old_values[index], "after": new_values[index]})
        for value in new_values[common:]:
            added.append({"fact_type": key[0], "fact_key": key[1], "fact": value})
        for value in old_values[common:]:
            removed.append({"fact_type": key[0], "fact_key": key[1], "fact": value})
    return {
        "resume_id": str(resume.id),
        "from_run": {"id": str(from_run), "run_number": by_id[from_run].run_number},
        "to_run": {"id": str(to_run), "run_number": by_id[to_run].run_number},
        "added": added, "removed": removed, "changed": changed,
    }


@router.get("/career-profile/conflicts")
def list_career_fact_conflicts(request: Request, db: Session = Depends(get_db)):
    """Find duplicate/conflicting structured facts imported from multiple resumes."""
    user = current_user(request, db)
    specs = {
        "experience": (Experience, ("company_name", "job_title", "start_date")),
        "education": (Education, ("institution", "qualification", "start_date")),
        "project": (Project, ("name",)),
        "certification": (Certification, ("name", "issuing_organization")),
    }
    conflicts = []
    for fact_type, (model, identity_fields) in specs.items():
        rows = list(db.scalars(select(model).where(
            model.user_id == user.id,
            model.is_superseded.is_(False),
            model.source_resume_id.is_not(None),
        )).all())
        groups = {}
        for row in rows:
            identity = tuple(
                (getattr(row, field).isoformat() if isinstance(getattr(row, field), date) else str(getattr(row, field) or "").casefold())
                for field in identity_fields
            )
            groups.setdefault(identity, []).append(row)
        for identity, candidates in groups.items():
            source_ids = {row.source_resume_id for row in candidates}
            if len(candidates) < 2 or len(source_ids) < 2:
                continue
            serialized = []
            for row in candidates:
                resume = db.get(Resume, row.source_resume_id)
                if resume and resume.user_id != user.id:
                    resume = None
                values = {
                    column.name: (getattr(row, column.name).isoformat() if isinstance(getattr(row, column.name), date) else getattr(row, column.name))
                    for column in model.__table__.columns
                    if column.name not in {"id", "user_id", "source_resume_id", "is_user_managed", "is_user_confirmed", "is_superseded", "created_at", "updated_at"}
                }
                serialized.append({
                    "id": str(row.id),
                    "source_resume_id": str(row.source_resume_id),
                    "source_filename": resume.original_filename if resume else None,
                    "values": values,
                })
            distinct_values = {json.dumps(item["values"], sort_keys=True, default=str) for item in serialized}
            if len(distinct_values) > 1:
                conflicts.append({
                    "fact_type": fact_type,
                    "identity": list(identity),
                    "candidates": serialized,
                })
    return {"conflicts": conflicts, "count": len(conflicts)}


@router.post("/career-profile/conflicts/resolve")
def resolve_career_fact_conflict(payload: dict, request: Request, db: Session = Depends(get_db)):
    """Keep a user-selected canonical fact, merge complementary values and supersede duplicates."""
    user = current_user(request, db)
    specs = {
        "experience": (Experience, ("employment_type", "location", "end_date", "is_current", "description", "achievements"), ("company_name", "job_title", "start_date")),
        "education": (Education, ("field_of_study", "end_date", "grade", "description"), ("institution", "qualification", "start_date")),
        "project": (Project, ("role", "description", "technologies", "project_url", "start_date", "end_date"), ("name",)),
        "certification": (Certification, ("credential_id", "credential_url", "issue_date", "expiry_date", "does_not_expire"), ("name", "issuing_organization")),
    }
    fact_type = payload.get("fact_type") if isinstance(payload, dict) else None
    spec = specs.get(fact_type)
    if not spec:
        raise HTTPException(status_code=422, detail="Unsupported career fact type.")
    try:
        canonical_id = UUID(str(payload.get("canonical_id")))
        duplicate_ids = [UUID(str(value)) for value in payload.get("duplicate_ids", [])]
    except (ValueError, TypeError):
        raise HTTPException(status_code=422, detail="canonical_id and duplicate_ids must be valid UUIDs.")
    if not duplicate_ids or canonical_id in duplicate_ids or len(set(duplicate_ids)) != len(duplicate_ids):
        raise HTTPException(status_code=422, detail="Choose one canonical fact and one or more distinct duplicates.")
    model, merge_fields, identity_fields = spec
    ids = [canonical_id, *duplicate_ids]
    rows = list(db.scalars(select(model).where(
        model.id.in_(ids),
        model.user_id == user.id,
        model.is_superseded.is_(False),
    )).all())
    by_id = {row.id: row for row in rows}
    if set(by_id) != set(ids):
        raise HTTPException(status_code=404, detail="One or more career facts were not found for this user.")
    canonical = by_id[canonical_id]
    source_resume_ids = {by_id[value].source_resume_id for value in ids}
    if None in source_resume_ids or len(source_resume_ids) != 1:
        raise HTTPException(
            status_code=409,
            detail="Career profiles are independent per resume. Facts from different resumes cannot be merged.",
        )
    def identity(row):
        return tuple(
            (value.isoformat() if isinstance(value, date) else value.strip().casefold() if isinstance(value, str) else value)
            for value in (getattr(row, field) for field in identity_fields)
        )
    if any(identity(by_id[duplicate_id]) != identity(canonical) for duplicate_id in duplicate_ids):
        raise HTTPException(status_code=422, detail="Only facts with the same identity can be reconciled.")
    for duplicate_id in duplicate_ids:
        duplicate = by_id[duplicate_id]
        for field in merge_fields:
            current_value = getattr(canonical, field)
            incoming_value = getattr(duplicate, field)
            if isinstance(current_value, list) and isinstance(incoming_value, list):
                setattr(canonical, field, list(dict.fromkeys([*current_value, *incoming_value])))
            elif current_value in (None, "", [] ) and incoming_value not in (None, "", []):
                setattr(canonical, field, incoming_value)
        duplicate.is_superseded = True
    canonical.is_user_managed = True
    db.commit()
    return {
        "fact_type": fact_type,
        "canonical_id": str(canonical.id),
        "superseded_ids": [str(value) for value in duplicate_ids],
        "status": "resolved",
    }


@router.post("/evidence/{evidence_id}/review")
def review_career_fact_evidence(evidence_id: UUID, payload: dict, request: Request, db: Session = Depends(get_db)):
    """Record a user decision while preserving the original extraction snapshot."""
    user = current_user(request, db)
    evidence = db.scalar(select(CareerFactEvidence).where(
        CareerFactEvidence.id == evidence_id,
        CareerFactEvidence.user_id == user.id,
    ))
    if not evidence:
        raise HTTPException(status_code=404, detail="Career fact evidence not found.")
    if evidence.review_status != "pending":
        raise HTTPException(status_code=409, detail="This evidence has already been reviewed.")
    action = payload.get("action") if isinstance(payload, dict) else None
    if action not in {"accepted", "rejected", "corrected"}:
        raise HTTPException(status_code=422, detail="Action must be accepted, rejected or corrected.")
    note = payload.get("note")
    if note is not None and (not isinstance(note, str) or len(note) > 2000):
        raise HTTPException(status_code=422, detail="Review note must be a string of at most 2000 characters.")

    # A confirmed profile is intentionally not overwritten during extraction.
    # Import an individual fact only after the user explicitly accepts or corrects it.
    if action in {"accepted", "corrected"} and not evidence.fact_entity_id:
        source_resume = db.scalar(select(Resume).where(
            Resume.id == evidence.resume_id,
            Resume.user_id == user.id,
        ))
        if not source_resume:
            raise HTTPException(status_code=404, detail="Source resume not found.")
        collection_by_type = {
            "experience": "experiences",
            "education": "education",
            "skill": "skills",
            "project": "projects",
            "certification": "certifications",
        }
        collection = collection_by_type.get(evidence.fact_type)
        if not collection:
            raise HTTPException(status_code=422, detail="Unsupported extracted fact type.")
        try:
            persist_extraction(db, source_resume, {collection: [evidence.extracted_fact]})
            entity_type, entity = _resolve_canonical_fact(
                db, source_resume, evidence.fact_type, evidence.extracted_fact
            )
        except (ValueError, TypeError) as exc:
            db.rollback()
            raise HTTPException(status_code=422, detail=f"Could not import extracted fact: {exc}") from exc
        if not entity:
            db.rollback()
            raise HTTPException(status_code=422, detail="The extracted fact could not be normalized into a career profile record.")
        evidence.fact_entity_type = entity_type
        evidence.fact_entity_id = entity.id

    if action == "accepted" and evidence.fact_entity_id and evidence.fact_entity_type:
        accepted_models = {
            "experience": Experience,
            "education": Education,
            "user_skill": UserSkill,
            "project": Project,
            "certification": Certification,
        }
        accepted_model = accepted_models.get(evidence.fact_entity_type)
        if accepted_model:
            accepted_entity = db.scalar(select(accepted_model).where(
                accepted_model.id == evidence.fact_entity_id,
                accepted_model.user_id == user.id,
            ))
            if accepted_entity and hasattr(accepted_entity, "is_user_managed"):
                accepted_entity.is_user_managed = True

    if action == "corrected":
        corrected = payload.get("corrected_fact")
        if not isinstance(corrected, dict):
            raise HTTPException(status_code=422, detail="corrected_fact must be an object.")
        if not evidence.fact_entity_id or not evidence.fact_entity_type:
            raise HTTPException(status_code=409, detail="This extracted fact is not linked to a canonical profile fact.")
        models = {
            "experience": (Experience, {"company_name", "job_title", "employment_type", "location", "start_date", "end_date", "is_current", "description", "achievements"}),
            "education": (Education, {"institution", "qualification", "field_of_study", "start_date", "end_date", "grade", "description"}),
            "user_skill": (UserSkill, {"proficiency_level", "years_experience", "last_used_date", "evidence_notes"}),
            "project": (Project, {"name", "role", "description", "technologies", "project_url", "start_date", "end_date"}),
            "certification": (Certification, {"name", "issuing_organization", "credential_id", "credential_url", "issue_date", "expiry_date", "does_not_expire"}),
        }
        model_info = models.get(evidence.fact_entity_type)
        if not model_info:
            raise HTTPException(status_code=422, detail="Unsupported canonical fact type.")
        model, allowed_fields = model_info
        entity = db.scalar(select(model).where(model.id == evidence.fact_entity_id, model.user_id == user.id))
        if not entity:
            raise HTTPException(status_code=404, detail="Linked career fact not found.")
        for field, value in corrected.items():
            if field not in allowed_fields:
                raise HTTPException(status_code=422, detail=f"Field '{field}' cannot be corrected here.")
            if field in {"start_date", "end_date", "last_used_date", "issue_date", "expiry_date"} and value is not None:
                try:
                    value = date.fromisoformat(str(value)[:10])
                except ValueError as exc:
                    raise HTTPException(status_code=422, detail=f"Field '{field}' must be an ISO date.") from exc
            setattr(entity, field, value)
        if hasattr(entity, "is_user_managed"):
            entity.is_user_managed = True
        evidence.corrected_fact = corrected
    evidence.review_status = action
    evidence.review_note = note
    evidence.reviewed_by = user.id
    evidence.reviewed_at = datetime.now(timezone.utc)
    db.commit()
    return {
        "evidence_id": str(evidence.id),
        "review_status": evidence.review_status,
        "reviewed_at": evidence.reviewed_at,
        "fact_entity_type": evidence.fact_entity_type,
        "fact_entity_id": str(evidence.fact_entity_id) if evidence.fact_entity_id else None,
    }


@router.post("/resumes/{resume_id}/reprocess", status_code=202)
def reprocess_resume(resume_id: UUID, request: Request, db: Session = Depends(get_db)):
    user = current_user(request, db)
    resume = db.scalar(select(Resume).where(
        Resume.id == resume_id,
        Resume.user_id == user.id,
        Resume.is_archived.is_(False),
    ))
    if not resume:
        raise HTTPException(status_code=404, detail="Active resume not found.")
    active_job = db.scalar(select(ProcessingJob).where(
        ProcessingJob.resume_id == resume.id,
        ProcessingJob.status.in_(["queued", "running"]),
    ).order_by(ProcessingJob.created_at.desc()))
    if active_job:
        raise HTTPException(status_code=409, detail="This resume already has a queued or running processing job.")
    job = ProcessingJob(
        user_id=user.id,
        resume_id=resume.id,
        job_type="resume_reprocess",
        status="queued",
    )
    db.add(job)
    enqueue_processing_job(db, job)
    db.commit()
    db.refresh(job)
    return {"job_id": str(job.id), "resume_id": str(resume.id), "status": job.status}


@router.get("/career-profile")
def get_r1_profile(request: Request, db: Session = Depends(get_db)):
    user = current_user(request, db)
    primary_resume = db.scalar(select(Resume).where(
        Resume.user_id == user.id,
        Resume.is_primary.is_(True),
        Resume.is_archived.is_(False),
    ))
    if not primary_resume:
        return {"confirmed": False, "primary_resume": None, "profile": None,
                "experiences": [], "education": [], "projects": [],
                "certifications": [], "skills": [], "evidence": {}}
    primary_extraction = db.scalar(
        select(ResumeExtraction)
        .where(
            ResumeExtraction.resume_id == primary_resume.id,
            ResumeExtraction.status == "succeeded",
        )
        .order_by(ResumeExtraction.run_number.desc())
        .limit(1)
    )
    # Idempotently reconcile source facts from this resume's own latest extraction.
    # This repairs profiles created before resume-scoped facts were backfilled while
    # preserving any user-managed or user-confirmed corrections.
    if primary_extraction and isinstance(primary_extraction.extracted_data, dict):
        persist_extraction(db, primary_resume, primary_extraction.extracted_data)
        db.commit()
    snapshot = profile_snapshot(db, user.id, primary_resume.id)
    resume_ids = {x.source_resume_id for group in (snapshot["experiences"], snapshot["education"], snapshot["projects"], snapshot["certifications"]) for x in group if x.source_resume_id}
    resume_ids.update(x["source_resume_id"] for x in snapshot["skills"] if x["source_resume_id"])
    evidence = {}
    if resume_ids:
        for resume in db.scalars(select(Resume).where(Resume.id.in_(resume_ids), Resume.user_id == user.id)).all():
            evidence[str(resume.id)] = {"id": str(resume.id), "filename": resume.original_filename, "created_at": resume.created_at}
    return {
        "confirmed": bool(snapshot["profile"] and snapshot["profile"].is_user_confirmed),
        "primary_resume": ({
            "id": str(primary_resume.id),
            "original_filename": primary_resume.original_filename,
            "created_at": primary_resume.created_at,
            "extraction": ({
                "id": str(primary_extraction.id),
                "run_number": primary_extraction.run_number,
                "completed_at": primary_extraction.completed_at,
                "data": primary_extraction.extracted_data or {},
            } if primary_extraction else None),
        } if primary_resume else None),
        "profile": _serialize_model(snapshot["profile"]),
        "experiences": [_serialize_model(x) for x in snapshot["experiences"]],
        "education": [_serialize_model(x) for x in snapshot["education"]],
        "projects": [_serialize_model(x) for x in snapshot["projects"]],
        "certifications": [_serialize_model(x) for x in snapshot["certifications"]],
        "skills": [{**x, "id": str(x["id"]), "skill_id": str(x["skill_id"]), "source_resume_id": str(x["source_resume_id"]) if x["source_resume_id"] else None} for x in snapshot["skills"]],
        "evidence": evidence,
    }


@router.put("/career-profile")
def update_r1_profile(payload: dict, request: Request, db: Session = Depends(get_db)):
    user = current_user(request, db)
    if not isinstance(payload, dict):
        raise HTTPException(status_code=422, detail="R1 profile payload must be an object.")
    try:
        primary_resume = db.scalar(select(Resume).where(Resume.user_id == user.id, Resume.is_primary.is_(True), Resume.is_archived.is_(False)))
        if not primary_resume:
            raise HTTPException(status_code=409, detail="Select a primary resume before editing its career profile.")
        profile = save_user_corrections(db, user.id, primary_resume.id, payload)
        db.commit()
        snapshot = profile_snapshot(db, user.id, primary_resume.id)
        _refresh_embedding_state(db, user.id, snapshot)
        db.commit()
        db.refresh(profile)
        return {"saved": True, "confirmed": bool(profile.is_user_confirmed), "profile_id": str(profile.id)}
    except HTTPException:
        db.rollback()
        raise
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=422, detail=f"Could not save R1 profile: {exc}") from exc


@router.post("/career-profile/confirm")
def confirm_r1_profile(request: Request, db: Session = Depends(get_db)):
    user = current_user(request, db)
    primary_resume = db.scalar(select(Resume).where(Resume.user_id == user.id, Resume.is_primary.is_(True), Resume.is_archived.is_(False)))
    if not primary_resume:
        raise HTTPException(status_code=409, detail="Select a primary resume before confirming its career profile.")
    snapshot = profile_snapshot(db, user.id, primary_resume.id)
    profile_data = snapshot["profile"]
    has_profile_content = bool(
        profile_data
        and (
            profile_data.headline
            or profile_data.professional_summary
            or profile_data.current_location
            or snapshot["experiences"]
            or snapshot["education"]
            or snapshot["projects"]
            or snapshot["certifications"]
            or snapshot["skills"]
        )
    )
    if not has_profile_content:
        raise HTTPException(
            status_code=422,
            detail="Add or extract at least one career profile detail before confirming your profile.",
        )
    profile = confirm_profile(db, user.id, primary_resume.id)
    snapshot = profile_snapshot(db, user.id, primary_resume.id)
    _refresh_embedding_state(db, user.id, snapshot)
    db.commit()
    return {"confirmed": True, "confirmed_at": profile.confirmed_at}
