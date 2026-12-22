from datetime import date, datetime, timedelta
from decimal import Decimal, ROUND_HALF_UP
from zoneinfo import ZoneInfo

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.customer import Customer
from app.models.loan import Loan, LoanInstallment
from app.models.payment import Payment
from app.schemas.report import (
    CollectionMethodSummary,
    CollectionReportResponse,
    CollectionReportRow,
    DashboardResponse,
    OutstandingReportRow,
    TrendPoint,
)

TWO_PLACES = Decimal("0.01")


def _q(val: Decimal | int | float) -> Decimal:
    return Decimal(val).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)


def _business_today() -> date:
    settings = get_settings()
    return datetime.now(ZoneInfo(settings.BUSINESS_TIMEZONE)).date()


def get_dashboard_data(db: Session, owner_id: int | None = None) -> DashboardResponse:
    today = _business_today()
    cust_filter = [Customer.is_active.is_(True)]
    if owner_id is not None:
        cust_filter.append(Customer.owner_id == owner_id)
    cust_ids_sub = db.query(Customer.id).filter(*cust_filter).subquery()
    loan_owner_filter = [Loan.customer_id.in_(cust_ids_sub)]

    total_customers = db.query(func.count(Customer.id)).filter(*cust_filter).scalar() or 0
    active_loans = db.query(func.count(Loan.id)).filter(Loan.status == "ACTIVE", *loan_owner_filter).scalar() or 0
    closed_loans = db.query(func.count(Loan.id)).filter(Loan.status == "CLOSED", *loan_owner_filter).scalar() or 0

    loan_totals = (
        db.query(
            func.coalesce(func.sum(Loan.approved_amount), Decimal("0.00")),
            func.coalesce(func.sum(Loan.net_disbursement), Decimal("0.00")),
            func.coalesce(func.sum(Loan.advance_interest), Decimal("0.00")),
        )
        .filter(Loan.status.in_(["ACTIVE", "CLOSED"]), *loan_owner_filter)
        .first()
    )
    total_approved = _q(loan_totals[0])
    total_net_disbursed = _q(loan_totals[1])
    total_advance_interest = _q(loan_totals[2])

    pay_owner_filter = [Payment.loan_id.in_(db.query(Loan.id).filter(*loan_owner_filter))]

    total_collections = _q(
        db.query(func.coalesce(func.sum(Payment.amount), Decimal("0.00")))
        .filter(Payment.is_reversed.is_(False), *pay_owner_filter)
        .scalar()
    )

    total_outstanding = _q(
        db.query(func.coalesce(func.sum(LoanInstallment.remaining_due), Decimal("0.00")))
        .join(Loan, LoanInstallment.loan_id == Loan.id)
        .filter(Loan.status == "ACTIVE", *loan_owner_filter)
        .scalar()
    )

    today_scheduled = _q(
        db.query(func.coalesce(func.sum(LoanInstallment.due_amount), Decimal("0.00")))
        .join(Loan, LoanInstallment.loan_id == Loan.id)
        .filter(Loan.status == "ACTIVE", LoanInstallment.due_date == today, *loan_owner_filter)
        .scalar()
    )

    today_actual = _q(
        db.query(func.coalesce(func.sum(Payment.amount), Decimal("0.00")))
        .filter(Payment.payment_date == today, Payment.is_reversed.is_(False), *pay_owner_filter)
        .scalar()
    )

    today_pending = _q(
        db.query(func.coalesce(func.sum(LoanInstallment.remaining_due), Decimal("0.00")))
        .join(Loan, LoanInstallment.loan_id == Loan.id)
        .filter(Loan.status == "ACTIVE", LoanInstallment.due_date == today, *loan_owner_filter)
        .scalar()
    )

    total_overdue = _q(
        db.query(func.coalesce(func.sum(LoanInstallment.remaining_due), Decimal("0.00")))
        .join(Loan, LoanInstallment.loan_id == Loan.id)
        .filter(
            Loan.status == "ACTIVE",
            LoanInstallment.due_date < today,
            LoanInstallment.remaining_due > 0,
            *loan_owner_filter,
        )
        .scalar()
    )

    # Daily trend (last 14 days)
    daily_trend: list[TrendPoint] = []
    for offset in range(13, -1, -1):
        d = today - timedelta(days=offset)
        amt = _q(
            db.query(func.coalesce(func.sum(Payment.amount), Decimal("0.00")))
            .filter(Payment.payment_date == d, Payment.is_reversed.is_(False), *pay_owner_filter)
            .scalar()
        )
        daily_trend.append(TrendPoint(label=d.strftime("%d %b"), amount=amt))

    # Monthly trend (last 6 months)
    monthly_trend: list[TrendPoint] = []
    for m_offset in range(5, -1, -1):
        month_start = (today.replace(day=1) - timedelta(days=m_offset * 28)).replace(day=1)
        next_month = (month_start + timedelta(days=32)).replace(day=1)
        amt = _q(
            db.query(func.coalesce(func.sum(Payment.amount), Decimal("0.00")))
            .filter(
                Payment.payment_date >= month_start,
                Payment.payment_date < next_month,
                Payment.is_reversed.is_(False),
                *pay_owner_filter,
            )
            .scalar()
        )
        monthly_trend.append(TrendPoint(label=month_start.strftime("%b %Y"), amount=amt))

    return DashboardResponse(
        total_customers=total_customers,
        active_loans=active_loans,
        closed_loans=closed_loans,
        total_approved_value=total_approved,
        total_net_disbursement=total_net_disbursed,
        total_advance_interest=total_advance_interest,
        total_collections=total_collections,
        total_outstanding=total_outstanding,
        today_scheduled_collection=today_scheduled,
        today_actual_collection=today_actual,
        today_pending_collection=today_pending,
        total_overdue_amount=total_overdue,
        daily_trend=daily_trend,
        monthly_trend=monthly_trend,
    )


