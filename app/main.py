from hashlib import sha256
from pathlib import Path
from uuid import UUID, uuid4
import secrets

from fastapi import Depends, FastAPI, File, HTTPException, Request, Response, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, RedirectResponse
from starlette.middleware.sessions import SessionMiddleware
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from authlib.integrations.starlette_client import OAuth

from .config import settings
from .db import get_db
from .models.core import User, Resume, ProcessingJob
from .models.career import CareerProfile, ResumeExtraction
from .schemas import CareerProfileRequest, CareerProfileResponse, ProcessingJobResponse, RegisterRequest, ResumeResponse, UserResponse
from .security import create_access_token, decode_access_token, hash_password, verify_password
from .storage import resume_storage
from .document_ingestion import extract_document_text
from .tasks import process_resume_job
from .outbox import enqueue_processing_job
from .architecture_routes import router as architecture_router
from .learning_routes import router as learning_router
from .companion.routes import router as companion_router

app = FastAPI(title="FuturePath AI API", version="0.4.0")
app.add_middleware(SessionMiddleware, secret_key=settings.jwt_secret, same_site="lax", https_only=settings.cookie_secure)
allowed_origins = [settings.frontend_url, *[origin.strip() for origin in settings.frontend_origins.split(",") if origin.strip()]]
app.add_middleware(CORSMiddleware, allow_origins=list(dict.fromkeys(allowed_origins)), allow_credentials=True, allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"], allow_headers=["Authorization", "Content-Type"])

oauth = OAuth()
if settings.google_client_id and settings.google_client_secret:
    oauth.register(name="google", client_id=settings.google_client_id, client_secret=settings.google_client_secret, server_metadata_url="https://accounts.google.com/.well-known/openid-configuration", client_kwargs={"scope": "openid email profile"})


def google_oauth_redirect_uri() -> str:
    """Return the exact callback URI registered for this Google OAuth client."""
    return settings.google_redirect_uri.strip() or f"{settings.backend_url.rstrip('/')}/auth/google/callback"


def google_oauth_success_url() -> str:
    """Return the browser-visible app URL after Google authentication."""
    frontend_url = settings.google_frontend_url.strip() or settings.frontend_url
    return f"{frontend_url.rstrip('/')}/welcome"


def set_session_cookie(response: Response, user_id: UUID) -> None:
    token = create_access_token(str(user_id))
    response.set_cookie(key=settings.auth_cookie_name, value=token, httponly=True, secure=settings.cookie_secure, samesite="lax", max_age=settings.jwt_expire_minutes * 60, path="/")


def get_current_user(request: Request, db: Session) -> User:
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


@app.get("/health")
def health():
    return {"status": "ok", "service": "futurepath-ai-api"}


@app.post("/auth/register", response_model=UserResponse, status_code=201)
def register(
    response: Response,
    payload: RegisterRequest,
    db: Session = Depends(get_db),
):
    # Preserve the existing case-sensitive username policy. Email addresses are
    # normalized because email identity is treated case-insensitively here.
    username = payload.username.strip()
    email = str(payload.email).lower().strip()

    if not username:
        raise HTTPException(status_code=422, detail="Username must not be blank.")

    if db.scalar(
        select(User).where(or_(User.username == username, User.email == email))
    ):
        raise HTTPException(
            status_code=409,
            detail="Username or email is already registered.",
        )

    user = User(
        username=username,
        email=email,
        password_hash=hash_password(payload.password),
        auth_provider="password",
        auth_subject=username,
    )
    db.add(user)

    try:
        # The database unique constraints are the final concurrency guard.
        # The pre-check above provides a friendlier common-case response only.
        db.commit()
        db.refresh(user)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Username or email is already registered.",
        ) from exc

    # Issue the session only after account creation has committed successfully.
    set_session_cookie(response, user.id)
    return user


