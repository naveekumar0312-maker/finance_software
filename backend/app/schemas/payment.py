from datetime import date, datetime
from decimal import Decimal

from pydantic import BaseModel, Field


class PaymentCreate(BaseModel):
    amount: Decimal = Field(..., gt=0, decimal_places=2)
    payment_date: date | None = None
    payment_method: str = Field(..., pattern="^(Cash|UPI|Bank Transfer)$")
    reference_number: str | None = Field(default=None, max_length=100)
    notes: str | None = Field(default=None, max_length=1000)
    idempotency_key: str | None = Field(default=None, max_length=100)


class PaymentReversalRequest(BaseModel):
    reason: str = Field(..., min_length=3, max_length=500)


class PaymentAllocationResponse(BaseModel):
    installment_id: int
    installment_number: int
    due_date: date
    allocated_amount: Decimal


class PaymentResponse(BaseModel):
    id: int
    receipt_number: str
    loan_id: int
    customer_id: int
    payment_date: date
    amount: Decimal
    payment_method: str
    reference_number: str | None
    notes: str | None
    is_reversed: bool
    outstanding_after_payment: Decimal
    recorded_at: datetime
    allocations: list[PaymentAllocationResponse] = []

    model_config = {"from_attributes": True}


class DailyCollectionRow(BaseModel):
    customer_id: int
    customer_code: str
    customer_name: str
    mobile_number: str
    loan_id: int
    loan_code: str
    daily_installment: Decimal
    previous_overdue: Decimal
    current_due: Decimal
    total_payable: Decimal
    amount_received_today: Decimal
    outstanding_balance: Decimal
    status: str  # PAID, PARTIAL, PENDING, OVERDUE


class DailyCollectionSummary(BaseModel):
    collection_date: date
    scheduled_collection: Decimal
    previous_overdue: Decimal
    total_currently_payable: Decimal
    amount_collected_today: Decimal
    pending_customers_count: int
    paid_customers_count: int
    rows: list[DailyCollectionRow]


class OverdueCustomerRow(BaseModel):
    customer_id: int
    customer_code: str
    customer_name: str
    mobile_number: str
    loan_id: int
    loan_code: str
    overdue_amount: Decimal
    oldest_unpaid_installment_number: int
    oldest_unpaid_due_date: date
    overdue_days: int
    total_outstanding: Decimal
    last_payment_date: date | None
