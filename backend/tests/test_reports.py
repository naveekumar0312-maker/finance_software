from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.models.owner import Owner


def test_dashboard_and_reports_match_ledger_and_export(
    client: TestClient, owner_user: Owner
) -> None:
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
            "full_name": "Meena Textiles",
            "mobile_number": "9811223344",
            "address": "22 Cloth Market",
            "city": "Surat",
        },
        headers={"X-CSRF-Token": csrf},
    )
    customer_id = cust_res.json()["id"]

    loan_res = client.post(
        "/api/loans",
        json={
            "customer_id": customer_id,
            "approved_amount": "100000.00",
            "advance_interest": "12000.00",
            "disbursement_date": "2026-01-01",
            "first_collection_date": "2026-01-02",
            "disbursement_method": "Bank Transfer",
            "activate_immediately": True,
        },
        headers={"X-CSRF-Token": csrf},
    )
    loan_id = loan_res.json()["id"]

    client.post(
        f"/api/loans/{loan_id}/payments",
        json={"amount": "1500.00", "payment_date": "2026-01-02", "payment_method": "UPI"},
        headers={"X-CSRF-Token": csrf},
    )

    dash = client.get("/api/reports/dashboard")
    assert dash.status_code == 200
    d = dash.json()
    assert d["total_approved_value"] == "100000.00"
    assert d["total_net_disbursement"] == "88000.00"
    assert d["total_advance_interest"] == "12000.00"
    assert d["total_collections"] == "1500.00"
    assert d["total_outstanding"] == "98500.00"

    col_rep = client.get(
        "/api/reports/collections",
        params={"start_date": "2026-01-01", "end_date": "2026-01-31"},
    )
    assert col_rep.status_code == 200
    assert col_rep.json()["total_collected"] == "1500.00"

    xlsx_res = client.get(
        "/api/reports/export",
        params={"report_type": "outstanding", "format": "xlsx"},
    )
    assert xlsx_res.status_code == 200
    assert "spreadsheetml" in xlsx_res.headers["content-type"]

    pdf_res = client.get(
        "/api/reports/export",
        params={"report_type": "outstanding", "format": "pdf"},
    )
    assert pdf_res.status_code == 200
    assert pdf_res.headers["content-type"] == "application/pdf"
    assert pdf_res.content[:4] == b"%PDF"
