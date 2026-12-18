from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy.orm import Session

from app.api.deps import get_current_owner, require_csrf
from app.core.config import get_settings
from app.core.security import create_session_token, generate_csrf_token
from app.db.session import get_db
from app.models.owner import Owner
from app.schemas.auth import (
    ChangePasswordRequest,
    LoginRequest,
    MessageResponse,
    OwnerResponse,
)
from app.services.auth_service import (
    authenticate_owner,
    change_owner_password,
    record_audit_log,
)

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


def _set_auth_cookies(response: Response, owner: Owner) -> None:
    settings = get_settings()
    max_age = settings.SESSION_EXPIRE_MINUTES * 60
    session_token = create_session_token(owner.id, owner.session_version)
    csrf_token = generate_csrf_token()

    response.set_cookie(
        key=settings.SESSION_COOKIE_NAME,
        value=session_token,
        httponly=True,
        secure=settings.COOKIE_SECURE,
        samesite=settings.COOKIE_SAMESITE,
        max_age=max_age,
        path="/",
    )
    response.set_cookie(
        key=settings.CSRF_COOKIE_NAME,
        value=csrf_token,
        httponly=False,
        secure=settings.COOKIE_SECURE,
        samesite=settings.COOKIE_SAMESITE,
        max_age=max_age,
        path="/",
    )


@router.post("/login", response_model=OwnerResponse)
def login(
    payload: LoginRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
) -> Owner:
    client_ip = request.client.host if request.client else None
    owner = authenticate_owner(db, payload.username, payload.password, client_ip=client_ip)
    _set_auth_cookies(response, owner)
    return owner


@router.post("/logout", response_model=MessageResponse, dependencies=[Depends(require_csrf)])
def logout(
    request: Request,
    response: Response,
    owner: Owner = Depends(get_current_owner),
    db: Session = Depends(get_db),
) -> MessageResponse:
    settings = get_settings()
    client_ip = request.client.host if request.client else None
    record_audit_log(
        db,
        owner_id=owner.id,
        action="LOGOUT",
        entity_type="owner",
        entity_id=str(owner.id),
        details="Owner logged out",
        ip_address=client_ip,
    )
    db.commit()

    response.delete_cookie(key=settings.SESSION_COOKIE_NAME, path="/")
    response.delete_cookie(key=settings.CSRF_COOKIE_NAME, path="/")
    return MessageResponse(message="Logged out successfully")


@router.get("/me", response_model=OwnerResponse)
def get_me(owner: Owner = Depends(get_current_owner)) -> Owner:
    return owner


@router.post(
    "/change-password",
    response_model=MessageResponse,
    dependencies=[Depends(require_csrf)],
)
def change_password(
    payload: ChangePasswordRequest,
    request: Request,
    response: Response,
    owner: Owner = Depends(get_current_owner),
    db: Session = Depends(get_db),
) -> MessageResponse:
    client_ip = request.client.host if request.client else None
    updated_owner = change_owner_password(
        db,
        owner=owner,
        current_password=payload.current_password,
        new_password=payload.new_password,
        client_ip=client_ip,
    )
    _set_auth_cookies(response, updated_owner)
    return MessageResponse(message="Password updated successfully")
