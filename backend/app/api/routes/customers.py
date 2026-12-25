from pathlib import Path
import uuid

from fastapi import APIRouter, Depends, File, HTTPException, Query, Request, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.api.deps import get_current_owner, require_csrf
from app.core.config import get_settings
from app.db.session import get_db
from app.models.owner import Owner
from app.schemas.customer import (
    CustomerCreate,
    CustomerListResponse,
    CustomerProfileResponse,
    CustomerResponse,
    CustomerUpdate,
)
from app.services.auth_service import record_audit_log
from app.services.customer_service import (
    create_customer,
    delete_customer,
    get_customer_profile,
    list_customers,
    update_customer,
)

router = APIRouter(prefix="/api/customers", tags=["Customers"])


@router.get("", response_model=CustomerListResponse)
def get_customers(
    q: str | None = Query(default=None, description="Search by name, mobile, or customer ID"),
    is_active: bool | None = Query(default=None),
    deleted: bool = Query(default=False),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=200),
    owner: Owner = Depends(get_current_owner),
    db: Session = Depends(get_db),
) -> CustomerListResponse:
    scope_owner_id = None if owner.role == "SUPER_ADMIN" else owner.id
    items, total = list_customers(db, q=q, is_active=is_active, deleted=deleted, skip=skip, limit=limit, owner_id=scope_owner_id)
    return CustomerListResponse(items=items, total=total, skip=skip, limit=limit)


@router.post(
    "",
    response_model=CustomerResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_csrf)],
)
def add_customer(
    payload: CustomerCreate,
    request: Request,
    owner: Owner = Depends(get_current_owner),
    db: Session = Depends(get_db),
) -> CustomerResponse:
    client_ip = request.client.host if request.client else None
    return create_customer(db, payload, owner_id=owner.id, client_ip=client_ip)


@router.get("/{customer_id}", response_model=CustomerProfileResponse)
def get_customer(
    customer_id: int,
    _owner: Owner = Depends(get_current_owner),
    db: Session = Depends(get_db),
) -> CustomerProfileResponse:
    return get_customer_profile(db, customer_id)


@router.patch(
    "/{customer_id}",
    response_model=CustomerResponse,
    dependencies=[Depends(require_csrf)],
)
def patch_customer(
    customer_id: int,
    payload: CustomerUpdate,
    request: Request,
    owner: Owner = Depends(get_current_owner),
    db: Session = Depends(get_db),
) -> CustomerResponse:
    client_ip = request.client.host if request.client else None
    return update_customer(db, customer_id, payload, owner_id=owner.id, client_ip=client_ip)


@router.delete(
    "/{customer_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(require_csrf)],
)
def remove_customer(
    customer_id: int,
    request: Request,
    reason: str | None = Query(default=None),
    owner: Owner = Depends(get_current_owner),
    db: Session = Depends(get_db),
) -> None:
    client_ip = request.client.host if request.client else None
    delete_customer(db, customer_id, owner_id=owner.id, reason=reason, client_ip=client_ip)


@router.post(
    "/{customer_id}/restore",
    response_model=CustomerResponse,
    dependencies=[Depends(require_csrf)],
)
def restore_trashed_customer(
    customer_id: int,
    request: Request,
    owner: Owner = Depends(get_current_owner),
    db: Session = Depends(get_db),
) -> CustomerResponse:
    from app.services.customer_service import restore_customer

    client_ip = request.client.host if request.client else None
    return restore_customer(db, customer_id, owner_id=owner.id, client_ip=client_ip)


@router.delete(
    "/{customer_id}/permanent",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(require_csrf)],
)
def permanent_remove_customer(
    customer_id: int,
    request: Request,
    owner: Owner = Depends(get_current_owner),
    db: Session = Depends(get_db),
) -> None:
    from app.services.customer_service import permanent_delete_customer

    client_ip = request.client.host if request.client else None
    permanent_delete_customer(db, customer_id, owner_id=owner.id, client_ip=client_ip)


ALLOWED_IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp"}
MAX_PHOTO_BYTES = 5 * 1024 * 1024


