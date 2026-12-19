from datetime import date, datetime, timezone
from decimal import Decimal

from sqlalchemy import (
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class Loan(Base):
    __tablename__ = "loans"
    __table_args__ = (
        CheckConstraint("approved_amount > 0", name="approved_amount_positive"),
        CheckConstraint("advance_interest >= 0", name="advance_interest_non_negative"),
        CheckConstraint("advance_interest < approved_amount", name="advance_interest_lt_approved"),
        CheckConstraint("net_disbursement > 0", name="net_disbursement_positive"),
        CheckConstraint("duration_days > 0", name="duration_positive"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    loan_code: Mapped[str] = mapped_column(String(32), unique=True, nullable=False, index=True)
    customer_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("customers.id", ondelete="RESTRICT"), nullable=False, index=True
    )

    approved_amount: Mapped[Decimal] = mapped_column(Numeric(14, 2), nullable=False)
    advance_interest: Mapped[Decimal] = mapped_column(Numeric(14, 2), nullable=False)
    net_disbursement: Mapped[Decimal] = mapped_column(Numeric(14, 2), nullable=False)
    total_repayment: Mapped[Decimal] = mapped_column(Numeric(14, 2), nullable=False)
    daily_installment: Mapped[Decimal] = mapped_column(Numeric(14, 2), nullable=False)

    duration_days: Mapped[int] = mapped_column(Integer, default=100, nullable=False)
    frequency: Mapped[str] = mapped_column(String(16), default="DAILY", nullable=False)
    disbursement_date: Mapped[date] = mapped_column(Date, nullable=False)
    first_collection_date: Mapped[date] = mapped_column(Date, nullable=False)
    maturity_date: Mapped[date] = mapped_column(Date, nullable=False)

    disbursement_method: Mapped[str] = mapped_column(String(30), nullable=False)
    bank_name: Mapped[str | None] = mapped_column(String(100), nullable=True)
    reference_number: Mapped[str | None] = mapped_column(String(100), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    disclosure_text: Mapped[str | None] = mapped_column(Text, nullable=True)

    status: Mapped[str] = mapped_column(String(20), default="DRAFT", nullable=False, index=True)
    activated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    closed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    customer = relationship("Customer", back_populates="loans")
    installments = relationship(
        "LoanInstallment",
        back_populates="loan",
        order_by="LoanInstallment.installment_number",
        cascade="all, delete-orphan",
    )
    payments = relationship("Payment", back_populates="loan", order_by="Payment.payment_date")


class LoanInstallment(Base):
    __tablename__ = "loan_installments"
    __table_args__ = (
        UniqueConstraint("loan_id", "installment_number", name="uq_loan_installment_number"),
        CheckConstraint("installment_number >= 1 AND installment_number <= 100", name="inst_num_range"),
        CheckConstraint("due_amount > 0", name="due_amount_positive"),
        CheckConstraint("amount_paid >= 0", name="amount_paid_non_negative"),
        CheckConstraint("remaining_due >= 0", name="remaining_due_non_negative"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    loan_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("loans.id", ondelete="CASCADE"), nullable=False, index=True
    )
    installment_number: Mapped[int] = mapped_column(Integer, nullable=False)
    due_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    due_amount: Mapped[Decimal] = mapped_column(Numeric(14, 2), nullable=False)
    amount_paid: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0.00"), nullable=False)
    remaining_due: Mapped[Decimal] = mapped_column(Numeric(14, 2), nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="PENDING", nullable=False, index=True)
    paid_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    loan = relationship("Loan", back_populates="installments")
    allocations = relationship("PaymentAllocation", back_populates="installment")
