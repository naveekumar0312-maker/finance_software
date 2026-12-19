from datetime import date

from fastapi import APIRouter, Depends, Header, Query, Request, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_owner, require_csrf
from app.db.session import get_db
from app.models.owner import Owner
from app.schemas.payment import (
    DailyCollectionSummary,
    OverdueCustomerRow,
    PaymentCreate,
    PaymentResponse,
    PaymentReversalRequest,
)
from app.services.payment_service import (
    get_daily_collection_summary,
    get_overdue_customers,
    list_loan_payments,
    record_payment,
    reverse_payment,
    unpay_installment_by_date,
)

router = APIRouter(tags=["Collections & Payments"])


@router.get("/api/collections/today", response_model=DailyCollectionSummary)
def get_today_collections(
    collection_date: date | None = Query(default=None),
    _owner: Owner = Depends(get_current_owner),
    db: Session = Depends(get_db),
) -> DailyCollectionSummary:
    return get_daily_collection_summary(db, target_date=collection_date)


@router.post(
    "/api/loans/{loan_id}/payments",
    response_model=PaymentResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_csrf)],
)
def post_loan_payment(
    loan_id: int,
    payload: PaymentCreate,
    request: Request,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    owner: Owner = Depends(get_current_owner),
    db: Session = Depends(get_db),
) -> PaymentResponse:
    client_ip = request.client.host if request.client else None
    return record_payment(
        db,
        loan_id,
        payload,
        owner_id=owner.id,
        idempotency_key=idempotency_key,
        client_ip=client_ip,
    )


@router.get("/api/loans/{loan_id}/payments", response_model=list[PaymentResponse])
def get_loan_payments(
    loan_id: int,
    _owner: Owner = Depends(get_current_owner),
    db: Session = Depends(get_db),
) -> list[PaymentResponse]:
    return list_loan_payments(db, loan_id)


@router.post(
    "/api/payments/{payment_id}/reverse",
    response_model=PaymentResponse,
    dependencies=[Depends(require_csrf)],
)
def post_reverse_payment(
    payment_id: int,
    payload: PaymentReversalRequest,
    request: Request,
    owner: Owner = Depends(get_current_owner),
    db: Session = Depends(get_db),
) -> PaymentResponse:
    client_ip = request.client.host if request.client else None
    return reverse_payment(
        db,
        payment_id,
        payload.reason,
        owner_id=owner.id,
        client_ip=client_ip,
    )


@router.post(
    "/api/loans/{loan_id}/installments/unpay",
    response_model=list[PaymentResponse],
    dependencies=[Depends(require_csrf)],
)
def post_unpay_installment(
    loan_id: int,
    due_date: date = Query(...),
    request: Request = None,
    owner: Owner = Depends(get_current_owner),
    db: Session = Depends(get_db),
) -> list[PaymentResponse]:
    client_ip = request.client.host if request and request.client else None
    return unpay_installment_by_date(
        db,
        loan_id,
        due_date,
        owner_id=owner.id,
        client_ip=client_ip,
    )


@router.post(
    "/api/loans/{loan_id}/installments/skip",
    dependencies=[Depends(require_csrf)],
)
def post_skip_installment(
    loan_id: int,
    due_date: date = Query(...),
    _owner: Owner = Depends(get_current_owner),
    db: Session = Depends(get_db),
) -> dict:
    from decimal import Decimal
    from fastapi import HTTPException, status
    from app.models.loan import LoanInstallment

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
    inst.status = "SKIPPED"
    inst.remaining_due = Decimal("0.00")
    db.commit()
    db.refresh(inst)
    return {
        "id": inst.id,
        "loan_id": inst.loan_id,
        "due_date": inst.due_date.isoformat(),
        "status": inst.status,
        "remaining_due": str(inst.remaining_due),
    }


@router.get("/api/overdue", response_model=list[OverdueCustomerRow])
def get_overdue_list(
    as_of_date: date | None = Query(default=None),
    min_days: int | None = Query(default=None, ge=1),
    max_days: int | None = Query(default=None, ge=1),
    owner: Owner = Depends(get_current_owner),
    db: Session = Depends(get_db),
) -> list[OverdueCustomerRow]:
    scope_owner_id = None if owner.role == "SUPER_ADMIN" else owner.id
    return get_overdue_customers(
        db, as_of_date=as_of_date, min_days=min_days, max_days=max_days, owner_id=scope_owner_id
    )
