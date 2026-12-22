from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.api.deps import get_current_owner, require_csrf
from app.db.session import get_db
from app.models.owner import Owner
from app.models.settings import ApplicationSetting

router = APIRouter(prefix="/api/settings", tags=["Settings"])

DEFAULTS = {
    "company_name": "Sri Seyon Finance",
    "company_subtitle": "Daily Collection",
    "company_phone": "",
    "company_address": "",
    "default_interest_pct": "12",
    "default_duration_days": "100",
    "default_disbursement_method": "Cash",
    "pdf_footer_quote": "Thanks to you — We value your trust and timely partnership.",
    "noc_signatory": "Authorized Signatory",
    "manager_can_delete_customer": "true",
    "manager_can_reverse_payment": "true",
    "manager_can_edit_loan": "true",
}


def require_super_admin(owner: Owner = Depends(get_current_owner)) -> Owner:
    if owner.role != "SUPER_ADMIN":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only Super Admin can access Pro Settings.",
        )
    return owner


class SettingsPayload(BaseModel):
    company_name: str = "Sri Seyon Finance"
    company_subtitle: str = "Daily Collection"
    company_phone: str = ""
    company_address: str = ""
    default_interest_pct: str = "12"
    default_duration_days: str = "100"
    default_disbursement_method: str = "Cash"
    pdf_footer_quote: str = "Thanks to you — We value your trust and timely partnership."
    noc_signatory: str = "Authorized Signatory"
    manager_can_delete_customer: str = "true"
    manager_can_reverse_payment: str = "true"
    manager_can_edit_loan: str = "true"


@router.get("", response_model=dict[str, str])
def get_pro_settings(
    _admin: Owner = Depends(require_super_admin),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    rows = db.query(ApplicationSetting).all()
    result = dict(DEFAULTS)
    for r in rows:
        result[r.key] = r.value
    return result


@router.put("", response_model=dict[str, str], dependencies=[Depends(require_csrf)])
def update_pro_settings(
    payload: SettingsPayload,
    _admin: Owner = Depends(require_super_admin),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    data = payload.model_dump()
    for k, v in data.items():
        row = db.query(ApplicationSetting).filter(ApplicationSetting.key == k).first()
        if row:
            row.value = str(v)
        else:
            db.add(ApplicationSetting(key=k, value=str(v)))
    db.commit()
    return data