def get_collection_report(
    db: Session,
    start_date: date | None = None,
    end_date: date | None = None,
    customer_id: int | None = None,
    owner_id: int | None = None,
) -> CollectionReportResponse:
    today = _business_today()
    query = (
        db.query(Payment, Loan, Customer)
        .join(Loan, Payment.loan_id == Loan.id)
        .join(Customer, Payment.customer_id == Customer.id)
        .filter(Payment.is_reversed.is_(False), Customer.is_active.is_(True))
    )
    if start_date:
        query = query.filter(Payment.payment_date >= start_date)
    if end_date:
        query = query.filter(Payment.payment_date <= end_date)
    if customer_id:
        query = query.filter(Payment.customer_id == customer_id)
    if owner_id is not None:
        query = query.filter(Customer.owner_id == owner_id)

    payments = query.order_by(Payment.payment_date.asc(), Payment.id.asc()).all()
    s_date = start_date or (payments[0][0].payment_date if payments else today)
    e_date = end_date or (payments[-1][0].payment_date if payments else today)

    method_totals: dict[str, tuple[int, Decimal]] = {}
    rows: list[CollectionReportRow] = []
    total_collected = Decimal("0.00")

    for p, loan, cust in payments:
        amt = _q(p.amount)
        total_collected = _q(total_collected + amt)
        cnt, m_sum = method_totals.get(p.payment_method, (0, Decimal("0.00")))
        method_totals[p.payment_method] = (cnt + 1, _q(m_sum + amt))

        rows.append(
            CollectionReportRow(
                receipt_number=p.receipt_number,
                payment_date=p.payment_date,
                customer_code=cust.customer_code,
                customer_name=cust.full_name,
                loan_code=loan.loan_code,
                payment_method=p.payment_method,
                amount=amt,
                reference_number=p.reference_number,
            )
        )

    method_summary = [
        CollectionMethodSummary(payment_method=m, count=c, total_amount=s)
        for m, (c, s) in sorted(method_totals.items())
    ]

    return CollectionReportResponse(
        start_date=s_date,
        end_date=e_date,
        total_collected=total_collected,
        method_summary=method_summary,
        rows=rows,
    )


def get_outstanding_report(db: Session) -> list[OutstandingReportRow]:
    loans = (
        db.query(Loan, Customer)
        .join(Customer, Loan.customer_id == Customer.id)
        .filter(Loan.status == "ACTIVE")
        .order_by(Loan.id.desc())
        .all()
    )

    rows: list[OutstandingReportRow] = []
    for loan, cust in loans:
        collected = _q(
            db.query(func.coalesce(func.sum(Payment.amount), Decimal("0.00")))
            .filter(Payment.loan_id == loan.id, Payment.is_reversed.is_(False))
            .scalar()
        )
        outstanding = _q(max(Decimal("0.00"), Decimal(loan.total_repayment) - collected))
        rows.append(
            OutstandingReportRow(
                loan_id=loan.id,
                loan_code=loan.loan_code,
                customer_id=cust.id,
                customer_code=cust.customer_code,
                customer_name=cust.full_name,
                mobile_number=cust.mobile_number,
                approved_amount=_q(loan.approved_amount),
                net_disbursement=_q(loan.net_disbursement),
                total_collected=collected,
                outstanding_balance=outstanding,
                maturity_date=loan.maturity_date,
                status=loan.status,
            )
        )
    return rows
