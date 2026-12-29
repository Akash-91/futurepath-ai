import hashlib
import json
import logging
import re
from datetime import datetime, timezone
from pathlib import Path
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request, UploadFile, File, Form
from sqlalchemy import select
from sqlalchemy.orm import Session

from .db import get_db
from .models.career import CareerProfile, Skill, UserSkill, Experience, Education, Project, Certification
from .models.r2 import CareerAction, GapAssessment, RequirementMatch, RoleRequirement, RoleSource, TargetRole
from .models.core import Resume, User
from .document_ingestion import extract_document_text
from .r1_routes import current_user

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/r2", tags=["r2-target-role-intelligence"])
MAX_SOURCE_CHARS = 20000
MAX_SOURCE_FILE_BYTES = 10 * 1024 * 1024
SCORING_VERSION = "r2-deterministic-v1"

# Small, explicit starter taxonomy. It is deliberately transparent and versioned;
# unknown phrases remain visible instead of being guessed by an LLM.
ALIASES = {
    "python": ("python", "python 3"),
    "sql": ("sql", "structured query language"),
    "javascript": ("javascript", "js"),
    "typescript": ("typescript", "ts"),
    "react": ("react", "react.js", "reactjs"),
    "node.js": ("node.js", "nodejs", "node"),
    "java": ("java",),
    "c++": ("c++", "cpp"),
    "c#": ("c#", "c sharp"),
    "fastapi": ("fastapi",),
    "django": ("django",),
    "flask": ("flask",),
    "postgresql": ("postgresql", "postgres"),
    "mysql": ("mysql",),
    "redis": ("redis",),
    "docker": ("docker",),
    "kubernetes": ("kubernetes", "k8s"),
    "aws": ("aws", "amazon web services"),
    "azure": ("azure", "microsoft azure"),
    "gcp": ("gcp", "google cloud platform"),
    "git": ("git",),
    "linux": ("linux",),
    "excel": ("excel", "microsoft excel"),
    "tableau": ("tableau",),
    "power bi": ("power bi", "powerbi"),
    "machine learning": ("machine learning", "ml"),
    "data analysis": ("data analysis", "data analytics"),
    "project management": ("project management",),
    "communication": ("communication", "verbal communication"),
    "leadership": ("leadership", "team leadership"),
    "selenium": ("selenium",),
    "playwright": ("playwright",),
    "pytest": ("pytest",),
}
RELATED = {
    frozenset(("tableau", "power bi")),
    frozenset(("postgresql", "mysql")),
    frozenset(("aws", "azure")),
    frozenset(("react", "javascript")),
    frozenset(("typescript", "javascript")),
    frozenset(("selenium", "playwright")),
}


def _canonical_skills(text: str) -> list[str]:
    normalized = " ".join(text.lower().split())
    found = []
    for canonical, aliases in ALIASES.items():
        if any(re.search(r"(?<![a-z0-9+#])" + re.escape(alias) + r"(?![a-z0-9+#])", normalized) for alias in aliases):
            found.append(canonical)
    return found


def _canonical(text: str) -> str | None:
    found = _canonical_skills(text)
    return found[0] if found else None


def _requirements(source_text: str):
    raw_lines = [line.strip() for line in source_text.splitlines() if line.strip()]
    bullet_lines = []
    for raw_line in raw_lines:
        match = re.match(r"^(?:[-*•]|\d+[.)])\s+(.+)$", raw_line)
        if match:
            bullet_lines.append(match.group(1).strip())
    lines = bullet_lines or [
        value.strip()
        for value in re.split(r"(?<=[.!?])\s+|\n+", source_text)
        if value.strip()
    ]
    result = []
    seen = set()
    for position, line in enumerate(lines[:100]):
        line = re.sub(r"\s+", " ", line).strip(" -•\t")
        if len(line) < 3:
            continue
        normalized_skills = _canonical_skills(line) or [None]
        preferred = bool(re.search(r"\b(preferred|desirable|nice.to.have|bonus|optional)\b", line, re.I))
        for normalized in normalized_skills:
            key = (line.casefold(), normalized)
            if key in seen:
                continue
            seen.add(key)
            result.append((line[:2000], normalized, "preferred" if preferred else "required", position))
    return result


