from datetime import datetime
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.deps import get_current_owner, require_csrf
from app.db.session import get_db
from app.models.enquiry import Enquiry
from app.models.owner import Owner

router = APIRouter(prefix="/api/enquiries", tags=["Enquiries"])


class EnquiryCreate(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=150)
    mobile_number: str = Field(..., min_length=7, max_length=20)
    address: str = Field(..., min_length=2, max_length=500)
    requested_amount: Decimal = Field(..., gt=0, decimal_places=2)
    notes: str | None = Field(default=None, max_length=500)


class EnquiryResponse(BaseModel):
    id: int
    full_name: str
    mobile_number: str
    address: str
    requested_amount: Decimal
    notes: str | None
    status: str
    converted_customer_id: int | None
    created_at: datetime

    model_config = {"from_attributes": True}


@router.get("", response_model=list[EnquiryResponse])
def list_enquiries(
    owner: Owner = Depends(get_current_owner),
    db: Session = Depends(get_db),
) -> list[Enquiry]:
    q = db.query(Enquiry)
    if owner.role != "SUPER_ADMIN":
        q = q.filter(Enquiry.owner_id == owner.id)
    return q.order_by(Enquiry.id.desc()).all()


@router.post(
    "",
    response_model=EnquiryResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_csrf)],
)
def create_enquiry(
    payload: EnquiryCreate,
    owner: Owner = Depends(get_current_owner),
    db: Session = Depends(get_db),
) -> Enquiry:
    enq = Enquiry(
        owner_id=owner.id,
        full_name=payload.full_name.strip(),
        mobile_number=payload.mobile_number.strip(),
        address=payload.address.strip(),
        requested_amount=payload.requested_amount,
        notes=payload.notes.strip() if payload.notes else None,
        status="PENDING",
    )
    db.add(enq)
    db.commit()
    db.refresh(enq)
    return enq


@router.patch(
    "/{enquiry_id}",
    response_model=EnquiryResponse,
    dependencies=[Depends(require_csrf)],
)
def update_enquiry(
    enquiry_id: int,
    payload: EnquiryCreate,
    _owner: Owner = Depends(get_current_owner),
    db: Session = Depends(get_db),
) -> Enquiry:
    enq = db.query(Enquiry).filter(Enquiry.id == enquiry_id).first()
    if not enq:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Enquiry not found")
    enq.full_name = payload.full_name.strip()
    enq.mobile_number = payload.mobile_number.strip()
    enq.address = payload.address.strip()
    enq.requested_amount = payload.requested_amount
    enq.notes = payload.notes.strip() if payload.notes else None
    db.commit()
    db.refresh(enq)
    return enq


@router.patch(
    "/{enquiry_id}/convert",
    response_model=EnquiryResponse,
    dependencies=[Depends(require_csrf)],
)
def mark_enquiry_converted(
    enquiry_id: int,
    customer_id: int | None = None,
    _owner: Owner = Depends(get_current_owner),
    db: Session = Depends(get_db),
) -> Enquiry:
    enq = db.query(Enquiry).filter(Enquiry.id == enquiry_id).first()
    if not enq:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Enquiry not found")
    enq.status = "CONVERTED"
    if customer_id is not None:
        enq.converted_customer_id = customer_id
    db.commit()
    db.refresh(enq)
    return enq


@router.delete(
    "/{enquiry_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(require_csrf)],
)
def delete_enquiry(
    enquiry_id: int,
    _owner: Owner = Depends(get_current_owner),
    db: Session = Depends(get_db),
) -> None:
    enq = db.query(Enquiry).filter(Enquiry.id == enquiry_id).first()
    if not enq:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Enquiry not found")
    db.delete(enq)
    db.commit()
