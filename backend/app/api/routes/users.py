from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.deps import get_current_owner
from app.core.security import hash_password
from app.db.session import get_db
from app.models.owner import Owner
from app.schemas.auth import OwnerResponse

router = APIRouter(prefix="/api/users", tags=["Users"])


def require_super_admin(owner: Owner = Depends(get_current_owner)) -> Owner:
    if owner.role != "SUPER_ADMIN":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only Super Admin can manage user logins.",
        )
    return owner


class CreateUserRequest(BaseModel):
    username: str = Field(..., min_length=3, max_length=64)
    full_name: str = Field(..., min_length=2, max_length=120)
    password: str = Field(..., min_length=6, max_length=128)
    role: str = Field(default="MANAGER", pattern="^(SUPER_ADMIN|MANAGER)$")


class ResetPasswordRequest(BaseModel):
    new_password: str = Field(..., min_length=6, max_length=128)


@router.get("", response_model=list[OwnerResponse])
def list_users(
    _admin: Owner = Depends(require_super_admin),
    db: Session = Depends(get_db),
) -> list[Owner]:
    return db.query(Owner).order_by(Owner.id.asc()).all()


@router.post("", response_model=OwnerResponse, status_code=status.HTTP_201_CREATED)
def create_user(
    payload: CreateUserRequest,
    _admin: Owner = Depends(require_super_admin),
    db: Session = Depends(get_db),
) -> Owner:
    existing = db.query(Owner).filter(Owner.username == payload.username.strip()).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Username '{payload.username}' already exists.",
        )
    user = Owner(
        username=payload.username.strip(),
        full_name=payload.full_name.strip(),
        password_hash=hash_password(payload.password),
        role=payload.role,
        is_active=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


@router.patch("/{user_id}/toggle-active", response_model=OwnerResponse)
def toggle_user_active(
    user_id: int,
    admin: Owner = Depends(require_super_admin),
    db: Session = Depends(get_db),
) -> Owner:
    user = db.query(Owner).filter(Owner.id == user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    if user.id == admin.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot deactivate your own account.",
        )
    user.is_active = not user.is_active
    db.commit()
    db.refresh(user)
    return user


@router.post("/{user_id}/reset-password", response_model=OwnerResponse)
def reset_user_password(
    user_id: int,
    payload: ResetPasswordRequest,
    _admin: Owner = Depends(require_super_admin),
    db: Session = Depends(get_db),
) -> Owner:
    user = db.query(Owner).filter(Owner.id == user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    user.password_hash = hash_password(payload.new_password)
    user.session_version += 1
    db.commit()
    db.refresh(user)
    return user