def _owned_role(db: Session, user: User, role_id: UUID) -> TargetRole:
    role = db.scalar(select(TargetRole).where(TargetRole.id == role_id, TargetRole.user_id == user.id, TargetRole.deleted_at.is_(None)))
    if not role:
        raise HTTPException(status_code=404, detail="Target role not found.")
    return role


def _assessment_payload(db: Session, assessment: GapAssessment):
    rows = db.execute(
        select(RequirementMatch, RoleRequirement)
        .join(RoleRequirement, RoleRequirement.id == RequirementMatch.requirement_id)
        .where(RequirementMatch.assessment_id == assessment.id, RequirementMatch.user_id == assessment.user_id)
        .order_by(RoleRequirement.source_position, RoleRequirement.id)
    ).all()
    return {
        "id": str(assessment.id),
        "target_role_id": str(assessment.target_role_id),
        "source_id": str(assessment.source_id),
        "source_content_hash": assessment.source_content_hash,
        "overall_score": float(assessment.overall_score) if assessment.overall_score is not None else None,
        "known_requirement_count": assessment.known_requirement_count,
        "unknown_requirement_count": assessment.unknown_requirement_count,
        "scoring_version": assessment.scoring_version,
        "profile_snapshot_hash": assessment.profile_snapshot_hash,
        "requirements_snapshot_hash": assessment.requirements_snapshot_hash,
        "created_at": assessment.created_at,
        "matches": [
            {
                "requirement_id": str(req.id),
                "requirement": match.requirement_text,
                "skill": match.normalized_skill,
                "importance": match.importance,
                "classification": match.classification,
                "score": float(match.score),
                "rationale": match.rationale,
                "matched_user_skill_id": str(match.matched_user_skill_id) if match.matched_user_skill_id else None,
                "evidence_snapshot": match.matched_evidence_snapshot,
            }
            for match, req in rows
        ],
    }


@router.post("/target-roles", status_code=201)
def create_target_role(payload: dict, request: Request, db: Session = Depends(get_db)):
    user = current_user(request, db)
    title = str(payload.get("title") or "").strip()
    if not title or len(title) > 200:
        raise HTTPException(status_code=422, detail="title is required and must be at most 200 characters.")
    role = TargetRole(
        user_id=user.id,
        title=title,
        seniority=(str(payload["seniority"]).strip()[:80] if payload.get("seniority") else None),
        location=(str(payload["location"]).strip()[:160] if payload.get("location") else None),
        work_mode=(str(payload["work_mode"]).strip()[:40] if payload.get("work_mode") else None),
        is_active=bool(payload.get("is_active", True)),
    )
    db.add(role)
    db.commit()
    db.refresh(role)
    return {"id": str(role.id), "title": role.title, "seniority": role.seniority, "location": role.location, "work_mode": role.work_mode, "is_active": role.is_active}


@router.get("/target-roles")
def list_target_roles(request: Request, include_deleted: bool = False, db: Session = Depends(get_db)):
    user = current_user(request, db)
    query = select(TargetRole).where(TargetRole.user_id == user.id)
    if not include_deleted:
        query = query.where(TargetRole.deleted_at.is_(None))
    roles = db.scalars(query.order_by(TargetRole.created_at.desc())).all()
    return [{"id": str(x.id), "title": x.title, "seniority": x.seniority, "location": x.location, "work_mode": x.work_mode, "is_active": x.is_active, "deleted_at": x.deleted_at} for x in roles]


@router.get("/target-roles/{role_id}")
def get_target_role(role_id: UUID, request: Request, db: Session = Depends(get_db)):
    user = current_user(request, db)
    role = _owned_role(db, user, role_id)
    return {"id": str(role.id), "title": role.title, "seniority": role.seniority, "location": role.location, "work_mode": role.work_mode, "is_active": role.is_active}