@app.post("/auth/login")
def login(response: Response, form: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    identity = form.username.strip()
    user = db.scalar(select(User).where(or_(User.username == identity, User.email == identity.lower())))
    if not user or not user.is_active or not user.password_hash or not verify_password(form.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Incorrect username/email or password.")
    set_session_cookie(response, user.id)
    return {"authenticated": True, "user": UserResponse.model_validate(user)}


@app.get("/auth/google/login")
async def google_login(request: Request):
    if not settings.google_client_id or not settings.google_client_secret:
        raise HTTPException(status_code=503, detail="Google SSO is not configured on this deployment.")
    redirect_uri = google_oauth_redirect_uri()
    return await oauth.google.authorize_redirect(request, redirect_uri)


@app.get("/auth/google/link")
async def google_link(request: Request, db: Session = Depends(get_db)):
    """Start an explicit Google-link flow for an already authenticated account."""
    if not settings.google_client_id or not settings.google_client_secret:
        raise HTTPException(status_code=503, detail="Google SSO is not configured on this deployment.")
    user = get_current_user(request, db)
    request.session["google_link_user_id"] = str(user.id)
    redirect_uri = google_oauth_redirect_uri()
    return await oauth.google.authorize_redirect(request, redirect_uri)


@app.get("/auth/google/callback")
async def google_callback(request: Request, db: Session = Depends(get_db)):
    if not settings.google_client_id or not settings.google_client_secret:
        raise HTTPException(status_code=503, detail="Google SSO is not configured on this deployment.")
    try:
        token = await oauth.google.authorize_access_token(request)
        info = token.get("userinfo") or await oauth.google.userinfo(token=token)
    except Exception:
        request.session.pop("google_link_user_id", None)
        raise HTTPException(status_code=401, detail="Google sign-in could not be verified. Please try again.")
    email, subject = (info.get("email") or "").lower().strip(), str(info.get("sub") or "").strip()
    if not email or not info.get("email_verified", False) or not subject:
        request.session.pop("google_link_user_id", None)
        raise HTTPException(status_code=403, detail="A verified Google identity is required.")

    # Linking is allowed only after an authenticated user explicitly starts the
    # flow. Never silently convert a password account based on matching email.
    link_user_id = request.session.pop("google_link_user_id", None)
    if link_user_id:
        try:
            link_user = db.get(User, UUID(link_user_id))
        except (ValueError, TypeError):
            link_user = None
        if not link_user or not link_user.is_active:
            raise HTTPException(status_code=401, detail="The account to link is no longer available.")
        if (link_user.email or "").lower().strip() != email:
            raise HTTPException(status_code=409, detail="The Google account email must match the email on your FuturePath account.")
        subject_owner = db.scalar(select(User).where(User.auth_provider == "google", User.auth_subject == subject))
        if subject_owner and subject_owner.id != link_user.id:
            raise HTTPException(status_code=409, detail="This Google account is already linked to another FuturePath account.")
        link_user.auth_provider = "google"
        link_user.auth_subject = subject
        db.commit()
        user = link_user
    else:
        user = db.scalar(select(User).where(User.auth_provider == "google", User.auth_subject == subject))
        if not user:
            email_owner = db.scalar(select(User).where(User.email == email))
            if email_owner:
                raise HTTPException(status_code=409, detail="An account with this email already exists. Sign in with that account first, then use the authenticated Google-link flow.")
            base = (email.split("@")[0] or "futurepath")[:70]
            username, suffix = base, 1
            while db.scalar(select(User).where(User.username == username)):
                suffix += 1
                username = f"{base[:70-len(str(suffix))]}{suffix}"
            user = User(username=username, email=email, password_hash=hash_password(secrets.token_urlsafe(48)), auth_provider="google", auth_subject=subject)
            db.add(user)
            db.commit()
    db.refresh(user)
    response = RedirectResponse(url=google_oauth_success_url())
    set_session_cookie(response, user.id)
    return response


@app.get("/auth/me", response_model=UserResponse)
def current_user(request: Request, db: Session = Depends(get_db)):
    return get_current_user(request, db)


@app.get("/career-profile", response_model=CareerProfileResponse | None)
def get_career_profile(request: Request, db: Session = Depends(get_db)):
    user = get_current_user(request, db)
    primary_resume = db.scalar(select(Resume).where(
        Resume.user_id == user.id, Resume.is_primary.is_(True), Resume.is_archived.is_(False)
    ))
    if not primary_resume:
        return None
    return db.scalar(select(CareerProfile).where(
        CareerProfile.user_id == user.id, CareerProfile.resume_id == primary_resume.id
    ))


@app.put("/career-profile", response_model=CareerProfileResponse)
def upsert_career_profile(payload: CareerProfileRequest, request: Request, db: Session = Depends(get_db)):
    user = get_current_user(request, db)
    primary_resume = db.scalar(select(Resume).where(
        Resume.user_id == user.id, Resume.is_primary.is_(True), Resume.is_archived.is_(False)
    ))
    if not primary_resume:
        raise HTTPException(status_code=409, detail="Select a primary resume before editing its career profile.")
    profile = db.scalar(select(CareerProfile).where(
        CareerProfile.user_id == user.id, CareerProfile.resume_id == primary_resume.id
    ))
    values = payload.model_dump(exclude={"is_user_confirmed"})
    if not profile:
        profile = CareerProfile(user_id=user.id, resume_id=primary_resume.id, **values)
        db.add(profile)
    else:
        for key, value in values.items():
            setattr(profile, key, value)
    profile.is_user_confirmed = False
    profile.is_user_managed = True
    profile.confirmed_at = None
    db.flush()
    from .r1_profile import profile_snapshot
    from .r1_routes import _refresh_embedding_state
    _refresh_embedding_state(db, user.id, profile_snapshot(db, user.id, primary_resume.id))
    db.commit()
    db.refresh(profile)
    return profile


@app.post("/resumes", response_model=ResumeResponse, status_code=202)
async def upload_resume(request: Request, file: UploadFile = File(...), db: Session = Depends(get_db)):
    user = get_current_user(request, db)
    filename = Path(file.filename or "resume.pdf").name
    extension = Path(filename).suffix.lower()
    allowed_types = {".pdf": "application/pdf", ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document"}
    if extension not in allowed_types or file.content_type not in {allowed_types[extension], "application/octet-stream"}:
        raise HTTPException(status_code=415, detail="Only PDF and DOCX resumes are supported.")
    content = await file.read(settings.max_resume_size_mb * 1024 * 1024 + 1)
    if not content:
        raise HTTPException(status_code=400, detail="Resume file is empty.")
    if len(content) > settings.max_resume_size_mb * 1024 * 1024:
        raise HTTPException(status_code=413, detail=f"Resume exceeds the {settings.max_resume_size_mb} MB limit.")
    checksum = sha256(content).hexdigest()
    duplicate = db.scalar(select(Resume).where(Resume.user_id == user.id, Resume.checksum_sha256 == checksum))
    if duplicate:
        raise HTTPException(status_code=409, detail=f"This file is already in your Resume Library (resume id: {duplicate.id}).")
    resume_id = uuid4()
    storage_key = resume_storage.key_for(user.id, resume_id)
    # The first active resume becomes primary automatically. Otherwise a new
    # user can upload a resume but cannot save or confirm a career profile until
    # they discover and perform a separate primary-resume action.
    has_primary = db.scalar(select(Resume.id).where(
        Resume.user_id == user.id,
        Resume.is_primary.is_(True),
        Resume.is_archived.is_(False),
    )) is not None
    resume = Resume(
        id=resume_id,
        user_id=user.id,
        original_filename=filename[:255],
        content_type=allowed_types[extension],
        file_size_bytes=len(content),
        storage_key=storage_key,
        checksum_sha256=checksum,
        is_primary=not has_primary,
    )
    db.add(resume); db.flush()
    job = ProcessingJob(user_id=user.id, resume_id=resume.id, job_type="resume_extraction", status="queued")
    db.add(job)
    enqueue_processing_job(db, job)
    try:
        resume_storage.save(storage_key, content)
        db.commit()
    except Exception:
        db.rollback(); resume_storage.delete(storage_key)
        raise HTTPException(status_code=500, detail="Could not store resume.")
    return resume


@app.get("/resumes", response_model=list[ResumeResponse])
def list_resumes(request: Request, include_archived: bool = False, db: Session = Depends(get_db)):
    user = get_current_user(request, db)
    query = select(Resume).where(Resume.user_id == user.id)
    if not include_archived:
        query = query.where(Resume.is_archived.is_(False))
    return list(db.scalars(query.order_by(Resume.is_primary.desc(), Resume.created_at.desc())).all())


@app.get("/resumes/{resume_id}/file")
def download_resume(resume_id: UUID, request: Request, db: Session = Depends(get_db)):
    user = get_current_user(request, db)
    resume = db.scalar(select(Resume).where(Resume.id == resume_id, Resume.user_id == user.id))
    if not resume:
        raise HTTPException(status_code=404, detail="Resume not found.")
    path = resume_storage.path_for(resume.storage_key)
    if not path.exists():
        raise HTTPException(status_code=404, detail="Resume file is unavailable.")
    return FileResponse(path, media_type=resume.content_type, filename=resume.original_filename)


@app.post("/resumes/{resume_id}/primary", response_model=ResumeResponse)
def set_primary_resume(resume_id: UUID, request: Request, db: Session = Depends(get_db)):
    user = get_current_user(request, db)

    # Serialize primary-resume changes per user. Without locking the user row,
    # two concurrent requests could both clear the previous value and then race
    # to mark different resumes as primary.
    db.scalar(select(User).where(User.id == user.id).with_for_update())

    resume = db.scalar(select(Resume).where(
        Resume.id == resume_id,
        Resume.user_id == user.id,
        Resume.is_archived.is_(False),
    ))
    if not resume:
        raise HTTPException(status_code=404, detail="Active resume not found.")

    # Capture the currently selected resume's curated profile before switching.
    # Career facts remain resume-scoped, but user-managed profile metadata (headline,
    # summary, preferences, etc.) must survive a primary-resume change. Otherwise a
    # newly selected resume exposes only its raw extraction and appears to erase the
    # user's confirmed profile.
    previous_primary = db.scalar(select(Resume).where(
        Resume.user_id == user.id,
        Resume.is_primary.is_(True),
        Resume.is_archived.is_(False),
    ))
    previous_profile = None
    if previous_primary and previous_primary.id != resume.id:
        previous_profile = db.scalar(select(CareerProfile).where(
            CareerProfile.user_id == user.id,
            CareerProfile.resume_id == previous_primary.id,
        ))

    # Clear all previous selections, then persist exactly one active selection.
    db.query(Resume).filter(Resume.user_id == user.id).update(
        {Resume.is_primary: False},
        synchronize_session="fetch",
    )
    resume.is_primary = True

    # Carry forward only user-managed profile metadata. Do not copy resume-scoped
    # experience/education/project/skill facts: those remain tied to their source
    # resume and are imported through the evidence-review workflow.
    if previous_profile and previous_profile.is_user_managed:
        target_profile = db.scalar(select(CareerProfile).where(
            CareerProfile.user_id == user.id,
            CareerProfile.resume_id == resume.id,
        ))
        if not target_profile:
            target_profile = CareerProfile(user_id=user.id, resume_id=resume.id)
            db.add(target_profile)
        if not (target_profile.is_user_managed or target_profile.is_user_confirmed):
            for field in (
                "headline",
                "professional_summary",
                "current_location",
                "preferred_locations",
                "preferred_work_modes",
                "target_roles",
                "years_experience",
                "is_open_to_opportunities",
            ):
                setattr(target_profile, field, getattr(previous_profile, field))
            target_profile.is_user_managed = True
            target_profile.is_user_confirmed = previous_profile.is_user_confirmed
            target_profile.confirmed_at = previous_profile.confirmed_at

    # Keep the user-level embedding cache aligned with the newly active,
    # resume-scoped profile. R2 reads the profile directly; this also keeps
    # subsequent semantic retrieval from using the previous resume's content.
    from .r1_profile import profile_snapshot
    from .r1_routes import _refresh_embedding_state
    _refresh_embedding_state(db, user.id, profile_snapshot(db, user.id, resume.id))
    db.commit()
    db.refresh(resume)
    return resume


@app.post("/resumes/{resume_id}/archive", response_model=ResumeResponse)
def archive_resume(resume_id: UUID, request: Request, db: Session = Depends(get_db)):
    user = get_current_user(request, db)
    resume = db.scalar(select(Resume).where(Resume.id == resume_id, Resume.user_id == user.id))
    if not resume:
        raise HTTPException(status_code=404, detail="Resume not found.")
    resume.is_archived = True
    resume.is_primary = False
    db.commit()
    db.refresh(resume)
    return resume


@app.delete("/resumes/{resume_id}", status_code=204)
def delete_resume(resume_id: UUID, request: Request, db: Session = Depends(get_db)):
    user = get_current_user(request, db)
    resume = db.scalar(select(Resume).where(Resume.id == resume_id, Resume.user_id == user.id))
    if not resume:
        raise HTTPException(status_code=404, detail="Resume not found.")
    storage_key = resume.storage_key
    db.delete(resume)
    db.commit()
    resume_storage.delete(storage_key)
    return Response(status_code=204)


@app.get("/resumes/{resume_id}", response_model=ResumeResponse)
def get_resume(resume_id: UUID, request: Request, db: Session = Depends(get_db)):
    user = get_current_user(request, db)
    resume = db.scalar(select(Resume).where(Resume.id == resume_id, Resume.user_id == user.id))
    if not resume: raise HTTPException(status_code=404, detail="Resume not found.")
    return resume


@app.get("/resumes/{resume_id}/processing-job", response_model=ProcessingJobResponse | None)
def get_resume_job(resume_id: UUID, request: Request, db: Session = Depends(get_db)):
    user = get_current_user(request, db)
    resume = db.scalar(select(Resume).where(Resume.id == resume_id, Resume.user_id == user.id))
    if not resume: raise HTTPException(status_code=404, detail="Resume not found.")
    return db.scalar(select(ProcessingJob).where(ProcessingJob.resume_id == resume.id).order_by(ProcessingJob.created_at.desc()))


@app.get("/processing-jobs/{job_id}", response_model=ProcessingJobResponse)
def get_job(job_id: UUID, request: Request, db: Session = Depends(get_db)):
    user = get_current_user(request, db)
    job = db.scalar(select(ProcessingJob).where(ProcessingJob.id == job_id, ProcessingJob.user_id == user.id))
    if not job: raise HTTPException(status_code=404, detail="Processing job not found.")
    return job


@app.post("/processing-jobs/{job_id}/retry", response_model=ProcessingJobResponse)
def retry_job(job_id: UUID, request: Request, db: Session = Depends(get_db)):
    user = get_current_user(request, db)
    job = db.scalar(select(ProcessingJob).where(ProcessingJob.id == job_id, ProcessingJob.user_id == user.id))
    if not job: raise HTTPException(status_code=404, detail="Processing job not found.")
    if job.status not in {"failed", "cancelled"}: raise HTTPException(status_code=409, detail="Only failed or cancelled jobs can be retried.")
    job.status = "queued"; job.error_code = None; job.error_message = None; job.finished_at = None
    job.started_at = None
    job.claim_token = None
    job.lease_expires_at = None
    job.dispatch_generation += 1
    enqueue_processing_job(db, job)
    db.commit(); db.refresh(job)
    return job


@app.post("/auth/logout")
def logout(response: Response):
    response.delete_cookie(key=settings.auth_cookie_name, path="/")
    return {"authenticated": False}


from .r1_routes import router as r1_router
from .r2_routes import router as r2_router
app.include_router(r1_router)
app.include_router(r2_router)
app.include_router(architecture_router)
app.include_router(learning_router)
app.include_router(companion_router)
