import secrets

from fastapi import Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import verify_session_token
from app.db.session import get_db
from app.models.owner import Owner


def get_current_owner(request: Request, db: Session = Depends(get_db)) -> Owner:
    """Authenticate owner from HttpOnly session cookie."""
    settings = get_settings()
    token = request.cookies.get(settings.SESSION_COOKIE_NAME)
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Not authenticated",
        )

    payload = verify_session_token(token)
    if not payload:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session expired or invalid",
        )

    owner = db.query(Owner).filter(Owner.id == payload["owner_id"]).first()
    if not owner or not owner.is_active or owner.session_version != payload["sv"]:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session is no longer valid",
        )
    return owner


def require_csrf(request: Request) -> None:
    """Double-submit cookie CSRF protection for state-changing requests."""
    if request.method in ("GET", "HEAD", "OPTIONS"):
        return

    settings = get_settings()
    csrf_cookie = request.cookies.get(settings.CSRF_COOKIE_NAME)
    csrf_header = request.headers.get("X-CSRF-Token")

    if not csrf_cookie or not csrf_header or not secrets.compare_digest(csrf_cookie, csrf_header):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="CSRF token missing or invalid",
        )
