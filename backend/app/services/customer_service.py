from datetime import datetime
from decimal import Decimal
from zoneinfo import ZoneInfo

from fastapi import HTTPException, status
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.customer import Customer
from app.models.loan import Loan, LoanInstallment
from app.models.payment import Payment
from app.schemas.customer import (
    CustomerCreate,
    CustomerLoanSummary,
    CustomerPaymentSummary,
    CustomerProfileResponse,
    CustomerUpdate,
)
from app.services.auth_service import record_audit_log


def _generate_customer_code(db: Session) -> str:
    last_id = db.query(func.max(Customer.id)).scalar() or 0
    return f"CUST-{last_id + 1:05d}"


def list_customers(
    db: Session,
    *,
    q: str | None = None,
    is_active: bool | None = None,
    deleted: bool = False,
    skip: int = 0,
    limit: int = 50,
    owner_id: int | None = None,
) -> tuple[list[Customer], int]:
    from datetime import datetime, timedelta
    cutoff = datetime.utcnow() - timedelta(days=30)
    expired = db.query(Customer).filter(Customer.deleted_at.isnot(None), Customer.deleted_at < cutoff).all()
    for exp in expired:
        permanent_delete_customer(db, exp.id, owner_id=exp.owner_id or 1)

    query = db.query(Customer)
    if deleted:
        query = query.filter(Customer.deleted_at.isnot(None))
    else:
        query = query.filter(Customer.deleted_at.is_(None))
    if owner_id is not None:
        query = query.filter(Customer.owner_id == owner_id)
    if not deleted and is_active is not None:
        query = query.filter(Customer.is_active == is_active)
    if q and q.strip():
        term = f"%{q.strip()}%"
        query = query.filter(
            or_(
                Customer.full_name.ilike(term),
                Customer.mobile_number.ilike(term),
                Customer.alternate_mobile.ilike(term),
                Customer.customer_code.ilike(term),
            )
        )
    total = query.count()
    items = query.order_by(Customer.id.desc()).offset(skip).limit(limit).all()
    return items, total


def create_customer(
    db: Session,
    payload: CustomerCreate,
    *,
    owner_id: int,
    client_ip: str | None = None,
) -> Customer:
    customer = Customer(
        owner_id=owner_id,
        customer_code=_generate_customer_code(db),
        full_name=payload.full_name.strip(),
        gender=payload.gender.strip() if payload.gender else None,
        marital_status=payload.marital_status.strip() if payload.marital_status else None,
        mobile_number=payload.mobile_number.strip(),
        alternate_mobile=payload.alternate_mobile,
        address=payload.address.strip(),
        city=payload.city.strip(),
        id_proof_type=payload.id_proof_type.strip() if payload.id_proof_type else None,
        id_proof_reference=payload.id_proof_reference.strip() if payload.id_proof_reference else None,
        requested_loan_amount=payload.requested_loan_amount,
        family_details=payload.family_details.strip() if payload.family_details else None,
        notes=payload.notes.strip() if payload.notes else None,
        is_active=True,
    )
    db.add(customer)
    db.flush()

    record_audit_log(
        db,
        owner_id=owner_id,
        action="CUSTOMER_CREATED",
        entity_type="customer",
        entity_id=str(customer.id),
        details=f"Created customer {customer.customer_code} ({customer.full_name})",
        ip_address=client_ip,
    )
    db.commit()
    db.refresh(customer)
    return customer


def delete_customer(
    db: Session,
    customer_id: int,
    *,
    owner_id: int,
    reason: str | None = None,
    client_ip: str | None = None,
) -> None:
    from datetime import datetime

    customer = get_customer_or_404(db, customer_id)
    customer.deleted_at = datetime.utcnow()
    customer.delete_reason = reason.strip() if reason and reason.strip() else "No reason provided"
    customer.is_active = False
    db.commit()
    record_audit_log(
        db,
        owner_id=owner_id,
        action="CUSTOMER_TRASHED",
        entity_type="customer",
        entity_id=str(customer_id),
        details=f"Moved customer {customer.customer_code} ({customer.full_name}) to trash. Reason: {customer.delete_reason}",
        ip_address=client_ip,
    )


