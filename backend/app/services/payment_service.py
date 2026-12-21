from datetime import date, datetime, timezone
from decimal import Decimal, ROUND_HALF_UP
from zoneinfo import ZoneInfo

from fastapi import HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.customer import Customer
from app.models.loan import Loan, LoanInstallment
from app.models.payment import Payment, PaymentAllocation, PaymentReversal
from app.schemas.payment import (
    DailyCollectionRow,
    DailyCollectionSummary,
    OverdueCustomerRow,
    PaymentAllocationResponse,
    PaymentCreate,
    PaymentResponse,
)
from app.services.auth_service import record_audit_log

TWO_PLACES = Decimal("0.01")


def _q(val: Decimal) -> Decimal:
    return val.quantize(TWO_PLACES, rounding=ROUND_HALF_UP)


def _business_today() -> date:
    settings = get_settings()
    return datetime.now(ZoneInfo(settings.BUSINESS_TIMEZONE)).date()


def _generate_receipt_number(db: Session, payment_date: date) -> str:
    last_id = db.query(func.max(Payment.id)).scalar() or 0
    return f"RCPT-{payment_date.strftime('%Y%m%d')}-{last_id + 1:05d}"


def _to_payment_response(db: Session, payment: Payment) -> PaymentResponse:
    alloc_rows = (
        db.query(PaymentAllocation, LoanInstallment)
        .join(LoanInstallment, PaymentAllocation.installment_id == LoanInstallment.id)
        .filter(PaymentAllocation.payment_id == payment.id)
        .order_by(LoanInstallment.installment_number.asc())
        .all()
    )
    allocations = [
        PaymentAllocationResponse(
            installment_id=inst.id,
            installment_number=inst.installment_number,
            due_date=inst.due_date,
            allocated_amount=alloc.allocated_amount,
        )
        for alloc, inst in alloc_rows
    ]
    return PaymentResponse(
        id=payment.id,
        receipt_number=payment.receipt_number,
        loan_id=payment.loan_id,
        customer_id=payment.customer_id,
        payment_date=payment.payment_date,
        amount=payment.amount,
        payment_method=payment.payment_method,
        reference_number=payment.reference_number,
        notes=payment.notes,
        is_reversed=payment.is_reversed,
        outstanding_after_payment=payment.outstanding_after_payment,
        recorded_at=payment.recorded_at,
        allocations=allocations,
    )


