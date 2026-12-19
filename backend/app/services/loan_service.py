from datetime import date, datetime, timedelta, timezone
from decimal import Decimal, ROUND_DOWN, ROUND_HALF_UP

from fastapi import HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.customer import Customer
from app.models.loan import Loan, LoanInstallment
from app.schemas.loan import LoanCreate, LoanResponse, LoanUpdate
from app.services.auth_service import record_audit_log

DURATION_DAYS = 100
TWO_PLACES = Decimal("0.01")


def _q(val: Decimal) -> Decimal:
    return val.quantize(TWO_PLACES, rounding=ROUND_HALF_UP)


def _generate_loan_code(db: Session) -> str:
    last_id = db.query(func.max(Loan.id)).scalar() or 0
    return f"LN-{last_id + 1:05d}"


def calculate_loan_terms(
    approved_amount: Decimal, advance_interest: Decimal, duration_days: int = DURATION_DAYS
) -> tuple[Decimal, Decimal, Decimal, Decimal]:
    """
    Returns (net_disbursement, total_repayment, base_daily_installment, final_installment).
    Distributes any rounding difference to the final installment.
    """
    approved = _q(approved_amount)
    interest = _q(advance_interest)
    net_disbursement = _q(approved - interest)
    total_repayment = approved

    base_daily = (total_repayment / Decimal(duration_days)).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
    first_n_minus_1_total = base_daily * Decimal(duration_days - 1)
    final_installment = _q(total_repayment - first_n_minus_1_total)

    return net_disbursement, total_repayment, base_daily, final_installment


def _to_loan_response(loan: Loan) -> LoanResponse:
    return LoanResponse(
        id=loan.id,
        loan_code=loan.loan_code,
        customer_id=loan.customer_id,
        customer_name=loan.customer.full_name if loan.customer else None,
        customer_code=loan.customer.customer_code if loan.customer else None,
        approved_amount=loan.approved_amount,
        advance_interest=loan.advance_interest,
        net_disbursement=loan.net_disbursement,
        total_repayment=loan.total_repayment,
        daily_installment=loan.daily_installment,
        duration_days=loan.duration_days,
        disbursement_date=loan.disbursement_date,
        first_collection_date=loan.first_collection_date,
        maturity_date=loan.maturity_date,
        disbursement_method=loan.disbursement_method,
        bank_name=loan.bank_name,
        reference_number=loan.reference_number,
        notes=loan.notes,
        disclosure_text=loan.disclosure_text,
        status=loan.status,
        activated_at=loan.activated_at,
        closed_at=loan.closed_at,
        created_at=loan.created_at,
    )


def _generate_100_installments(db: Session, loan: Loan) -> None:
    existing_count = (
        db.query(func.count(LoanInstallment.id))
        .filter(LoanInstallment.loan_id == loan.id)
        .scalar()
    )
    if existing_count and existing_count > 0:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Installments already generated for this loan",
        )

    count = max(1, int(loan.duration_days or DURATION_DAYS))
    freq = (getattr(loan, "frequency", None) or "DAILY").upper()
    step_days = 7 if freq == "WEEKLY" else 1
    total = Decimal(loan.approved_amount).quantize(Decimal("0.01"))
    base_inst = (total / Decimal(count)).quantize(Decimal("0.01"), rounding=ROUND_DOWN)
    final_inst = (total - base_inst * Decimal(count - 1)).quantize(Decimal("0.01"))

    installments: list[LoanInstallment] = []
    for i in range(1, count + 1):
        due_date = loan.first_collection_date + timedelta(days=(i - 1) * step_days)
        due_amt = final_inst if i == count else base_inst
        installments.append(
            LoanInstallment(
                loan_id=loan.id,
                installment_number=i,
                due_date=due_date,
                due_amount=due_amt,
                amount_paid=Decimal("0.00"),
                remaining_due=due_amt,
                status="PENDING",
            )
        )
    db.add_all(installments)


def create_loan(
    db: Session,
    payload: LoanCreate,
    *,
    owner_id: int,
    client_ip: str | None = None,
) -> LoanResponse:
    customer = db.query(Customer).filter(Customer.id == payload.customer_id).first()
    if not customer:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Customer not found")
    if not customer.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot create a loan for an inactive customer",
        )

    net_disbursement, total_repayment, base_daily, _ = calculate_loan_terms(
        payload.approved_amount, payload.advance_interest
    )

    first_date: date = payload.first_collection_date or (
        payload.disbursement_date + timedelta(days=1)
    )
    maturity_date: date = first_date + timedelta(days=DURATION_DAYS - 1)

    loan = Loan(
        loan_code=_generate_loan_code(db),
        customer_id=customer.id,
        approved_amount=_q(payload.approved_amount),
        advance_interest=_q(payload.advance_interest),
        net_disbursement=net_disbursement,
        total_repayment=total_repayment,
        daily_installment=base_daily,
        duration_days=DURATION_DAYS,
        disbursement_date=payload.disbursement_date,
        first_collection_date=first_date,
        maturity_date=maturity_date,
        disbursement_method=payload.disbursement_method.strip(),
        bank_name=payload.bank_name.strip() if payload.bank_name else None,
        reference_number=payload.reference_number.strip() if payload.reference_number else None,
        notes=payload.notes.strip() if payload.notes else None,
        disclosure_text=payload.disclosure_text.strip() if payload.disclosure_text else None,
        status="DRAFT",
    )
    db.add(loan)
    db.flush()

    loan.status = "ACTIVE"
    loan.activated_at = datetime.now(timezone.utc)
    _generate_100_installments(db, loan)

    record_audit_log(
        db,
        owner_id=owner_id,
        action="LOAN_CREATED_AND_ACTIVATED",
        entity_type="loan",
        entity_id=str(loan.id),
        details=f"Loan {loan.loan_code} for {customer.customer_code}: approved={loan.approved_amount}, advance_interest={loan.advance_interest}",
        ip_address=client_ip,
    )
    db.commit()
    db.refresh(loan)
    return _to_loan_response(loan)