@router.patch("/target-roles/{role_id}")
def update_target_role(role_id: UUID, payload: dict, request: Request, db: Session = Depends(get_db)):
    user = current_user(request, db)
    role = _owned_role(db, user, role_id)
    for key, limit in (("title", 200), ("seniority", 80), ("location", 160), ("work_mode", 40)):
        if key in payload:
            value = str(payload[key]).strip() if payload[key] is not None else None
            if key == "title" and not value:
                raise HTTPException(status_code=422, detail="title cannot be blank.")
            if value and len(value) > limit:
                raise HTTPException(status_code=422, detail=f"{key} exceeds {limit} characters.")
            setattr(role, key, value)
    if "is_active" in payload:
        role.is_active = bool(payload["is_active"])
    db.commit()
    db.refresh(role)
    return {"id": str(role.id), "title": role.title, "seniority": role.seniority, "location": role.location, "work_mode": role.work_mode, "is_active": role.is_active}


@router.post("/target-roles/{role_id}/sources", status_code=201)
def create_role_source(role_id: UUID, payload: dict, request: Request, db: Session = Depends(get_db)):
    user = current_user(request, db)
    _owned_role(db, user, role_id)
    source_text = str(payload.get("source_text") or "").strip()
    if not source_text or len(source_text) > MAX_SOURCE_CHARS:
        raise HTTPException(status_code=422, detail=f"source_text is required and must be at most {MAX_SOURCE_CHARS} characters.")
    source = RoleSource(
        user_id=user.id,
        target_role_id=role_id,
        source_label=(str(payload["source_label"])[:200] if payload.get("source_label") else None),
        source_url=(str(payload["source_url"])[:1000] if payload.get("source_url") else None),
        source_text=source_text,
        content_hash=hashlib.sha256(source_text.encode("utf-8")).hexdigest(),
    )
    db.add(source)
    db.flush()
    requirements = _requirements(source_text)
    for text_value, skill, importance, position in requirements:
        db.add(RoleRequirement(user_id=user.id, source_id=source.id, requirement_text=text_value, normalized_skill=skill, importance=importance, source_position=position))
    db.commit()
    return {
        "source_id": str(source.id),
        "content_hash": source.content_hash,
        "requirement_count": len(requirements),
        "unknown_count": sum(1 for _, skill, _, _ in requirements if skill is None),
        "requirements": [{"id": str(row.id), "text": row.requirement_text, "skill": row.normalized_skill, "importance": row.importance} for row in db.scalars(select(RoleRequirement).where(RoleRequirement.source_id == source.id, RoleRequirement.user_id == user.id).order_by(RoleRequirement.source_position)).all()],
        "requirements_confirmed_at": source.requirements_confirmed_at,
    }


@router.get("/target-roles/{role_id}/sources/{source_id}/requirements")
def list_source_requirements(role_id: UUID, source_id: UUID, request: Request, db: Session = Depends(get_db)):
    user = current_user(request, db)
    _owned_role(db, user, role_id)
    source = db.scalar(select(RoleSource).where(RoleSource.id == source_id, RoleSource.target_role_id == role_id, RoleSource.user_id == user.id))
    if not source:
        raise HTTPException(status_code=404, detail="Job description source not found.")
    rows = db.scalars(select(RoleRequirement).where(RoleRequirement.source_id == source.id, RoleRequirement.user_id == user.id).order_by(RoleRequirement.source_position)).all()
    return {
        "source_id": str(source.id),
        "requirements_confirmed_at": source.requirements_confirmed_at,
        "requirements": [{"id": str(row.id), "text": row.requirement_text, "skill": row.normalized_skill, "importance": row.importance} for row in rows],
    }