def record_payment(
    db: Session,
    loan_id: int,
    payload: PaymentCreate,
    *,
    owner_id: int,
    idempotency_key: str | None = None,
    client_ip: str | None = None,
) -> PaymentResponse:
    effective_idem_key = idempotency_key or payload.idempotency_key
    if effective_idem_key:
        existing = (
            db.query(Payment)
            .filter(Payment.idempotency_key == effective_idem_key)
            .first()
        )
        if existing:
            return _to_payment_response(db, existing)

    loan = db.query(Loan).filter(Loan.id == loan_id).first()
    if not loan:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Loan not found")
    if loan.status != "ACTIVE":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot record payment for loan with status {loan.status}",
        )

    pay_amount = _q(payload.amount)
    pay_date = payload.payment_date or _business_today()

    unpaid_installments = (
        db.query(LoanInstallment)
        .filter(LoanInstallment.loan_id == loan.id, LoanInstallment.remaining_due > 0)
        .order_by(LoanInstallment.installment_number.asc())
        .all()
    )
    total_remaining = _q(sum((inst.remaining_due for inst in unpaid_installments), Decimal("0.00")))

    if pay_amount > total_remaining:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Payment amount ({pay_amount}) exceeds remaining loan balance ({total_remaining})",
        )

    outstanding_after = _q(total_remaining - pay_amount)

    payment = Payment(
        receipt_number=_generate_receipt_number(db, pay_date),
        loan_id=loan.id,
        customer_id=loan.customer_id,
        payment_date=pay_date,
        amount=pay_amount,
        payment_method=payload.payment_method,
        reference_number=payload.reference_number.strip() if payload.reference_number else None,
        notes=payload.notes.strip() if payload.notes else None,
        idempotency_key=effective_idem_key,
        is_reversed=False,
        outstanding_after_payment=outstanding_after,
    )
    db.add(payment)
    db.flush()

    # Same-day direct allocation (no FIFO spill-over to future dates)
    now_utc = datetime.now(timezone.utc)
    target_inst = (
        db.query(LoanInstallment)
        .filter(LoanInstallment.loan_id == loan.id, LoanInstallment.due_date == pay_date)
        .first()
    )
    if target_inst:
        target_inst.amount_paid = _q(Decimal(target_inst.amount_paid) + pay_amount)
        target_inst.remaining_due = _q(
            max(Decimal("0.00"), Decimal(target_inst.due_amount) - Decimal(target_inst.amount_paid))
        )
        if target_inst.remaining_due == Decimal("0.00"):
            target_inst.status = "PAID"
            target_inst.paid_at = now_utc
        else:
            target_inst.status = "PARTIAL"
        db.add(
            PaymentAllocation(
                payment_id=payment.id,
                installment_id=target_inst.id,
                allocated_amount=pay_amount,
            )
        )
    elif unpaid_installments:
        inst = unpaid_installments[0]
        inst.amount_paid = _q(Decimal(inst.amount_paid) + pay_amount)
        inst.remaining_due = _q(max(Decimal("0.00"), Decimal(inst.remaining_due) - pay_amount))
        if inst.remaining_due == Decimal("0.00"):
            inst.status = "PAID"
            inst.paid_at = now_utc
        else:
            inst.status = "PARTIAL"
        db.add(
            PaymentAllocation(
                payment_id=payment.id,
                installment_id=inst.id,
                allocated_amount=pay_amount,
            )
        )

    if outstanding_after == Decimal("0.00"):
        loan.status = "CLOSED"
        loan.closed_at = now_utc

    record_audit_log(
        db,
        owner_id=owner_id,
        action="PAYMENT_RECORDED",
        entity_type="payment",
        entity_id=str(payment.id),
        details=f"Receipt {payment.receipt_number} for loan {loan.loan_code}: amount={pay_amount}, method={payment.payment_method}",
        ip_address=client_ip,
    )
    db.commit()
    db.refresh(payment)
    return _to_payment_response(db, payment)


def unpay_installment_by_date(
    db: Session,
    loan_id: int,
    due_date: date,
    *,
    owner_id: int,
    client_ip: str | None = None,
) -> list[PaymentResponse]:
    inst = (
        db.query(LoanInstallment)
        .filter(LoanInstallment.loan_id == loan_id, LoanInstallment.due_date == due_date)
        .first()
    )
    if not inst:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Installment not found for this date",
        )

    if inst.status == "SKIPPED":
        inst.status = "PENDING"
        inst.amount_paid = Decimal("0.00")
        inst.remaining_due = inst.due_amount
        db.commit()
        return []

    allocs = (
        db.query(PaymentAllocation)
        .join(Payment, PaymentAllocation.payment_id == Payment.id)
        .filter(
            PaymentAllocation.installment_id == inst.id,
            Payment.is_reversed.is_(False),
        )
        .all()
    )
    payment_ids = list({a.payment_id for a in allocs})
    reversed_payments: list[PaymentResponse] = []
    for pid in payment_ids:
        reversed_payments.append(
            reverse_payment(
                db,
                pid,
                f"Marked unpaid for {due_date.isoformat()}",
                owner_id=owner_id,
                client_ip=client_ip,
            )
        )
    return reversed_payments


