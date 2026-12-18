from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.models.owner import Owner


def _setup_active_loan(client: TestClient) -> tuple[str, int]:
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
            "full_name": "Kiran Kirana",
            "mobile_number": "9123456780",
            "address": "10 Main Bazaar",
            "city": "Jaipur",
        },
        headers={"X-CSRF-Token": csrf},
    )
    assert cust_res.status_code == 201
    customer_id = cust_res.json()["id"]

    loan_res = client.post(
        "/api/loans",
        json={
            "customer_id": customer_id,
            "approved_amount": "100000.00",
            "advance_interest": "12000.00",
            "disbursement_date": "2026-01-01",
            "first_collection_date": "2026-01-02",
            "disbursement_method": "Cash",
            "activate_immediately": True,
        },
        headers={"X-CSRF-Token": csrf},
    )
    assert loan_res.status_code == 201
    return csrf, loan_res.json()["id"]


def test_partial_missed_catchup_and_overdue_allocation(
    client: TestClient, owner_user: Owner
) -> None:
    csrf, loan_id = _setup_active_loan(client)

    # Day 1 (2026-01-02): Pay 1000
    p1 = client.post(
        f"/api/loans/{loan_id}/payments",
        json={"amount": "1000.00", "payment_date": "2026-01-02", "payment_method": "Cash"},
        headers={"X-CSRF-Token": csrf, "Idempotency-Key": "pay-day1"},
    )
    assert p1.status_code == 201

    # Duplicate idempotency key returns same payment without double-charging
    p1_dup = client.post(
        f"/api/loans/{loan_id}/payments",
        json={"amount": "1000.00", "payment_date": "2026-01-02", "payment_method": "Cash"},
        headers={"X-CSRF-Token": csrf, "Idempotency-Key": "pay-day1"},
    )
    assert p1_dup.status_code == 201
    assert p1_dup.json()["id"] == p1.json()["id"]

    # Day 2 (2026-01-03): Partial pay 500
    p2 = client.post(
        f"/api/loans/{loan_id}/payments",
        json={"amount": "500.00", "payment_date": "2026-01-03", "payment_method": "UPI"},
        headers={"X-CSRF-Token": csrf},
    )
    assert p2.status_code == 201

    # Check overdue as of Day 4 (2026-01-05): Day 2 has 500 remaining, Day 3 has 1000 remaining -> 1500
    overdue_res = client.get("/api/overdue", params={"as_of_date": "2026-01-05"})
    assert overdue_res.status_code == 200
    overdue_list = overdue_res.json()
    assert len(overdue_list) == 1
    assert overdue_list[0]["overdue_amount"] == "1500.00"
    assert overdue_list[0]["oldest_unpaid_installment_number"] == 2
    assert overdue_list[0]["overdue_days"] == 2

    # Day 4 (2026-01-05): Catch-up pay 2000 -> 500 to Inst #2, 1000 to Inst #3, 500 to Inst #4
    p3 = client.post(
        f"/api/loans/{loan_id}/payments",
        json={"amount": "2000.00", "payment_date": "2026-01-05", "payment_method": "Bank Transfer"},
        headers={"X-CSRF-Token": csrf},
    )
    assert p3.status_code == 201
    allocs = p3.json()["allocations"]
    assert [(a["installment_number"], a["allocated_amount"]) for a in allocs] == [
        (2, "500.00"),
        (3, "1000.00"),
        (4, "500.00"),
    ]


def test_overpayment_rejected_and_reversal_and_closure(
    client: TestClient, owner_user: Owner
) -> None:
    csrf, loan_id = _setup_active_loan(client)

    # Overpayment > 100000 rejected
    over = client.post(
        f"/api/loans/{loan_id}/payments",
        json={"amount": "100001.00", "payment_date": "2026-01-02", "payment_method": "Cash"},
        headers={"X-CSRF-Token": csrf},
    )
    assert over.status_code == 400

    # Full payoff closes loan
    full = client.post(
        f"/api/loans/{loan_id}/payments",
        json={"amount": "100000.00", "payment_date": "2026-01-02", "payment_method": "Bank Transfer"},
        headers={"X-CSRF-Token": csrf},
    )
    assert full.status_code == 201
    assert full.json()["outstanding_after_payment"] == "0.00"

    loan_detail = client.get(f"/api/loans/{loan_id}").json()
    assert loan_detail["status"] == "CLOSED"

    # Reverse payment reopens loan
    rev = client.post(
        f"/api/payments/{full.json()['id']}/reverse",
        json={"reason": "Cheque bounced"},
        headers={"X-CSRF-Token": csrf},
    )
    assert rev.status_code == 200
    assert rev.json()["is_reversed"] is True

    reopened = client.get(f"/api/loans/{loan_id}").json()
    assert reopened["status"] == "ACTIVE"