@router.post("/target-roles/{role_id}/sources/{source_id}/confirm-requirements")
def confirm_source_requirements(role_id: UUID, source_id: UUID, payload: dict, request: Request, db: Session = Depends(get_db)):
    user = current_user(request, db)
    _owned_role(db, user, role_id)
    source = db.scalar(select(RoleSource).where(RoleSource.id == source_id, RoleSource.target_role_id == role_id, RoleSource.user_id == user.id, RoleSource.is_active.is_(True)))
    if not source:
        raise HTTPException(status_code=404, detail="Active job description source not found.")
    submitted = payload.get("requirements")
    if not isinstance(submitted, list) or not submitted:
        raise HTTPException(status_code=422, detail="At least one reviewed requirement is required.")
    existing = db.scalars(select(RoleRequirement).where(RoleRequirement.source_id == source.id, RoleRequirement.user_id == user.id)).all()
    by_id = {str(row.id): row for row in existing}
    submitted_ids = [str(item.get("id") or "") for item in submitted if isinstance(item, dict)]
    if len(submitted_ids) != len(submitted) or len(set(submitted_ids)) != len(existing) or set(submitted_ids) != set(by_id):
        raise HTTPException(status_code=422, detail="Submit every extracted requirement exactly once.")
    for item in submitted:
        row = by_id[str(item["id"])]
        text_value = str(item.get("text") or "").strip()
        skill_value = str(item.get("skill") or "").strip() or None
        importance = str(item.get("importance") or "required").strip().lower()
        if not text_value or len(text_value) > 2000:
            raise HTTPException(status_code=422, detail="Requirement text must contain 1–2,000 characters.")
        if skill_value and len(skill_value) > 120:
            raise HTTPException(status_code=422, detail="Skill name must be at most 120 characters.")
        if importance not in {"required", "preferred"}:
            raise HTTPException(status_code=422, detail="Importance must be required or preferred.")
        row.requirement_text = text_value
        row.normalized_skill = skill_value
        row.importance = importance
    source.requirements_confirmed_at = datetime.now(timezone.utc)
    db.commit()
    return {"confirmed": True, "requirements_confirmed_at": source.requirements_confirmed_at, "requirement_count": len(existing)}