def restore_customer(
    db: Session,
    customer_id: int,
    *,
    owner_id: int,
    client_ip: str | None = None,
) -> Customer:
    customer = get_customer_or_404(db, customer_id)
    customer.deleted_at = None
    customer.delete_reason = None
    customer.is_active = True
    db.commit()
    db.refresh(customer)
    record_audit_log(
        db,
        owner_id=owner_id,
        action="CUSTOMER_RESTORED",
        entity_type="customer",
        entity_id=str(customer_id),
        details=f"Restored customer {customer.customer_code} ({customer.full_name}) from trash",
        ip_address=client_ip,
    )
    return customer


def permanent_delete_customer(
    db: Session,
    customer_id: int,
    *,
    owner_id: int,
    client_ip: str | None = None,
) -> None:
    customer = get_customer_or_404(db, customer_id)
    from app.models.loan import LoanInstallment
    from app.models.payment import PaymentAllocation

    loan_ids = [r[0] for r in db.query(Loan.id).filter(Loan.customer_id == customer.id).all()]
    payment_ids = [r[0] for r in db.query(Payment.id).filter(Payment.customer_id == customer.id).all()]
    if payment_ids:
        db.query(PaymentAllocation).filter(PaymentAllocation.payment_id.in_(payment_ids)).delete(synchronize_session=False)
    db.query(Payment).filter(Payment.customer_id == customer.id).delete(synchronize_session=False)
    if loan_ids:
        db.query(LoanInstallment).filter(LoanInstallment.loan_id.in_(loan_ids)).delete(synchronize_session=False)
    db.query(Loan).filter(Loan.customer_id == customer.id).delete(synchronize_session=False)

    code = customer.customer_code
    name = customer.full_name
    db.expire_all()
    db.query(Customer).filter(Customer.id == customer_id).delete(synchronize_session=False)
    record_audit_log(
        db,
        owner_id=owner_id,
        action="CUSTOMER_DELETED",
        entity_type="customer",
        entity_id=str(customer_id),
        details=f"Deleted customer {code} ({name})",
        ip_address=client_ip,
    )
    db.commit()


def get_customer_or_404(db: Session, customer_id: int) -> Customer:
    customer = db.query(Customer).filter(Customer.id == customer_id).first()
    if not customer:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Customer not found",
        )
    return customer


def update_customer(
    db: Session,
    customer_id: int,
    payload: CustomerUpdate,
    *,
    owner_id: int,
    client_ip: str | None = None,
) -> Customer:
    customer = get_customer_or_404(db, customer_id)
    update_data = payload.model_dump(exclude_unset=True)

    for field, value in update_data.items():
        if isinstance(value, str):
            value = value.strip()
        setattr(customer, field, value)

    record_audit_log(
        db,
        owner_id=owner_id,
        action="CUSTOMER_UPDATED",
        entity_type="customer",
        entity_id=str(customer.id),
        details=f"Updated customer {customer.customer_code}: {', '.join(update_data.keys())}",
        ip_address=client_ip,
    )
    db.commit()
    db.refresh(customer)
    return customer


def delete_customer(
    db: Session,
    customer_id: int,
    *,
    owner_id: int,
    reason: str | None = None,
    client_ip: str | None = None,
) -> None:
    from datetime import datetime

    customer = get_customer_or_404(db, customer_id)
    customer.deleted_at = datetime.utcnow()
    customer.delete_reason = reason.strip() if reason and reason.strip() else "No reason provided"
    customer.is_active = False
    db.commit()
    record_audit_log(
        db,
        owner_id=owner_id,
        action="CUSTOMER_TRASHED",
        entity_type="customer",
        entity_id=str(customer_id),
        details=f"Moved customer {customer.customer_code} ({customer.full_name}) to trash. Reason: {customer.delete_reason}",
        ip_address=client_ip,
    )


def restore_customer(
    db: Session,
    customer_id: int,
    *,
    owner_id: int,
    client_ip: str | None = None,
) -> Customer:
    customer = get_customer_or_404(db, customer_id)
    customer.deleted_at = None
    customer.delete_reason = None
    customer.is_active = True
    db.commit()
    db.refresh(customer)
    record_audit_log(
        db,
        owner_id=owner_id,
        action="CUSTOMER_RESTORED",
        entity_type="customer",
        entity_id=str(customer_id),
        details=f"Restored customer {customer.customer_code} ({customer.full_name}) from trash",
        ip_address=client_ip,
    )
    return customer