def reverse_payment(
    db: Session,
    payment_id: int,
    reason: str,
    *,
    owner_id: int,
    client_ip: str | None = None,
) -> PaymentResponse:
    payment = db.query(Payment).filter(Payment.id == payment_id).first()
    if not payment:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Payment not found")
    if payment.is_reversed:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Payment is already reversed",
        )

    allocations = (
        db.query(PaymentAllocation)
        .filter(PaymentAllocation.payment_id == payment.id)
        .all()
    )
    for alloc in allocations:
        inst = db.query(LoanInstallment).filter(LoanInstallment.id == alloc.installment_id).first()
        if inst:
            inst.amount_paid = _q(Decimal(inst.amount_paid) - Decimal(alloc.allocated_amount))
            inst.remaining_due = _q(Decimal(inst.remaining_due) + Decimal(alloc.allocated_amount))
            if inst.amount_paid <= Decimal("0.00"):
                inst.amount_paid = Decimal("0.00")
                inst.status = "PENDING"
                inst.paid_at = None
            else:
                inst.status = "PARTIAL"
                inst.paid_at = None

    payment.is_reversed = True
    db.add(
        PaymentReversal(
            payment_id=payment.id,
            reversed_by_owner_id=owner_id,
            reason=reason.strip(),
        )
    )

    loan = db.query(Loan).filter(Loan.id == payment.loan_id).first()
    if loan and loan.status == "CLOSED":
        loan.status = "ACTIVE"
        loan.closed_at = None

    record_audit_log(
        db,
        owner_id=owner_id,
        action="PAYMENT_REVERSED",
        entity_type="payment",
        entity_id=str(payment.id),
        details=f"Reversed receipt {payment.receipt_number}: {reason.strip()}",
        ip_address=client_ip,
    )
    db.commit()
    db.refresh(payment)
    return _to_payment_response(db, payment)


def unpay_installment_by_date(
    db: Session,
    loan_id: int,
    due_date: date,
    *,
    owner_id: int,
    client_ip: str | None = None,
) -> list[PaymentResponse]:
    inst = (
        db.query(LoanInstallment)
        .filter(LoanInstallment.loan_id == loan_id, LoanInstallment.due_date == due_date)
        .first()
    )
    if not inst:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Installment not found for this date",
        )

    if inst.status == "SKIPPED":
        inst.status = "PENDING"
        inst.amount_paid = Decimal("0.00")
        inst.remaining_due = inst.due_amount
        db.commit()
        return []

    allocs = (
        db.query(PaymentAllocation)
        .join(Payment, PaymentAllocation.payment_id == Payment.id)
        .filter(
            PaymentAllocation.installment_id == inst.id,
            Payment.is_reversed.is_(False),
        )
        .all()
    )
    payment_ids = list({a.payment_id for a in allocs})
    reversed_payments: list[PaymentResponse] = []
    for pid in payment_ids:
        reversed_payments.append(
            reverse_payment(
                db,
                pid,
                f"Marked unpaid for {due_date.isoformat()}",
                owner_id=owner_id,
                client_ip=client_ip,
            )
        )
    return reversed_payments


def list_loan_payments(db: Session, loan_id: int) -> list[PaymentResponse]:
    loan = db.query(Loan).filter(Loan.id == loan_id).first()
    if not loan:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Loan not found")
    payments = (
        db.query(Payment)
        .filter(Payment.loan_id == loan.id)
        .order_by(Payment.recorded_at.desc())
        .all()
    )
    return [_to_payment_response(db, p) for p in payments]


