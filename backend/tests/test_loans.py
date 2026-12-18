from datetime import date, timedelta
from decimal import Decimal

from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.models.owner import Owner


def _login_and_create_customer(client: TestClient) -> tuple[str, int]:
    settings = get_settings()
    login_res = client.post(
        "/api/auth/login",
        json={"username": "owner", "password": "StrongPass123!"},
    )
    assert login_res.status_code == 200
    csrf = login_res.cookies[settings.CSRF_COOKIE_NAME]

    cust_res = client.post(
        "/api/customers",
        json={
            "full_name": "Suresh Traders",
            "mobile_number": "9988776655",
            "address": "45 Market Street",
            "city": "Pune",
        },
        headers={"X-CSRF-Token": csrf},
    )
    assert cust_res.status_code == 201
    return csrf, cust_res.json()["id"]


def test_loan_creation_advance_interest_and_100_day_schedule(
    client: TestClient, owner_user: Owner
) -> None:
    csrf, customer_id = _login_and_create_customer(client)

    res = client.post(
        "/api/loans",
        json={
            "customer_id": customer_id,
            "approved_amount": "100000.00",
            "advance_interest": "12000.00",
            "disbursement_date": "2024-02-28",
            "disbursement_method": "Cash",
            "activate_immediately": False,
        },
        headers={"X-CSRF-Token": csrf},
    )
    assert res.status_code == 201
    loan = res.json()
    assert loan["net_disbursement"] == "88000.00"
    assert loan["total_repayment"] == "100000.00"
    assert loan["daily_installment"] == "1000.00"
    assert loan["first_collection_date"] == "2024-02-29"  # Leap year day!
    assert loan["status"] == "DRAFT"

    # Activate loan
    act_res = client.post(
        f"/api/loans/{loan['id']}/activate",
        headers={"X-CSRF-Token": csrf},
    )
    assert act_res.status_code == 200
    assert act_res.json()["status"] == "ACTIVE"

    # Duplicate activation prevented
    dup_res = client.post(
        f"/api/loans/{loan['id']}/activate",
        headers={"X-CSRF-Token": csrf},
    )
    assert dup_res.status_code == 409

    # Verify 100 consecutive calendar days (Sunday-inclusive)
    sched_res = client.get(f"/api/loans/{loan['id']}/schedule")
    assert sched_res.status_code == 200
    schedule = sched_res.json()
    assert len(schedule) == 100
    assert schedule[0]["due_date"] == "2024-02-29"
    assert schedule[1]["due_date"] == "2024-03-01"
    expected_maturity = (date(2024, 2, 29) + timedelta(days=99)).isoformat()
    assert schedule[-1]["due_date"] == expected_maturity
    assert sum(Decimal(item["due_amount"]) for item in schedule) == Decimal("100000.00")


def test_decimal_rounding_final_installment_adjustment(
    client: TestClient, owner_user: Owner
) -> None:
    csrf, customer_id = _login_and_create_customer(client)

    res = client.post(
        "/api/loans",
        json={
            "customer_id": customer_id,
            "approved_amount": "10000.03",
            "advance_interest": "1000.03",
            "disbursement_date": "2026-01-01",
            "disbursement_method": "UPI",
            "activate_immediately": True,
        },
        headers={"X-CSRF-Token": csrf},
    )
    assert res.status_code == 201
    loan = res.json()
    assert loan["net_disbursement"] == "9000.00"
    assert loan["daily_installment"] == "100.00"

    sched_res = client.get(f"/api/loans/{loan['id']}/schedule")
    schedule = sched_res.json()
    assert len(schedule) == 100
    assert schedule[0]["due_amount"] == "100.00"
    assert schedule[99]["due_amount"] == "100.03"
    assert sum(Decimal(item["due_amount"]) for item in schedule) == Decimal("10000.03")