def permanent_delete_customer(
    db: Session,
    customer_id: int,
    *,
    owner_id: int,
    client_ip: str | None = None,
) -> None:
    customer = get_customer_or_404(db, customer_id)
    from app.models.loan import LoanInstallment
    from app.models.payment import PaymentAllocation

    loan_ids = [r[0] for r in db.query(Loan.id).filter(Loan.customer_id == customer.id).all()]
    payment_ids = [r[0] for r in db.query(Payment.id).filter(Payment.customer_id == customer.id).all()]
    if payment_ids:
        db.query(PaymentAllocation).filter(PaymentAllocation.payment_id.in_(payment_ids)).delete(synchronize_session=False)
    db.query(Payment).filter(Payment.customer_id == customer.id).delete(synchronize_session=False)
    if loan_ids:
        db.query(LoanInstallment).filter(LoanInstallment.loan_id.in_(loan_ids)).delete(synchronize_session=False)
    db.query(Loan).filter(Loan.customer_id == customer.id).delete(synchronize_session=False)

    code = customer.customer_code
    name = customer.full_name
    db.expire_all()
    db.query(Customer).filter(Customer.id == customer_id).delete(synchronize_session=False)
    record_audit_log(
        db,
        owner_id=owner_id,
        action="CUSTOMER_DELETED",
        entity_type="customer",
        entity_id=str(customer_id),
        details=f"Deleted customer {code} ({name})",
        ip_address=client_ip,
    )
    db.commit()


def get_customer_profile(db: Session, customer_id: int) -> CustomerProfileResponse:
    customer = get_customer_or_404(db, customer_id)
    settings = get_settings()
    today_local = datetime.now(ZoneInfo(settings.BUSINESS_TIMEZONE)).date()

    loans = db.query(Loan).filter(Loan.customer_id == customer.id).order_by(Loan.id.desc()).all()
    active_loans: list[CustomerLoanSummary] = []
    closed_loans: list[CustomerLoanSummary] = []
    total_outstanding = Decimal("0.00")
    overdue_amount = Decimal("0.00")

    for loan in loans:
        valid_paid = (
            db.query(func.coalesce(func.sum(Payment.amount), Decimal("0.00")))
            .filter(Payment.loan_id == loan.id, Payment.is_reversed.is_(False))
            .scalar()
        )
        valid_paid = Decimal(valid_paid).quantize(Decimal("0.01"))
        outstanding = max(Decimal("0.00"), Decimal(loan.total_repayment) - valid_paid)

        summary = CustomerLoanSummary(
            id=loan.id,
            loan_code=loan.loan_code,
            approved_amount=loan.approved_amount,
            advance_interest=loan.advance_interest,
            net_disbursement=loan.net_disbursement,
            daily_installment=loan.daily_installment,
            disbursement_date=loan.disbursement_date,
            maturity_date=loan.maturity_date,
            status=loan.status,
            total_paid=valid_paid,
            outstanding_balance=outstanding,
        )

        if loan.status == "ACTIVE":
            active_loans.append(summary)
            total_outstanding += outstanding
            loan_overdue = (
                db.query(func.coalesce(func.sum(LoanInstallment.remaining_due), Decimal("0.00")))
                .filter(
                    LoanInstallment.loan_id == loan.id,
                    LoanInstallment.due_date <= today_local,
                    LoanInstallment.remaining_due > 0,
                )
                .scalar()
            )
            overdue_amount += Decimal(loan_overdue).quantize(Decimal("0.01"))
        elif loan.status == "CLOSED":
            closed_loans.append(summary)

    payments = (
        db.query(Payment)
        .filter(Payment.customer_id == customer.id)
        .order_by(Payment.recorded_at.desc())
        .limit(200)
        .all()
    )
    recent_payments = [
        CustomerPaymentSummary(
            id=p.id,
            receipt_number=p.receipt_number,
            loan_id=p.loan_id,
            payment_date=p.payment_date,
            amount=p.amount,
            payment_method=p.payment_method,
            is_reversed=p.is_reversed,
            recorded_at=p.recorded_at,
        )
        for p in payments
    ]

    return CustomerProfileResponse(
        customer=customer,
        active_loans=active_loans,
        closed_loans=closed_loans,
        recent_payments=recent_payments,
        total_outstanding=total_outstanding.quantize(Decimal("0.01")),
        overdue_amount=overdue_amount.quantize(Decimal("0.01")),
    )
