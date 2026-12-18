from collections import defaultdict
from datetime import datetime, timezone
import time

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import hash_password, needs_rehash, verify_password
from app.models.audit_log import AuditLog
from app.models.owner import Owner


class LoginRateLimiter:
    """In-memory sliding-window rate limiter for login attempts by client IP."""

    def __init__(self) -> None:
        self._attempts: dict[str, list[float]] = defaultdict(list)

    def check_rate_limit(self, key: str) -> None:
        settings = get_settings()
        now = time.monotonic()
        window_start = now - settings.LOGIN_WINDOW_SECONDS
        recent = [ts for ts in self._attempts[key] if ts > window_start]
        self._attempts[key] = recent
        if len(recent) >= settings.LOGIN_MAX_ATTEMPTS:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many failed login attempts. Please try again later.",
            )

    def record_failure(self, key: str) -> None:
        self._attempts[key].append(time.monotonic())

    def reset(self, key: str) -> None:
        self._attempts.pop(key, None)


login_rate_limiter = LoginRateLimiter()


def record_audit_log(
    db: Session,
    *,
    owner_id: int | None,
    action: str,
    entity_type: str,
    entity_id: str | None = None,
    details: str | None = None,
    ip_address: str | None = None,
) -> None:
    log = AuditLog(
        owner_id=owner_id,
        action=action,
        entity_type=entity_type,
        entity_id=entity_id,
        details=details,
        ip_address=ip_address,
    )
    db.add(log)


def authenticate_owner(
    db: Session, username: str, password: str, client_ip: str | None = None
) -> Owner:
    rate_key = client_ip or "unknown"
    login_rate_limiter.check_rate_limit(rate_key)

    owner = db.query(Owner).filter(Owner.username == username.strip()).first()
    if not owner or not owner.is_active or not verify_password(password, owner.password_hash):
        login_rate_limiter.record_failure(rate_key)
        record_audit_log(
            db,
            owner_id=owner.id if owner else None,
            action="LOGIN_FAILED",
            entity_type="owner",
            entity_id=str(owner.id) if owner else None,
            details=f"Failed login attempt for username '{username}'",
            ip_address=client_ip,
        )
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid username or password",
        )

    login_rate_limiter.reset(rate_key)

    if needs_rehash(owner.password_hash):
        owner.password_hash = hash_password(password)

    owner.last_login_at = datetime.now(timezone.utc)
    record_audit_log(
        db,
        owner_id=owner.id,
        action="LOGIN_SUCCESS",
        entity_type="owner",
        entity_id=str(owner.id),
        details="Owner logged in",
        ip_address=client_ip,
    )
    db.commit()
    db.refresh(owner)
    return owner


def change_owner_password(
    db: Session,
    owner: Owner,
    current_password: str,
    new_password: str,
    client_ip: str | None = None,
) -> Owner:
    if not verify_password(current_password, owner.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password is incorrect",
        )
    if current_password == new_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="New password must be different from the current password",
        )

    owner.password_hash = hash_password(new_password)
    owner.session_version += 1
    record_audit_log(
        db,
        owner_id=owner.id,
        action="PASSWORD_CHANGED",
        entity_type="owner",
        entity_id=str(owner.id),
        details="Owner password changed; previous sessions invalidated",
        ip_address=client_ip,
    )
    db.commit()
    db.refresh(owner)
    return owner
