import secrets
from typing import Optional

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from itsdangerous import BadSignature, SignatureExpired, URLSafeTimedSerializer

from app.core.config import get_settings

# Argon2id is the default in argon2-cffi
_ph = PasswordHasher()


def hash_password(password: str) -> str:
    """Hash a plaintext password using Argon2id."""
    return _ph.hash(password)


def verify_password(plain_password: str, password_hash: str) -> bool:
    """Verify a plaintext password against an Argon2id hash."""
    try:
        return _ph.verify(password_hash, plain_password)
    except VerifyMismatchError:
        return False


def needs_rehash(password_hash: str) -> bool:
    """Check if the stored Argon2id hash should be upgraded."""
    return _ph.check_needs_rehash(password_hash)


def _get_serializer() -> URLSafeTimedSerializer:
    settings = get_settings()
    return URLSafeTimedSerializer(settings.SECRET_KEY, salt="fb100-session")


def create_session_token(owner_id: int, session_version: int) -> str:
    """Create a signed session token containing owner_id and session_version."""
    serializer = _get_serializer()
    return serializer.dumps({"owner_id": owner_id, "sv": session_version})


def verify_session_token(token: str) -> Optional[dict]:
    """Verify a signed session token and return payload if valid and unexpired."""
    settings = get_settings()
    serializer = _get_serializer()
    try:
        data = serializer.loads(token, max_age=settings.SESSION_EXPIRE_MINUTES * 60)
        if not isinstance(data, dict) or "owner_id" not in data or "sv" not in data:
            return None
        return data
    except (BadSignature, SignatureExpired):
        return None


def generate_csrf_token() -> str:
    """Generate a cryptographically random CSRF token."""
    return secrets.token_urlsafe(32)
