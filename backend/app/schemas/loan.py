from datetime import date, datetime
from decimal import Decimal

from pydantic import BaseModel, Field, model_validator


class LoanCreate(BaseModel):
    customer_id: int = Field(..., gt=0)
    approved_amount: Decimal = Field(..., gt=0, decimal_places=2)
    advance_interest: Decimal = Field(..., ge=0, decimal_places=2)
    disbursement_date: date
    first_collection_date: date | None = None
    duration_days: int = Field(default=100, ge=1, le=365)
    frequency: str = Field(default="DAILY", pattern="^(DAILY|WEEKLY)$")
    disbursement_method: str = Field(..., min_length=2, max_length=30)
    bank_name: str | None = Field(default=None, max_length=100)
    reference_number: str | None = Field(default=None, max_length=100)
    notes: str | None = Field(default=None, max_length=1000)
    disclosure_text: str | None = Field(default=None, max_length=2000)
    activate_immediately: bool = False

    @model_validator(mode="after")
    def validate_amounts_and_dates(self) -> "LoanCreate":
        if self.advance_interest >= self.approved_amount:
            raise ValueError("Advance interest must be less than approved loan amount")
        if self.first_collection_date and self.first_collection_date < self.disbursement_date:
            raise ValueError("First collection date cannot be before disbursement date")
        return self


class LoanUpdate(BaseModel):
    disbursement_date: date | None = None
    first_collection_date: date | None = None
    approved_amount: Decimal | None = Field(default=None, gt=0, decimal_places=2)
    advance_interest: Decimal | None = Field(default=None, ge=0, decimal_places=2)
    duration_days: int | None = Field(default=None, ge=1, le=365)
    frequency: str | None = Field(default=None, pattern="^(DAILY|WEEKLY)$")


class LoanInstallmentResponse(BaseModel):
    id: int
    installment_number: int
    due_date: date
    due_amount: Decimal
    amount_paid: Decimal
    remaining_due: Decimal
    status: str
    paid_at: datetime | None = None

    model_config = {"from_attributes": True}


class LoanResponse(BaseModel):
    id: int
    loan_code: str
    customer_id: int
    customer_name: str | None = None
    customer_code: str | None = None
    approved_amount: Decimal
    advance_interest: Decimal
    net_disbursement: Decimal
    total_repayment: Decimal
    daily_installment: Decimal
    duration_days: int
    frequency: str = "DAILY"
    disbursement_date: date
    first_collection_date: date
    maturity_date: date
    disbursement_method: str
    bank_name: str | None = None
    reference_number: str | None
    notes: str | None
    disclosure_text: str | None
    status: str
    activated_at: datetime | None
    closed_at: datetime | None
    created_at: datetime

    model_config = {"from_attributes": True}


class LoanListResponse(BaseModel):
    items: list[LoanResponse]
    total: int
    skip: int
    limit: int