def activate_loan(
    db: Session,
    loan_id: int,
    *,
    owner_id: int,
    client_ip: str | None = None,
) -> LoanResponse:
    loan = db.query(Loan).filter(Loan.id == loan_id).first()
    if not loan:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Loan not found")
    if loan.status != "DRAFT":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Loan is already {loan.status} and cannot be activated again",
        )

    loan.status = "ACTIVE"
    loan.activated_at = datetime.now(timezone.utc)
    _generate_100_installments(db, loan)

    record_audit_log(
        db,
        owner_id=owner_id,
        action="LOAN_ACTIVATED",
        entity_type="loan",
        entity_id=str(loan.id),
        details=f"Activated loan {loan.loan_code} with 100 daily installments",
        ip_address=client_ip,
    )
    db.commit()
    db.refresh(loan)
    return _to_loan_response(loan)


def list_loans(
    db: Session,
    *,
    status_filter: str | None = None,
    customer_id: int | None = None,
    skip: int = 0,
    limit: int = 50,
) -> tuple[list[LoanResponse], int]:
    query = db.query(Loan)
    if status_filter:
        query = query.filter(Loan.status == status_filter.upper())
    if customer_id:
        query = query.filter(Loan.customer_id == customer_id)

    total = query.count()
    rows = query.order_by(Loan.id.desc()).offset(skip).limit(limit).all()
    return [_to_loan_response(r) for r in rows], total


def get_loan_detail(db: Session, loan_id: int) -> LoanResponse:
    loan = db.query(Loan).filter(Loan.id == loan_id).first()
    if not loan:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Loan not found")
    return _to_loan_response(loan)


def get_loan_schedule(db: Session, loan_id: int) -> list[LoanInstallment]:
    loan = db.query(Loan).filter(Loan.id == loan_id).first()
    if not loan:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Loan not found")
    return (
        db.query(LoanInstallment)
        .filter(LoanInstallment.loan_id == loan.id)
        .order_by(LoanInstallment.installment_number.asc())
        .all()
    )


def update_loan_dates(
    db: Session,
    loan_id: int,
    payload: LoanUpdate,
    *,
    owner_id: int,
    client_ip: str | None = None,
) -> LoanResponse:
    loan = db.query(Loan).filter(Loan.id == loan_id).first()
    if not loan:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Loan not found")

    if payload.disbursement_date:
        loan.disbursement_date = payload.disbursement_date
    if payload.first_collection_date:
        loan.first_collection_date = payload.first_collection_date
    elif payload.disbursement_date:
        loan.first_collection_date = payload.disbursement_date + timedelta(days=1)

    if payload.approved_amount is not None:
        loan.approved_amount = _q(payload.approved_amount)
        loan.total_repayment = loan.approved_amount
    if payload.advance_interest is not None:
        loan.advance_interest = _q(payload.advance_interest)
    loan.net_disbursement = _q(loan.approved_amount - loan.advance_interest)

    if payload.duration_days is not None:
        loan.duration_days = payload.duration_days
    if payload.frequency is not None:
        loan.frequency = payload.frequency

    step_days = 7 if (getattr(loan, "frequency", None) or "DAILY").upper() == "WEEKLY" else 1
    count = max(1, int(loan.duration_days or DURATION_DAYS))
    loan.daily_installment = (loan.approved_amount / Decimal(count)).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)

    if loan.first_collection_date < loan.disbursement_date:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="First collection date cannot be before disbursement date",
        )

    loan.maturity_date = loan.first_collection_date + timedelta(days=(count - 1) * step_days)

    installments = (
        db.query(LoanInstallment)
        .filter(LoanInstallment.loan_id == loan.id)
        .order_by(LoanInstallment.installment_number.asc())
        .all()
    )
    total = Decimal(loan.approved_amount).quantize(TWO_PLACES)
    base_inst = (total / Decimal(count)).quantize(TWO_PLACES, rounding=ROUND_DOWN)
    final_inst = (total - base_inst * Decimal(count - 1)).quantize(TWO_PLACES)

    for inst in installments:
        if inst.installment_number > count and inst.amount_paid == 0:
            db.delete(inst)
        else:
            inst.due_date = loan.first_collection_date + timedelta(days=(inst.installment_number - 1) * step_days)
            if inst.amount_paid == 0 and inst.status != "SKIPPED":
                due_amt = final_inst if inst.installment_number == count else base_inst
                inst.due_amount = due_amt
                inst.remaining_due = due_amt

    existing_nums = {inst.installment_number for inst in installments if inst.installment_number <= count}
    for i in range(1, count + 1):
        if i not in existing_nums:
            due_amt = final_inst if i == count else base_inst
            db.add(
                LoanInstallment(
                    loan_id=loan.id,
                    installment_number=i,
                    due_date=loan.first_collection_date + timedelta(days=(i - 1) * step_days),
                    due_amount=due_amt,
                    amount_paid=Decimal("0.00"),
                    remaining_due=due_amt,
                    status="PENDING",
                )
            )

    record_audit_log(
        db,
        owner_id=owner_id,
        action="LOAN_DATES_UPDATED",
        entity_type="loan",
        entity_id=str(loan.id),
        details=f"Updated dates for {loan.loan_code}: disb={loan.disbursement_date}, first_col={loan.first_collection_date}",
        ip_address=client_ip,
    )
    db.commit()
    db.refresh(loan)
    return _to_loan_response(loan)