@router.post("/target-roles/{role_id}/assessments", status_code=201)
def create_gap_assessment(role_id: UUID, request: Request, payload: dict | None = None, db: Session = Depends(get_db)):
    user = current_user(request, db)
    _owned_role(db, user, role_id)
    primary_resume = db.scalar(select(Resume).where(
        Resume.user_id == user.id, Resume.is_primary.is_(True), Resume.is_archived.is_(False)
    ))
    if not primary_resume:
        raise HTTPException(status_code=409, detail="Select a primary resume and confirm its career profile before creating a gap assessment.")
    profile = db.scalar(select(CareerProfile).where(
        CareerProfile.user_id == user.id, CareerProfile.resume_id == primary_resume.id
    ))
    if not profile or not profile.is_user_confirmed:
        raise HTTPException(status_code=409, detail="Confirm the career profile for your primary resume before creating a gap assessment.")

    # A user may keep several job-description versions for one target role.
    # Assess the exact source currently under review instead of silently choosing
    # whichever source happens to have the newest timestamp.
    source_id_supplied = isinstance(payload, dict) and "source_id" in payload
    requested_source_id = payload.get("source_id") if source_id_supplied else None
    source_query = select(RoleSource).where(
        RoleSource.target_role_id == role_id,
        RoleSource.user_id == user.id,
        RoleSource.is_active.is_(True),
    )
    if source_id_supplied:
        if not requested_source_id:
            raise HTTPException(status_code=422, detail="source_id is required when the field is supplied.")
        try:
            requested_source_uuid = UUID(str(requested_source_id))
        except (TypeError, ValueError):
            raise HTTPException(status_code=422, detail="source_id must be a valid UUID.")
        source_query = source_query.where(RoleSource.id == requested_source_uuid)
    else:
        # Backward compatibility for existing API clients; the UI always sends
        # source_id so the user's selected document is unambiguous.
        source_query = source_query.order_by(RoleSource.created_at.desc())
    source = db.scalar(source_query)
    if not source:
        if source_id_supplied:
            raise HTTPException(status_code=404, detail="Active job description source not found for this target role.")
        raise HTTPException(status_code=409, detail="Add a job description before creating an assessment.")
    if not source.requirements_confirmed_at:
        raise HTTPException(status_code=409, detail="Review and confirm the job requirements before creating an assessment.")
    requirements = db.scalars(select(RoleRequirement).where(RoleRequirement.source_id == source.id, RoleRequirement.user_id == user.id).order_by(RoleRequirement.source_position)).all()
    user_skills = db.execute(
        select(UserSkill, Skill)
        .join(Skill, Skill.id == UserSkill.skill_id)
        .where(UserSkill.user_id == user.id, UserSkill.source_resume_id == primary_resume.id, UserSkill.is_user_confirmed.is_(True))
    ).all()
    canonical_skills = []
    for user_skill, skill in user_skills:
        canonical_skills.append((user_skill, skill, _canonical(skill.name) or " ".join(skill.name.lower().split())))
    confirmed_sections = {}
    for model_cls in (Experience, Education, Project, Certification):
        rows = db.scalars(
            select(model_cls).where(
                model_cls.user_id == user.id,
                model_cls.source_resume_id == primary_resume.id,
                model_cls.is_user_confirmed.is_(True),
                model_cls.is_superseded.is_(False),
            )
        ).all()
        confirmed_sections[model_cls.__tablename__] = [
            {column.name: str(getattr(row, column.name)) if getattr(row, column.name) is not None else None
             for column in model_cls.__table__.columns}
            for row in rows
        ]
    profile_snapshot = {
        "profile": {
            column.name: str(getattr(profile, column.name)) if getattr(profile, column.name) is not None else None
            for column in profile.__table__.columns
        },
        "skills": [
            {
                "name": skill.name,
                "proficiency_level": user_skill.proficiency_level,
                "years_experience": str(user_skill.years_experience) if user_skill.years_experience is not None else None,
                "evidence_notes": user_skill.evidence_notes,
            }
            for user_skill, skill, _ in canonical_skills
        ],
        **confirmed_sections,
    }
    profile_material = json.dumps(profile_snapshot, sort_keys=True, separators=(",", ":"))
    profile_hash = hashlib.sha256(profile_material.encode("utf-8")).hexdigest()
    requirements_snapshot = [
        {"id": str(row.id), "text": row.requirement_text, "skill": row.normalized_skill,
         "importance": row.importance, "source_position": row.source_position}
        for row in requirements
    ]
    requirements_material = json.dumps(requirements_snapshot, sort_keys=True, separators=(",", ":"))
    requirements_hash = hashlib.sha256(requirements_material.encode("utf-8")).hexdigest()

    assessment = GapAssessment(
        user_id=user.id,
        target_role_id=role_id,
        source_id=source.id,
        source_content_hash=source.content_hash,
        profile_snapshot_hash=profile_hash,
        requirements_snapshot_hash=requirements_hash,
        scoring_version=SCORING_VERSION,
        overall_score=None,
        known_requirement_count=0,
        unknown_requirement_count=0,
    )
    db.add(assessment)
    db.flush()
    weighted_score = 0.0
    total_weight = 0.0
    known_count = unknown_count = 0
    score_by_class = {"matched": 1.0, "partial": 0.6, "missing": 0.0, "unknown": 0.0}
    for requirement in requirements:
        required_skill = requirement.normalized_skill
        matched = None
        matched_skill_record = None
        classification = "unknown"
        rationale = "The requirement could not be mapped to the starter skill taxonomy; it remains visible for review."
        if required_skill:
            known_count += 1
            best = None
            for user_skill, user_skill_record, user_skill_name in canonical_skills:
                if user_skill_name == required_skill:
                    best = (user_skill, user_skill_record, "matched")
                    break
                related = any(required_skill in pair and user_skill_name in pair for pair in RELATED)
                if related and best is None:
                    best = (user_skill, user_skill_record, "partial")
                elif best is None:
                    left, right = set(required_skill.split()), set(user_skill_name.split())
                    overlap = len(left & right) / max(len(left), 1)
                    if overlap >= 0.5:
                        best = (user_skill, user_skill_record, "partial")
            if best:
                matched, matched_skill_record, classification = best
                rationale = {
                    "matched": f"Confirmed profile skill '{matched_skill_record.name}' directly matches '{required_skill}'.",
                    "partial": f"Confirmed profile skill '{matched_skill_record.name}' is related to or partially overlaps '{required_skill}'.",
                }[classification]
            else:
                classification = "missing"
                rationale = f"No confirmed R1 profile skill currently demonstrates '{required_skill}'."
        else:
            unknown_count += 1
        weight = 2.0 if requirement.importance == "required" else 1.0
        if classification != "unknown":
            weighted_score += score_by_class[classification] * weight
            total_weight += weight
        matched_evidence_snapshot = None
        if matched and matched_skill_record:
            matched_evidence_snapshot = {
                "user_skill_id": str(matched.id),
                "skill_name": matched_skill_record.name,
                "skill_category": matched_skill_record.category,
                "proficiency_level": matched.proficiency_level,
                "years_experience": float(matched.years_experience) if matched.years_experience is not None else None,
                "last_used_date": matched.last_used_date.isoformat() if matched.last_used_date else None,
                "evidence_notes": matched.evidence_notes,
                "source_resume_id": str(matched.source_resume_id) if matched.source_resume_id else None,
            }
        match_record = RequirementMatch(
            user_id=user.id,
            assessment_id=assessment.id,
            requirement_id=requirement.id,
            requirement_text=requirement.requirement_text,
            normalized_skill=requirement.normalized_skill,
            importance=requirement.importance,
            classification=classification,
            score=score_by_class[classification],
            matched_user_skill_id=matched.id if matched else None,
            matched_evidence_snapshot=matched_evidence_snapshot,
            rationale=rationale,
        )
        db.add(match_record)
        db.flush()
        if required_skill and classification in {"missing", "partial"}:
            priority = "high" if requirement.importance == "required" else "medium"
            if classification == "missing":
                db.add(CareerAction(
                    user_id=user.id, assessment_id=assessment.id, requirement_match_id=match_record.id,
                    action_type="learning", skill=required_skill,
                    title=f"Learn {required_skill}",
                    description=f"Study the core concepts of {required_skill}, complete a focused hands-on course, and record the concepts you can explain independently.",
                    priority=priority,
                ))
                db.add(CareerAction(
                    user_id=user.id, assessment_id=assessment.id, requirement_match_id=match_record.id,
                    action_type="project", skill=required_skill,
                    title=f"Build a project using {required_skill}",
                    description=f"Create a practical project that demonstrates {required_skill}, document the design decisions, and add measurable outcomes to your career profile.",
                    priority=priority,
                ))
            else:
                db.add(CareerAction(
                    user_id=user.id, assessment_id=assessment.id, requirement_match_id=match_record.id,
                    action_type="practice", skill=required_skill,
                    title=f"Strengthen your {required_skill} experience",
                    description=f"Build on your related experience with an intermediate practical exercise in {required_skill}; document where it differs from your current evidence.",
                    priority=priority,
                ))
    assessment.known_requirement_count = known_count
    assessment.unknown_requirement_count = unknown_count
    assessment.overall_score = round((weighted_score / total_weight) * 100, 2) if total_weight else None
    db.commit()
    db.refresh(assessment)
    return _assessment_payload(db, assessment)


