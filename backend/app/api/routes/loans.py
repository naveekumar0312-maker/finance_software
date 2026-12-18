from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.api.deps import get_current_owner, require_csrf
from app.db.session import get_db
from app.models.owner import Owner
from app.reports.exporter import generate_noc_pdf
from app.schemas.loan import (
    LoanCreate,
    LoanInstallmentResponse,
    LoanListResponse,
    LoanResponse,
    LoanUpdate,
)
from app.services.loan_service import (
    activate_loan,
    create_loan,
    get_loan_detail,
    get_loan_schedule,
    list_loans,
    update_loan_dates,
)

router = APIRouter(prefix="/api/loans", tags=["Loans"])


@router.get("", response_model=LoanListResponse)
def get_loans(
    status_filter: str | None = Query(default=None, alias="status"),
    customer_id: int | None = Query(default=None),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=200),
    _owner: Owner = Depends(get_current_owner),
    db: Session = Depends(get_db),
) -> LoanListResponse:
    items, total = list_loans(
        db, status_filter=status_filter, customer_id=customer_id, skip=skip, limit=limit
    )
    return LoanListResponse(items=items, total=total, skip=skip, limit=limit)


@router.post(
    "",
    response_model=LoanResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_csrf)],
)
def post_loan(
    payload: LoanCreate,
    request: Request,
    owner: Owner = Depends(get_current_owner),
    db: Session = Depends(get_db),
) -> LoanResponse:
    client_ip = request.client.host if request.client else None
    return create_loan(db, payload, owner_id=owner.id, client_ip=client_ip)


@router.get("/{loan_id}", response_model=LoanResponse)
def get_loan(
    loan_id: int,
    _owner: Owner = Depends(get_current_owner),
    db: Session = Depends(get_db),
) -> LoanResponse:
    return get_loan_detail(db, loan_id)


@router.post(
    "/{loan_id}/activate",
    response_model=LoanResponse,
    dependencies=[Depends(require_csrf)],
)
def post_activate_loan(
    loan_id: int,
    request: Request,
    owner: Owner = Depends(get_current_owner),
    db: Session = Depends(get_db),
) -> LoanResponse:
    client_ip = request.client.host if request.client else None
    return activate_loan(db, loan_id, owner_id=owner.id, client_ip=client_ip)


@router.get("/{loan_id}/schedule", response_model=list[LoanInstallmentResponse])
def get_schedule(
    loan_id: int,
    _owner: Owner = Depends(get_current_owner),
    db: Session = Depends(get_db),
) -> list[LoanInstallmentResponse]:
    return get_loan_schedule(db, loan_id)


@router.patch(
    "/{loan_id}",
    response_model=LoanResponse,
    dependencies=[Depends(require_csrf)],
)
def patch_loan(
    loan_id: int,
    payload: LoanUpdate,
    request: Request,
    owner: Owner = Depends(get_current_owner),
    db: Session = Depends(get_db),
) -> LoanResponse:
    client_ip = request.client.host if request.client else None
    return update_loan_dates(db, loan_id, payload, owner_id=owner.id, client_ip=client_ip)


@router.get("/{loan_id}/noc")
def download_loan_noc(
    loan_id: int,
    lang: str = Query(default="en"),
    _owner: Owner = Depends(get_current_owner),
    db: Session = Depends(get_db),
) -> StreamingResponse:
    loan = get_loan_detail(db, loan_id)
    if loan.status != "CLOSED":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="NOC is only available for closed loans",
        )
    from app.models.customer import Customer

    cust = db.query(Customer).filter(Customer.id == loan.customer_id).first()
    buf = generate_noc_pdf(
        customer_name=cust.full_name if cust else (loan.customer_name or ""),
        customer_code=cust.customer_code if cust else (loan.customer_code or ""),
        mobile_number=cust.mobile_number if cust else "",
        address=f"{cust.address}, {cust.city}" if cust else "",
        loan_code=loan.loan_code,
        approved_amount=f"{loan.approved_amount:,.2f}",
        disbursement_date=loan.disbursement_date.strftime("%d %b %Y"),
        closed_date=loan.closed_at.strftime("%d %b %Y") if loan.closed_at else loan.maturity_date.strftime("%d %b %Y"),
        lang=lang,
    )
    return StreamingResponse(
        buf,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="NOC_{loan.loan_code}.pdf"'},
    )
