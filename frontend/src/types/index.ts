export interface Owner {
  id: number;
  username: string;
  full_name: string;
  role: "SUPER_ADMIN" | "MANAGER";
  is_active: boolean;
  last_login_at: string | null;
}

export interface Customer {
  id: number;
  customer_code: string;
  full_name: string;
  gender?: string | null;
  marital_status?: string | null;
  mobile_number: string;
  alternate_mobile: string | null;
  address: string;
  city: string;
  id_proof_type: string | null;
  id_proof_reference: string | null;
  photo_path: string | null;
  requested_loan_amount: string | null;
  family_details: string | null;
  notes: string | null;
  is_active: boolean;
  deleted_at?: string | null;
  delete_reason?: string | null;
  created_at: string;
  updated_at: string;
}

export interface CustomerListResponse {
  items: Customer[];
  total: number;
  skip: number;
  limit: number;
}

export interface CustomerLoanSummary {
  id: number;
  loan_code: string;
  approved_amount: string;
  advance_interest: string;
  net_disbursement: string;
  daily_installment: string;
  disbursement_date: string;
  maturity_date: string;
  status: string;
  total_paid: string;
  outstanding_balance: string;
}

export interface CustomerPaymentSummary {
  id: number;
  receipt_number: string;
  loan_id: number;
  payment_date: string;
  amount: string;
  payment_method: string;
  is_reversed: boolean;
  recorded_at: string;
}

export interface CustomerProfile {
  customer: Customer;
  active_loans: CustomerLoanSummary[];
  closed_loans: CustomerLoanSummary[];
  recent_payments: CustomerPaymentSummary[];
  total_outstanding: string;
  overdue_amount: string;
}

export interface Loan {
  id: number;
  loan_code: string;
  customer_id: number;
  customer_name: string | null;
  customer_code: string | null;
  approved_amount: string;
  advance_interest: string;
  net_disbursement: string;
  total_repayment: string;
  daily_installment: string;
  duration_days: number;
  disbursement_date: string;
  first_collection_date: string;
  maturity_date: string;
  disbursement_method: string;
  reference_number: string | null;
  notes: string | null;
  disclosure_text: string | null;
  status: string;
  activated_at: string | null;
  closed_at: string | null;
  created_at: string;
}

export interface LoanListResponse {
  items: Loan[];
  total: number;
  skip: number;
  limit: number;
}

export interface LoanInstallment {
  id: number;
  installment_number: number;
  due_date: string;
  due_amount: string;
  amount_paid: string;
  remaining_due: string;
  status: string;
  paid_at: string | null;
}

export interface DailyCollectionRow {
  customer_id: number;
  customer_code: string;
  customer_name: string;
  mobile_number: string;
  loan_id: number;
  loan_code: string;
  daily_installment: string;
  previous_overdue: string;
  current_due: string;
  total_payable: string;
  amount_received_today: string;
  outstanding_balance: string;
  status: "PAID" | "PARTIAL" | "PENDING" | "OVERDUE";
}

export interface DailyCollectionSummary {
  collection_date: string;
  scheduled_collection: string;
  previous_overdue: string;
  total_currently_payable: string;
  amount_collected_today: string;
  pending_customers_count: number;
  paid_customers_count: number;
  rows: DailyCollectionRow[];
}

export interface PaymentAllocation {
  installment_id: number;
  installment_number: number;
  due_date: string;
  allocated_amount: string;
}

export interface PaymentResponse {
  id: number;
  receipt_number: string;
  loan_id: number;
  customer_id: number;
  payment_date: string;
  amount: string;
  payment_method: string;
  reference_number: string | null;
  notes: string | null;
  is_reversed: boolean;
  outstanding_after_payment: string;
  recorded_at: string;
  allocations: PaymentAllocation[];
}

export interface OverdueCustomerRow {
  customer_id: number;
  customer_code: string;
  customer_name: string;
  mobile_number: string;
  loan_id: number;
  loan_code: string;
  overdue_amount: string;
  oldest_unpaid_installment_number: number;
  oldest_unpaid_due_date: string;
  overdue_days: number;
  total_outstanding: string;
  last_payment_date: string | null;
}


