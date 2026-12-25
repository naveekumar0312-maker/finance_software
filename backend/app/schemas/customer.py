from datetime import date, datetime
from decimal import Decimal
import re

from pydantic import BaseModel, Field, field_validator

MOBILE_RE = re.compile(r"^[0-9+\-\s]{7,20}$")


class CustomerCreate(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=150)
    gender: str | None = Field(default=None, max_length=20)
    marital_status: str | None = Field(default=None, max_length=30)
    mobile_number: str = Field(..., min_length=7, max_length=20)
    alternate_mobile: str | None = Field(default=None, max_length=20)
    address: str = Field(..., min_length=3, max_length=500)
    city: str = Field(..., min_length=2, max_length=100)
    id_proof_type: str | None = Field(default=None, max_length=50)
    id_proof_reference: str | None = Field(default=None, max_length=100)
    requested_loan_amount: Decimal | None = Field(default=None, ge=0, decimal_places=2)
    family_details: str | None = Field(default=None, max_length=1000)
    notes: str | None = Field(default=None, max_length=1000)

    @field_validator("mobile_number", "alternate_mobile")
    @classmethod
    def validate_mobile(cls, v: str | None) -> str | None:
        if v is None or v.strip() == "":
            return None
        cleaned = v.strip()
        if not MOBILE_RE.match(cleaned):
            raise ValueError("Invalid mobile number format")
        return cleaned


class CustomerUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=150)
    gender: str | None = Field(default=None, max_length=20)
    marital_status: str | None = Field(default=None, max_length=30)
    mobile_number: str | None = Field(default=None, min_length=7, max_length=20)
    alternate_mobile: str | None = Field(default=None, max_length=20)
    address: str | None = Field(default=None, min_length=3, max_length=500)
    city: str | None = Field(default=None, min_length=2, max_length=100)
    id_proof_type: str | None = Field(default=None, max_length=50)
    id_proof_reference: str | None = Field(default=None, max_length=100)
    requested_loan_amount: Decimal | None = Field(default=None, ge=0, decimal_places=2)
    family_details: str | None = Field(default=None, max_length=1000)
    notes: str | None = Field(default=None, max_length=1000)
    is_active: bool | None = None

    @field_validator("mobile_number", "alternate_mobile")
    @classmethod
    def validate_mobile(cls, v: str | None) -> str | None:
        if v is None or v.strip() == "":
            return None
        cleaned = v.strip()
        if not MOBILE_RE.match(cleaned):
            raise ValueError("Invalid mobile number format")
        return cleaned


class CustomerResponse(BaseModel):
    id: int
    customer_code: str
    full_name: str
    gender: str | None = None
    marital_status: str | None = None
    mobile_number: str
    alternate_mobile: str | None
    address: str
    city: str
    id_proof_type: str | None
    id_proof_reference: str | None
    photo_path: str | None
    requested_loan_amount: Decimal | None
    family_details: str | None
    notes: str | None
    is_active: bool
    deleted_at: datetime | None = None
    delete_reason: str | None = None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class CustomerLoanSummary(BaseModel):
    id: int
    loan_code: str
    approved_amount: Decimal
    advance_interest: Decimal
    net_disbursement: Decimal
    daily_installment: Decimal
    disbursement_date: date
    maturity_date: date
    status: str
    total_paid: Decimal
    outstanding_balance: Decimal


class CustomerPaymentSummary(BaseModel):
    id: int
    receipt_number: str
    loan_id: int
    payment_date: date
    amount: Decimal
    payment_method: str
    is_reversed: bool
    recorded_at: datetime


class CustomerProfileResponse(BaseModel):
    customer: CustomerResponse
    active_loans: list[CustomerLoanSummary]
    closed_loans: list[CustomerLoanSummary]
    recent_payments: list[CustomerPaymentSummary]
    total_outstanding: Decimal
    overdue_amount: Decimal


class CustomerListResponse(BaseModel):
    items: list[CustomerResponse]
    total: int
    skip: int
    limit: int
