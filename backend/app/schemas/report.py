from datetime import date
from decimal import Decimal

from pydantic import BaseModel


class TrendPoint(BaseModel):
    label: str
    amount: Decimal


class DashboardResponse(BaseModel):
    total_customers: int
    active_loans: int
    closed_loans: int
    total_approved_value: Decimal
    total_net_disbursement: Decimal
    total_advance_interest: Decimal
    total_collections: Decimal
    total_outstanding: Decimal
    today_scheduled_collection: Decimal
    today_actual_collection: Decimal
    today_pending_collection: Decimal
    total_overdue_amount: Decimal
    daily_trend: list[TrendPoint]
    monthly_trend: list[TrendPoint]


class CollectionMethodSummary(BaseModel):
    payment_method: str
    count: int
    total_amount: Decimal


class CollectionReportRow(BaseModel):
    receipt_number: str
    payment_date: date
    customer_code: str
    customer_name: str
    loan_code: str
    payment_method: str
    amount: Decimal
    reference_number: str | None


class CollectionReportResponse(BaseModel):
    start_date: date
    end_date: date
    total_collected: Decimal
    method_summary: list[CollectionMethodSummary]
    rows: list[CollectionReportRow]


class OutstandingReportRow(BaseModel):
    loan_id: int
    loan_code: str
    customer_id: int
    customer_code: str
    customer_name: str
    mobile_number: str
    approved_amount: Decimal
    net_disbursement: Decimal
    total_collected: Decimal
    outstanding_balance: Decimal
    maturity_date: date
    status: str
