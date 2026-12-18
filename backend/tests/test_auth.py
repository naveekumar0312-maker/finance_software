from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.owner import Owner


def test_health_check(client: TestClient) -> None:
    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"


def test_sqlite_pragmas_enabled(db_session: Session) -> None:
    fk = db_session.execute(text("PRAGMA foreign_keys")).scalar()
    jm = db_session.execute(text("PRAGMA journal_mode")).scalar()
    assert fk == 1
    assert str(jm).lower() == "wal"


def test_unauthenticated_me_returns_401(client: TestClient) -> None:
    res = client.get("/api/auth/me")
    assert res.status_code == 401


def test_owner_login_and_me_success(client: TestClient, owner_user: Owner) -> None:
    settings = get_settings()
    res = client.post(
        "/api/auth/login",
        json={"username": "owner", "password": "StrongPass123!"},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["username"] == "owner"
    assert settings.SESSION_COOKIE_NAME in res.cookies
    assert settings.CSRF_COOKIE_NAME in res.cookies

    me_res = client.get("/api/auth/me")
    assert me_res.status_code == 200
    assert me_res.json()["id"] == owner_user.id


def test_csrf_required_on_logout_and_change_password(
    client: TestClient, owner_user: Owner
) -> None:
    settings = get_settings()
    login_res = client.post(
        "/api/auth/login",
        json={"username": "owner", "password": "StrongPass123!"},
    )
    assert login_res.status_code == 200
    csrf_token = login_res.cookies[settings.CSRF_COOKIE_NAME]

    # Without CSRF header -> 403
    no_csrf = client.post("/api/auth/logout")
    assert no_csrf.status_code == 403

    # With CSRF header -> 200
    with_csrf = client.post(
        "/api/auth/logout",
        headers={"X-CSRF-Token": csrf_token},
    )
    assert with_csrf.status_code == 200

    # Subsequent /me -> 401
    assert client.get("/api/auth/me").status_code == 401


def test_change_password_and_session_invalidation(
    client: TestClient, owner_user: Owner
) -> None:
    settings = get_settings()
    login_res = client.post(
        "/api/auth/login",
        json={"username": "owner", "password": "StrongPass123!"},
    )
    csrf_token = login_res.cookies[settings.CSRF_COOKIE_NAME]

    res = client.post(
        "/api/auth/change-password",
        json={
            "current_password": "StrongPass123!",
            "new_password": "NewStrongPass456!",
        },
        headers={"X-CSRF-Token": csrf_token},
    )
    assert res.status_code == 200

    # Old password no longer works
    bad_login = client.post(
        "/api/auth/login",
        json={"username": "owner", "password": "StrongPass123!"},
    )
    assert bad_login.status_code == 401

    # New password works
    good_login = client.post(
        "/api/auth/login",
        json={"username": "owner", "password": "NewStrongPass456!"},
    )
    assert good_login.status_code == 200


def test_login_rate_limiting(client: TestClient, owner_user: Owner) -> None:
    settings = get_settings()
    for _ in range(settings.LOGIN_MAX_ATTEMPTS):
        res = client.post(
            "/api/auth/login",
            json={"username": "owner", "password": "WrongPassword"},
        )
        assert res.status_code == 401

    blocked = client.post(
        "/api/auth/login",
        json={"username": "owner", "password": "StrongPass123!"},
    )
    assert blocked.status_code == 429
