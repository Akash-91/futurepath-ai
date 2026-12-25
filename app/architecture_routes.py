from uuid import UUID

from fastapi import APIRouter, HTTPException, Request
from sqlalchemy.orm import Session

from .config import settings
from .db.session import SessionLocal
from .models.core import User
from .security import decode_access_token

router = APIRouter(prefix="/architecture", tags=["architecture"])


def is_architecture_explorer_allowed(user_id: UUID | str | None, allowed_user_ids: str) -> bool:
    if not user_id:
        return False
    allowlist = {value.strip().casefold() for value in allowed_user_ids.split(",") if value.strip()}
    return str(user_id).strip().casefold() in allowlist


@router.get("/access")
def check_architecture_access(request: Request):
    token = request.cookies.get(settings.auth_cookie_name)
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated.")

    subject = decode_access_token(token)
    if not subject:
        raise HTTPException(status_code=401, detail="Session expired. Please sign in again.")

    try:
        user_id = UUID(subject)
    except (ValueError, TypeError):
        raise HTTPException(status_code=401, detail="Invalid session.")

    db: Session = SessionLocal()
    try:
        user = db.get(User, user_id)
        if not user or not user.is_active:
            raise HTTPException(status_code=401, detail="User account is unavailable.")
        if not is_architecture_explorer_allowed(user.id, settings.architecture_explorer_allowed_user_ids):
            raise HTTPException(status_code=403, detail="Architecture Explorer access is restricted to approved developers.")
        return {"allowed": True, "access": "developer"}
    finally:
        db.close()