def get_daily_collection_summary(
    db: Session, target_date: date | None = None
) -> DailyCollectionSummary:
    col_date = target_date or _business_today()
    active_loans = (
        db.query(Loan, Customer)
        .join(Customer, Loan.customer_id == Customer.id)
        .filter(Loan.status == "ACTIVE")
        .order_by(Customer.full_name.asc())
        .all()
    )

    rows: list[DailyCollectionRow] = []
    total_scheduled = Decimal("0.00")
    total_prev_overdue = Decimal("0.00")
    total_collected_today = Decimal("0.00")
    pending_count = 0
    paid_count = 0

    for loan, customer in active_loans:
        prev_overdue = _q(
            Decimal(
                db.query(func.coalesce(func.sum(LoanInstallment.remaining_due), Decimal("0.00")))
                .filter(
                    LoanInstallment.loan_id == loan.id,
                    LoanInstallment.due_date < col_date,
                    LoanInstallment.remaining_due > 0,
                )
                .scalar()
            )
        )
        today_inst = (
            db.query(LoanInstallment)
            .filter(
                LoanInstallment.loan_id == loan.id,
                LoanInstallment.due_date == col_date,
            )
            .first()
        )
        current_due = _q(Decimal(today_inst.remaining_due)) if today_inst else Decimal("0.00")
        scheduled_today = _q(Decimal(today_inst.due_amount)) if today_inst else Decimal("0.00")
        total_payable = _q(prev_overdue + current_due)

        received_today = _q(
            Decimal(
                db.query(func.coalesce(func.sum(Payment.amount), Decimal("0.00")))
                .filter(
                    Payment.loan_id == loan.id,
                    Payment.payment_date == col_date,
                    Payment.is_reversed.is_(False),
                )
                .scalar()
            )
        )

        outstanding = _q(
            Decimal(
                db.query(func.coalesce(func.sum(LoanInstallment.remaining_due), Decimal("0.00")))
                .filter(LoanInstallment.loan_id == loan.id)
                .scalar()
            )
        )

        if total_payable == Decimal("0.00"):
            row_status = "PAID"
            paid_count += 1
        elif received_today > Decimal("0.00"):
            row_status = "PARTIAL"
            pending_count += 1
        elif prev_overdue > Decimal("0.00"):
            row_status = "OVERDUE"
            pending_count += 1
        else:
            row_status = "PENDING"
            pending_count += 1

        total_scheduled += scheduled_today
        total_prev_overdue += prev_overdue
        total_collected_today += received_today

        rows.append(
            DailyCollectionRow(
                customer_id=customer.id,
                customer_code=customer.customer_code,
                customer_name=customer.full_name,
                mobile_number=customer.mobile_number,
                loan_id=loan.id,
                loan_code=loan.loan_code,
                daily_installment=loan.daily_installment,
                previous_overdue=prev_overdue,
                current_due=current_due,
                total_payable=total_payable,
                amount_received_today=received_today,
                outstanding_balance=outstanding,
                status=row_status,
            )
        )

    return DailyCollectionSummary(
        collection_date=col_date,
        scheduled_collection=_q(total_scheduled),
        previous_overdue=_q(total_prev_overdue),
        total_currently_payable=_q(total_scheduled + total_prev_overdue),
        amount_collected_today=_q(total_collected_today),
        pending_customers_count=pending_count,
        paid_customers_count=paid_count,
        rows=rows,
    )


def get_overdue_customers(
    db: Session,
    *,
    as_of_date: date | None = None,
    min_days: int | None = None,
    max_days: int | None = None,
    owner_id: int | None = None,
) -> list[OverdueCustomerRow]:
    ref_date = as_of_date or _business_today()
    q = (
        db.query(Loan, Customer)
        .join(Customer, Loan.customer_id == Customer.id)
        .filter(Loan.status == "ACTIVE")
    )
    if owner_id is not None:
        q = q.filter(Customer.owner_id == owner_id)
    active_loans = q.all()

    results: list[OverdueCustomerRow] = []
    for loan, customer in active_loans:
        overdue_insts = (
            db.query(LoanInstallment)
            .filter(
                LoanInstallment.loan_id == loan.id,
                LoanInstallment.due_date < ref_date,
                LoanInstallment.remaining_due > 0,
            )
            .order_by(LoanInstallment.installment_number.asc())
            .all()
        )
        if not overdue_insts:
            continue

        oldest = overdue_insts[0]
        overdue_days = (ref_date - oldest.due_date).days
        if min_days is not None and overdue_days < min_days:
            continue
        if max_days is not None and overdue_days > max_days:
            continue

        overdue_amount = _q(sum((Decimal(i.remaining_due) for i in overdue_insts), Decimal("0.00")))
        total_outstanding = _q(
            Decimal(
                db.query(func.coalesce(func.sum(LoanInstallment.remaining_due), Decimal("0.00")))
                .filter(LoanInstallment.loan_id == loan.id)
                .scalar()
            )
        )
        last_pay = (
            db.query(func.max(Payment.payment_date))
            .filter(Payment.loan_id == loan.id, Payment.is_reversed.is_(False))
            .scalar()
        )

        results.append(
            OverdueCustomerRow(
                customer_id=customer.id,
                customer_code=customer.customer_code,
                customer_name=customer.full_name,
                mobile_number=customer.mobile_number,
                loan_id=loan.id,
                loan_code=loan.loan_code,
                overdue_amount=overdue_amount,
                oldest_unpaid_installment_number=oldest.installment_number,
                oldest_unpaid_due_date=oldest.due_date,
                overdue_days=overdue_days,
                total_outstanding=total_outstanding,
                last_payment_date=last_pay,
            )
        )

    results.sort(key=lambda r: r.overdue_days, reverse=True)
    return results