@router.get("/assessments/{assessment_id}/actions")
def list_career_actions(assessment_id: UUID, request: Request, db: Session = Depends(get_db)):
    user = current_user(request, db)
    assessment = db.scalar(select(GapAssessment).where(GapAssessment.id == assessment_id, GapAssessment.user_id == user.id))
    if not assessment:
        raise HTTPException(status_code=404, detail="Assessment not found.")
    actions = db.scalars(select(CareerAction).where(CareerAction.assessment_id == assessment.id, CareerAction.user_id == user.id).order_by(CareerAction.priority, CareerAction.created_at)).all()
    return [{"id": str(x.id), "assessment_id": str(x.assessment_id), "requirement_match_id": str(x.requirement_match_id) if x.requirement_match_id else None, "action_type": x.action_type, "skill": x.skill, "title": x.title, "description": x.description, "priority": x.priority, "status": x.status, "created_at": x.created_at, "updated_at": x.updated_at} for x in actions]


@router.patch("/actions/{action_id}")
def update_career_action(action_id: UUID, payload: dict, request: Request, db: Session = Depends(get_db)):
    user = current_user(request, db)
    action = db.scalar(select(CareerAction).where(CareerAction.id == action_id, CareerAction.user_id == user.id))
    if not action:
        raise HTTPException(status_code=404, detail="Career action not found.")
    status = str(payload.get("status") or "").strip().lower()
    if status not in {"not_started", "in_progress", "completed"}:
        raise HTTPException(status_code=422, detail="Status must be not_started, in_progress, or completed.")
    action.status = status
    db.commit()
    db.refresh(action)
    return {"id": str(action.id), "status": action.status, "updated_at": action.updated_at}


