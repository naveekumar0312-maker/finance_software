from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.models.owner import Owner


def _login_and_get_csrf(client: TestClient) -> str:
    settings = get_settings()
    res = client.post(
        "/api/auth/login",
        json={"username": "owner", "password": "StrongPass123!"},
    )
    assert res.status_code == 200
    return res.cookies[settings.CSRF_COOKIE_NAME]


def test_customers_require_authentication(client: TestClient) -> None:
    res = client.get("/api/customers")
    assert res.status_code == 401


def test_create_search_update_and_profile_customer(
    client: TestClient, owner_user: Owner
) -> None:
    csrf = _login_and_get_csrf(client)

    create_res = client.post(
        "/api/customers",
        json={
            "full_name": "Ramesh Kumar",
            "mobile_number": "9876543210",
            "address": "12 MG Road",
            "city": "Bengaluru",
            "id_proof_type": "Aadhaar",
            "id_proof_reference": "XXXX-1234",
            "notes": "Reliable daily trader",
        },
        headers={"X-CSRF-Token": csrf},
    )
    assert create_res.status_code == 201
    created = create_res.json()
    assert created["customer_code"].startswith("CUST-")
    assert created["full_name"] == "Ramesh Kumar"
    assert created["is_active"] is True

    # Search by name
    search_res = client.get("/api/customers", params={"q": "Ramesh"})
    assert search_res.status_code == 200
    assert search_res.json()["total"] == 1

    # Search by code
    code_res = client.get("/api/customers", params={"q": created["customer_code"]})
    assert code_res.status_code == 200
    assert code_res.json()["total"] == 1

    # Profile
    profile_res = client.get(f"/api/customers/{created['id']}")
    assert profile_res.status_code == 200
    profile = profile_res.json()
    assert profile["customer"]["id"] == created["id"]
    assert profile["total_outstanding"] == "0.00"
    assert profile["overdue_amount"] == "0.00"

    # Edit & deactivate
    patch_res = client.patch(
        f"/api/customers/{created['id']}",
        json={"city": "Mysuru", "is_active": False},
        headers={"X-CSRF-Token": csrf},
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["city"] == "Mysuru"
    assert patch_res.json()["is_active"] is False
