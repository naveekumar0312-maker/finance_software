from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.api.deps import get_current_owner
from app.db.session import get_db
from app.models.owner import Owner
from app.reports.exporter import export_table_to_excel, export_table_to_pdf
from app.schemas.payment import OverdueCustomerRow
from app.schemas.report import (
    CollectionReportResponse,
    DashboardResponse,
    OutstandingReportRow,
)
from app.services.payment_service import get_overdue_customers
from app.services.report_service import (
    get_collection_report,
    get_dashboard_data,
    get_outstanding_report,
)

router = APIRouter(prefix="/api/reports", tags=["Reports"])


@router.get("/dashboard", response_model=DashboardResponse)
def get_dashboard(
    owner: Owner = Depends(get_current_owner),
    db: Session = Depends(get_db),
) -> DashboardResponse:
    scope_owner_id = None if owner.role == "SUPER_ADMIN" else owner.id
    return get_dashboard_data(db, owner_id=scope_owner_id)


@router.get("/collections", response_model=CollectionReportResponse)
def get_collections(
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    customer_id: int | None = Query(default=None),
    lang: str = Query(default="en"),
    owner: Owner = Depends(get_current_owner),
    db: Session = Depends(get_db),
) -> CollectionReportResponse:
    scope_owner_id = None if owner.role == "SUPER_ADMIN" else owner.id
    return get_collection_report(
        db, start_date=start_date, end_date=end_date, customer_id=customer_id, owner_id=scope_owner_id
    )


@router.get("/overdue", response_model=list[OverdueCustomerRow])
def get_overdue_report(
    as_of_date: date | None = Query(default=None),
    _owner: Owner = Depends(get_current_owner),
    db: Session = Depends(get_db),
) -> list[OverdueCustomerRow]:
    return get_overdue_customers(db, as_of_date=as_of_date)


@router.get("/outstanding", response_model=list[OutstandingReportRow])
def get_outstanding(
    _owner: Owner = Depends(get_current_owner),
    db: Session = Depends(get_db),
) -> list[OutstandingReportRow]:
    return get_outstanding_report(db)


@router.get("/export")
def export_report(
    report_type: str = Query(..., pattern="^(collections|outstanding|overdue)$"),
    export_format: str = Query(..., alias="format", pattern="^(xlsx|pdf)$"),
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    customer_id: int | None = Query(default=None),
    lang: str = Query(default="en"),
    owner: Owner = Depends(get_current_owner),
    db: Session = Depends(get_db),
) -> StreamingResponse:
    summary_cards: list[tuple[str, str]] | None = None

    if report_type == "collections":
        scope_owner_id = None if owner.role == "SUPER_ADMIN" else owner.id
        rep = get_collection_report(
            db, start_date=start_date, end_date=end_date, customer_id=customer_id, owner_id=scope_owner_id
        )
        title = f"Collection Report ({rep.start_date} to {rep.end_date})"
        headers = ["Receipt", "Date", "Customer ID", "Customer", "Loan ID", "Method", "Amount"]
        rows = [
            [
                r.receipt_number,
                r.payment_date.isoformat(),
                r.customer_code,
                r.customer_name,
                r.loan_code,
                r.payment_method,
                str(r.amount),
            ]
            for r in rep.rows
        ]
        if customer_id:
            from decimal import Decimal
            from app.models.customer import Customer
            from app.models.loan import Loan
            from app.models.payment import Payment
            from sqlalchemy import func

            cust = db.query(Customer).filter(Customer.id == customer_id).first()
            loan = (
                db.query(Loan)
                .filter(Loan.customer_id == customer_id)
                .order_by(Loan.id.desc())
                .first()
            )
            if cust and loan:
                paid = (
                    db.query(func.coalesce(func.sum(Payment.amount), Decimal("0.00")))
                    .filter(Payment.loan_id == loan.id, Payment.is_reversed.is_(False))
                    .scalar()
                )
                remaining = max(Decimal("0.00"), Decimal(loan.total_repayment) - Decimal(paid))
                weekly_amt = Decimal(loan.daily_installment) * Decimal("7")
                is_ta = lang == "ta"
                title = (
                    f"வாடிக்கையாளர் அறிக்கை — {cust.full_name} ({cust.customer_code})"
                    if is_ta
                    else f"Customer Statement — {cust.full_name} ({cust.customer_code})"
                )
                headers = []
                rows = []
                summary_cards = [
                    ("வாடிக்கையாளர் பெயர்" if is_ta else "Customer Name", f"{cust.full_name} ({cust.customer_code})"),
                    ("கைபேசி எண்" if is_ta else "Mobile Number", cust.mobile_number),
                    ("முகவரி" if is_ta else "Address", f"{cust.address}, {cust.city}"),
                    ("குடும்ப விவரம்" if is_ta else "Family Details", cust.family_details or "-"),
                    ("கடன் தொகை" if is_ta else "Loan Amount", f"Rs. {loan.approved_amount:,.2f}"),
                    ("பிடித்த வட்டி" if is_ta else "Interest Taken", f"Rs. {loan.advance_interest:,.2f}"),
                    ("நிகர வழங்கல்" if is_ta else "Net Disbursed", f"Rs. {loan.net_disbursement:,.2f}"),
                    ("வழங்கிய தேதி" if is_ta else "Disbursement Date", loan.disbursement_date.strftime("%d %b %Y")),
                    ("வசூல் தொடக்க தேதி" if is_ta else "Collection Start Date", loan.first_collection_date.strftime("%d %b %Y")),
                    (f"முடிவு தேதி ({loan.duration_days}-வது நாள்)" if is_ta else f"End Date ({loan.duration_days}th Day)", loan.maturity_date.strftime("%d %b %Y")),
                    ("தினசரி தவணை" if is_ta else "Daily Installment", f"Rs. {loan.daily_installment:,.2f}"),
                    ("மொத்த செலுத்தியது" if is_ta else "Total Paid", f"Rs. {Decimal(paid):,.2f}"),
                    ("மீதி நிலுவை" if is_ta else "Remaining Balance", f"Rs. {remaining:,.2f}"),
                ]
    elif report_type == "outstanding":
        data = get_outstanding_report(db)
        title = "Customer Outstanding Report"
        headers = ["Loan ID", "Customer", "Mobile", "Approved", "Net Disbursed", "Collected", "Outstanding"]
        rows = [
            [
                r.loan_code,
                r.customer_name,
                r.mobile_number,
                str(r.approved_amount),
                str(r.net_disbursement),
                str(r.total_collected),
                str(r.outstanding_balance),
            ]
            for r in data
        ]
    elif report_type == "overdue":
        data = get_overdue_customers(db)
        title = "Overdue Report"
        headers = ["Loan ID", "Customer", "Mobile", "Overdue Amt", "Oldest Due", "Days Overdue", "Outstanding"]
        rows = [
            [
                r.loan_code,
                r.customer_name,
                r.mobile_number,
                str(r.overdue_amount),
                r.oldest_unpaid_due_date.isoformat(),
                str(r.overdue_days),
                str(r.total_outstanding),
            ]
            for r in data
        ]
    else:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Unsupported report type")

    if export_format == "xlsx":
        buf = export_table_to_excel(title, headers, rows)
        media = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        ext = "xlsx"
    else:
        buf = export_table_to_pdf(title, headers, rows, summary_cards=summary_cards, lang=lang)
        media = "application/pdf"
        ext = "pdf"

    return StreamingResponse(
        buf,
        media_type=media,
        headers={"Content-Disposition": f'attachment; filename="{report_type}_report.{ext}"'},
    )