@router.get("/target-roles/{role_id}/assessments")
def list_role_assessments(role_id: UUID, request: Request, db: Session = Depends(get_db)):
    user = current_user(request, db)
    _owned_role(db, user, role_id)
    rows = db.scalars(select(GapAssessment).where(GapAssessment.target_role_id == role_id, GapAssessment.user_id == user.id).order_by(GapAssessment.created_at.desc())).all()
    return [{"id": str(row.id), "source_id": str(row.source_id), "overall_score": float(row.overall_score) if row.overall_score is not None else None, "known_requirement_count": row.known_requirement_count, "unknown_requirement_count": row.unknown_requirement_count, "created_at": row.created_at} for row in rows]


@router.get("/assessments/{assessment_id}")
def get_gap_assessment(assessment_id: UUID, request: Request, db: Session = Depends(get_db)):
    user = current_user(request, db)
    assessment = db.scalar(select(GapAssessment).where(GapAssessment.id == assessment_id, GapAssessment.user_id == user.id))
    if not assessment:
        raise HTTPException(status_code=404, detail="Assessment not found.")
    return _assessment_payload(db, assessment)


@router.delete("/target-roles/{role_id}", status_code=204)
def delete_target_role(role_id: UUID, request: Request, db: Session = Depends(get_db)):
    """Soft-delete a role so its source documents and assessment history remain intact."""
    user = current_user(request, db)
    role = _owned_role(db, user, role_id)
    role.deleted_at = datetime.now(timezone.utc)
    role.is_active = False
    db.commit()
    return None


@router.post("/target-roles/{role_id}/restore")
def restore_target_role(role_id: UUID, request: Request, db: Session = Depends(get_db)):
    user = current_user(request, db)
    role = db.scalar(select(TargetRole).where(TargetRole.id == role_id, TargetRole.user_id == user.id, TargetRole.deleted_at.is_not(None)))
    if not role:
        raise HTTPException(status_code=404, detail="Deleted target role not found.")
    role.deleted_at = None
    role.is_active = True
    db.commit()
    db.refresh(role)
    return {"id": str(role.id), "title": role.title, "seniority": role.seniority, "location": role.location, "work_mode": role.work_mode, "is_active": role.is_active}


@router.get("/target-roles/{role_id}/sources")
def list_role_sources(role_id: UUID, request: Request, include_archived: bool = False, db: Session = Depends(get_db)):
    user = current_user(request, db)
    _owned_role(db, user, role_id)
    query = select(RoleSource).where(RoleSource.target_role_id == role_id, RoleSource.user_id == user.id)
    if not include_archived:
        query = query.where(RoleSource.is_active.is_(True))
    sources = db.scalars(query.order_by(RoleSource.created_at.desc())).all()
    return [
        {
            "id": str(source.id),
            "source_label": source.source_label,
            "source_url": source.source_url,
            "original_filename": source.original_filename,
            "content_type": source.content_type,
            "file_size_bytes": source.file_size_bytes,
            "content_hash": source.content_hash,
            "is_active": source.is_active,
            "requirements_confirmed_at": source.requirements_confirmed_at,
            "created_at": source.created_at,
        }
        for source in sources
    ]


