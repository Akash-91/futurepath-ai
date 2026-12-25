from uuid import UUID

from fastapi import APIRouter, HTTPException, Request
from sqlalchemy.orm import Session

from .config import settings
from .db.session import SessionLocal
from .models.core import User
from .security import decode_access_token

router = APIRouter(prefix="/architecture", tags=["architecture"])


def is_active_architecture_user(user: User | None) -> bool:
    """Architecture Explorer is available to every authenticated active account."""
    return bool(user and user.is_active)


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
        if not is_active_architecture_user(user):
            raise HTTPException(status_code=401, detail="User account is unavailable.")
        return {"allowed": True, "access": "authenticated"}
    finally:
        db.close()