@router.post(
    "/{customer_id}/photo",
    response_model=CustomerResponse,
    dependencies=[Depends(require_csrf)],
)
async def upload_customer_photo(
    customer_id: int,
    file: UploadFile = File(...),
    _owner: Owner = Depends(get_current_owner),
    db: Session = Depends(get_db),
) -> CustomerResponse:
    from app.services.customer_service import get_customer_or_404

    customer = get_customer_or_404(db, customer_id)
    ext = Path(file.filename or "").suffix.lower()
    if ext not in ALLOWED_IMAGE_EXTS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only JPG, PNG, or WEBP images are allowed",
        )

    content = await file.read()
    if len(content) > MAX_PHOTO_BYTES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Photo size must be 5 MB or less",
        )

    settings = get_settings()
    photo_dir = settings.UPLOAD_DIR / "customers"
    photo_dir.mkdir(parents=True, exist_ok=True)
    filename = f"cust_{customer.id}_{uuid.uuid4().hex[:8]}{ext}"
    dest = photo_dir / filename
    dest.write_bytes(content)

    customer.photo_path = str(dest)
    db.commit()
    db.refresh(customer)
    return customer


@router.get("/{customer_id}/photo")
def get_customer_photo(
    customer_id: int,
    _owner: Owner = Depends(get_current_owner),
    db: Session = Depends(get_db),
) -> FileResponse:
    from app.services.customer_service import get_customer_or_404

    customer = get_customer_or_404(db, customer_id)
    if not customer.photo_path or not Path(customer.photo_path).exists():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Photo not found")
    return FileResponse(customer.photo_path)


ALLOWED_DOC_EXTS = {".pdf", ".jpg", ".jpeg", ".png", ".webp", ".doc", ".docx"}
MAX_DOC_BYTES = 10 * 1024 * 1024


@router.post(
    "/{customer_id}/documents",
    response_model=CustomerResponse,
    dependencies=[Depends(require_csrf)],
)
async def upload_customer_document(
    customer_id: int,
    doc_type: str = Query(..., pattern="^(aadhaar|pan|cheque_book|loan_agreement)$"),
    file: UploadFile = File(...),
    _owner: Owner = Depends(get_current_owner),
    db: Session = Depends(get_db),
) -> CustomerResponse:
    from app.services.customer_service import get_customer_or_404

    customer = get_customer_or_404(db, customer_id)
    ext = Path(file.filename or "").suffix.lower() or ".bin"

    content = await file.read()
    if len(content) > MAX_DOC_BYTES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Document size must be 10 MB or less",
        )

    settings = get_settings()
    doc_dir = settings.UPLOAD_DIR / "documents"
    doc_dir.mkdir(parents=True, exist_ok=True)
    filename = f"cust_{customer.id}_{doc_type}_{uuid.uuid4().hex[:8]}{ext}"
    dest = doc_dir / filename
    dest.write_bytes(content)

    if doc_type == "aadhaar":
        customer.id_proof_type = str(dest)
    elif doc_type == "pan":
        customer.id_proof_reference = str(dest)

    db.commit()
    db.refresh(customer)
    return customer


@router.get("/{customer_id}/documents/{doc_type}")
def get_customer_document(
    customer_id: int,
    doc_type: str,
    _owner: Owner = Depends(get_current_owner),
    db: Session = Depends(get_db),
) -> FileResponse:
    from app.services.customer_service import get_customer_or_404

    customer = get_customer_or_404(db, customer_id)
    if doc_type == "aadhaar":
        path_str = customer.id_proof_type
    elif doc_type == "pan":
        path_str = customer.id_proof_reference
    else:
        settings = get_settings()
        doc_dir = settings.UPLOAD_DIR / "documents"
        matches = sorted(doc_dir.glob(f"cust_{customer.id}_{doc_type}_*")) if doc_dir.exists() else []
        path_str = str(matches[-1]) if matches else None

    if not path_str or not Path(path_str).exists():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found")

    resolved = Path(path_str).resolve()
    upload_root = get_settings().UPLOAD_DIR.resolve()
    if not str(resolved).startswith(str(upload_root)):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")

    record_audit_log(
        db,
        owner_id=_owner.id,
        action="DOCUMENT_VIEWED",
        entity_type="customer",
        entity_id=str(customer.id),
        details=f"Viewed {doc_type} document for {customer.customer_code}",
    )
    db.commit()

    return FileResponse(
        resolved,
        headers={
            "Cache-Control": "no-store, no-cache, must-revalidate",
            "Pragma": "no-cache",
            "X-Content-Type-Options": "nosniff",
        },
    )