@router.post("/target-roles/{role_id}/sources/upload", status_code=201)
async def upload_role_source(role_id: UUID, request: Request, file: UploadFile = File(...), source_label: str | None = Form(default=None), db: Session = Depends(get_db)):
    user = current_user(request, db)
    _owned_role(db, user, role_id)
    filename = Path(file.filename or "").name
    suffix = Path(filename).suffix.lower()
    if suffix not in {".pdf", ".docx"}:
        raise HTTPException(status_code=415, detail="Only PDF and DOCX job descriptions are supported.")
    content = await file.read(MAX_SOURCE_FILE_BYTES + 1)
    if not content:
        raise HTTPException(status_code=422, detail="The uploaded job description is empty.")
    if len(content) > MAX_SOURCE_FILE_BYTES:
        raise HTTPException(status_code=413, detail=f"Job description must be no larger than {MAX_SOURCE_FILE_BYTES // (1024 * 1024)} MB.")
    try:
        extracted_text = extract_document_text(content, filename, file.content_type)
    except Exception as exc:
        logger.exception("Unable to extract uploaded R2 job description")
        raise HTTPException(status_code=422, detail="Unable to extract job description text. Ensure the document is a readable PDF or DOCX.") from exc
    if not extracted_text.strip():
        raise HTTPException(status_code=422, detail="The uploaded document contains no extractable text.")
    if len(extracted_text) > MAX_SOURCE_CHARS:
        raise HTTPException(status_code=413, detail=f"Extracted job description must be no larger than {MAX_SOURCE_CHARS} characters.")
    source = RoleSource(
        user_id=user.id,
        target_role_id=role_id,
        source_label=(source_label.strip()[:200] if source_label and source_label.strip() else filename[:200]),
        source_text=extracted_text,
        content_hash=hashlib.sha256(extracted_text.encode("utf-8")).hexdigest(),
        original_filename=filename[:255],
        content_type=(file.content_type or "application/octet-stream")[:120],
        file_size_bytes=len(content),
    )
    db.add(source)
    db.flush()
    requirements = _requirements(extracted_text)
    for text_value, skill, importance, position in requirements:
        db.add(RoleRequirement(user_id=user.id, source_id=source.id, requirement_text=text_value, normalized_skill=skill, importance=importance, source_position=position))
    db.commit()
    return {
        "source_id": str(source.id),
        "content_hash": source.content_hash,
        "requirement_count": len(requirements),
        "unknown_count": sum(1 for _, skill, _, _ in requirements if skill is None),
        "requirements": [{"id": str(row.id), "text": row.requirement_text, "skill": row.normalized_skill, "importance": row.importance} for row in db.scalars(select(RoleRequirement).where(RoleRequirement.source_id == source.id, RoleRequirement.user_id == user.id).order_by(RoleRequirement.source_position)).all()],
        "requirements_confirmed_at": source.requirements_confirmed_at,
    }


@router.delete("/target-roles/{role_id}/sources/{source_id}", status_code=204)
def archive_role_source(role_id: UUID, source_id: UUID, request: Request, db: Session = Depends(get_db)):
    user = current_user(request, db)
    _owned_role(db, user, role_id)
    source = db.scalar(select(RoleSource).where(RoleSource.id == source_id, RoleSource.target_role_id == role_id, RoleSource.user_id == user.id))
    if not source:
        raise HTTPException(status_code=404, detail="Job description source not found.")
    source.is_active = False
    db.commit()
    return None


@router.post("/target-roles/{role_id}/sources/{source_id}/restore")
def restore_role_source(role_id: UUID, source_id: UUID, request: Request, db: Session = Depends(get_db)):
    user = current_user(request, db)
    _owned_role(db, user, role_id)
    source = db.scalar(select(RoleSource).where(RoleSource.id == source_id, RoleSource.target_role_id == role_id, RoleSource.user_id == user.id))
    if not source:
        raise HTTPException(status_code=404, detail="Job description source not found.")
    source.is_active = True
    db.commit()
    return {"id": str(source.id), "is_active": source.is_active}
