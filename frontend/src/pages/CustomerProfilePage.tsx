import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Award, ChevronDown, ChevronUp, Download, FileText, MapPin, Phone, RotateCcw } from "lucide-react";
import { apiFetch, ApiError } from "@/api/client";
import { CollectionCalendar } from "@/components/CollectionCalendar";
import { useLanguage } from "@/context/LanguageContext";
import type { CustomerLoanSummary, CustomerProfile, LoanInstallment, PaymentResponse } from "@/types";
import { formatDate, formatINR } from "@/utils/format";

export function CustomerProfilePage() {
  const { id } = useParams<{ id: string }>();
  const { lang, isTa } = useLanguage();
  const queryClient = useQueryClient();
  const [collectLoan, setCollectLoan] = useState<CustomerLoanSummary | null>(null);
  const [scheduleLoan, setScheduleLoan] = useState<CustomerLoanSummary | null>(null);
  const [viewDoc, setViewDoc] = useState<{ label: string; url: string } | null>(null);
  const [docState, setDocState] = useState<{
    loading: boolean;
    blobUrl: string | null;
    isImage: boolean;
    notFound: boolean;
  }>({ loading: false, blobUrl: null, isImage: false, notFound: false });

  useEffect(() => {
    if (!viewDoc) {
      setDocState({ loading: false, blobUrl: null, isImage: false, notFound: false });
      return;
    }
    let cancelled = false;
    setDocState({ loading: true, blobUrl: null, isImage: false, notFound: false });
    fetch(viewDoc.url, { credentials: "include" })
      .then(async (res) => {
        if (cancelled) return;
        if (!res.ok) {
          setDocState({ loading: false, blobUrl: null, isImage: false, notFound: true });
          return;
        }
        const blob = await res.blob();
        const blobUrl = URL.createObjectURL(blob);
        setDocState({
          loading: false,
          blobUrl,
          isImage: blob.type.startsWith("image/"),
          notFound: false,
        });
      })
      .catch(() => {
        if (!cancelled) {
          setDocState({ loading: false, blobUrl: null, isImage: false, notFound: true });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [viewDoc]);
  const [activeMonthKey, setActiveMonthKey] = useState<string>("");
  const [activeMonthLabel, setActiveMonthLabel] = useState<string>("");
  const [showPaymentHistory, setShowPaymentHistory] = useState<boolean>(false);
  const [newLoanOpen, setNewLoanOpen] = useState<boolean>(false);
  const [newLoanAmount, setNewLoanAmount] = useState("100000");
  const [newLoanInterest, setNewLoanInterest] = useState("12000");

  const newLoanMutation = useMutation({
    mutationFn: () => {
      const today = new Date().toISOString().slice(0, 10);
      const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
      return apiFetch("/api/loans", {
        method: "POST",
        body: JSON.stringify({
          customer_id: Number(id),
          approved_amount: Number(newLoanAmount).toFixed(2),
          advance_interest: Number(newLoanInterest || 0).toFixed(2),
          disbursement_date: today,
          first_collection_date: tomorrow,
          disbursement_method: "Cash",
          activate_immediately: true,
        }),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["customers", id] });
      queryClient.invalidateQueries({ queryKey: ["loan-schedule"] });
      queryClient.invalidateQueries({ queryKey: ["loans"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      setNewLoanOpen(false);
    },
  });
  const [paymentDate, setPaymentDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<"Cash" | "UPI" | "Bank Transfer">("Cash");
  const [isPaidChecked, setIsPaidChecked] = useState(true);
  const [payError, setPayError] = useState<string | null>(null);

  const { data, isLoading, error } = useQuery<CustomerProfile>({
    queryKey: ["customers", id],
    queryFn: () => apiFetch<CustomerProfile>(`/api/customers/${id}`),
    enabled: Boolean(id),
  });

  const { data: schedule } = useQuery<LoanInstallment[]>({
    queryKey: ["loan-schedule", scheduleLoan?.id],
    queryFn: () => apiFetch<LoanInstallment[]>(`/api/loans/${scheduleLoan!.id}/schedule`),
    enabled: Boolean(scheduleLoan),
  });

  useEffect(() => {
    setScheduleLoan(null);
  }, [id]);

  useEffect(() => {
    const allLoans = [...(data?.active_loans ?? []), ...(data?.closed_loans ?? [])];
    if (allLoans.length && (!scheduleLoan || !allLoans.some((l) => l.id === scheduleLoan.id))) {
      setScheduleLoan(allLoans[0]);
    }
  }, [data, scheduleLoan]);

  useEffect(() => {
    if (schedule?.length && !activeMonthKey) {
      const firstDate = schedule[0].due_date;
      const [y, m] = firstDate.split("-").map(Number);
      setActiveMonthKey(firstDate.slice(0, 7));
      setActiveMonthLabel(
        new Date(y, m - 1, 1).toLocaleDateString("en-IN", {
          month: "long",
          year: "numeric",
        })
      );
    }
  }, [schedule, activeMonthKey]);

  const payMutation = useMutation({
    mutationFn: (loanId: number) =>
      apiFetch<PaymentResponse>(`/api/loans/${loanId}/payments`, {
        method: "POST",
        headers: { "Idempotency-Key": `prof-${loanId}-${Date.now()}` },
        body: JSON.stringify({
          amount: Number(amount).toFixed(2),
          payment_date: paymentDate,
          payment_method: method,
        }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["customers", id] });
      queryClient.invalidateQueries({ queryKey: ["loan-schedule"] });
      queryClient.invalidateQueries({ queryKey: ["collections"] });
      queryClient.invalidateQueries({ queryKey: ["loans"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      setCollectLoan(null);
    },
    onError: (err) => {
      setPayError(err instanceof ApiError ? err.message : "Failed to record payment");
    },
  });

  const unpayMutation = useMutation({
    mutationFn: ({ loanId, date }: { loanId: number; date: string }) =>
      apiFetch<PaymentResponse[]>(
        `/api/loans/${loanId}/installments/unpay?due_date=${date}`,
        { method: "POST" }
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["customers", id] });
      queryClient.invalidateQueries({ queryKey: ["loan-schedule"] });
      queryClient.invalidateQueries({ queryKey: ["collections"] });
      queryClient.invalidateQueries({ queryKey: ["loans"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      setCollectLoan(null);
    },
    onError: (err) => {
      setPayError(err instanceof ApiError ? err.message : "Failed to mark unpaid");
    },
  });

  const skipMutation = useMutation({
    mutationFn: ({ loanId, date }: { loanId: number; date: string }) =>
      apiFetch<{ status: string }>(
        `/api/loans/${loanId}/installments/skip?due_date=${date}`,
        { method: "POST" }
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["customers", id] });
      queryClient.invalidateQueries({ queryKey: ["loan-schedule"] });
      queryClient.invalidateQueries({ queryKey: ["collections"] });
      queryClient.invalidateQueries({ queryKey: ["loans"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      setCollectLoan(null);
    },
    onError: (err) => {
      setPayError(err instanceof ApiError ? err.message : "Failed to skip day");
    },
  });

  const reverseMutation = useMutation({
    mutationFn: ({ paymentId, reason }: { paymentId: number; reason: string }) =>
      apiFetch<PaymentResponse>(`/api/payments/${paymentId}/reverse`, {
        method: "POST",
        body: JSON.stringify({ reason }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["customers", id] });
      queryClient.invalidateQueries({ queryKey: ["loan-payments"] });
      queryClient.invalidateQueries({ queryKey: ["loan-schedule"] });
      queryClient.invalidateQueries({ queryKey: ["collections"] });
      queryClient.invalidateQueries({ queryKey: ["loans"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });

  const handleReverse = (paymentId: number) => {
    const reason = window.prompt(
      isTa ? "இந்த கட்டணத்தை ரத்து செய்வதற்கான காரணத்தை உள்ளிடவும்:" : "Enter reason for reversing this payment:"
    );
    if (reason && reason.trim().length >= 3) {
      reverseMutation.mutate({ paymentId, reason: reason.trim() });
    }
  };

  if (isLoading) {
    return <div className="p-8 text-sm text-slate-500">Loading customer profile...</div>;
  }
  if (error || !data) {
    return (
      <div className="p-8 text-sm text-red-600">
        Unable to load customer profile.
      </div>
    );
  }

  const { customer, active_loans, closed_loans, recent_payments, total_outstanding, overdue_amount } = data;
  const allLoans = [...active_loans, ...closed_loans];

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Link
          to="/customers"
          className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        {customer.photo_path && (
          <button
            type="button"
            onClick={() =>
              setViewDoc({
                label: `${customer.full_name} — Profile Photo`,
                url: `/api/customers/${customer.id}/photo`,
              })
            }
            className="cursor-pointer rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <img
              src={`/api/customers/${customer.id}/photo`}
              alt={customer.full_name}
              className="h-14 w-14 rounded-xl border border-slate-200 object-cover transition-opacity hover:opacity-85"
            />
          </button>
        )}
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold text-slate-900">{customer.full_name}</h1>
            <span className="rounded bg-blue-50 px-2 py-0.5 font-mono text-xs font-semibold text-blue-700">
              {customer.customer_code}
            </span>
            {(closed_loans.length > 0 || (Number(overdue_amount) === 0 && recent_payments.length > 0)) && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700 border border-amber-200">
                <Award className="h-3.5 w-3.5" /> Good Payer ★
              </span>
            )}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-4 text-sm text-slate-500">
            <span className="inline-flex items-center gap-1">
              <Phone className="h-3.5 w-3.5" /> {customer.mobile_number}
            </span>
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5" /> {customer.address}, {customer.city}
            </span>
          </div>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {closed_loans.length > 0 && (
            <button
              type="button"
              onClick={() => window.open(`/api/loans/${closed_loans[0].id}/noc?lang=${lang}`, "_blank")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#a855f7] bg-amber-50 px-3.5 py-2 text-xs font-semibold text-[#8a6a1c] hover:bg-amber-100"
            >
              <Download className="h-3.5 w-3.5" /> NOC Certificate (PDF)
            </button>
          )}
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">{isTa ? "கடன் தொகை" : "Loan Amount"}</p>
          <p className="mt-1 text-xl font-bold text-slate-900">
            {formatINR(
              allLoans.reduce((s, l) => s + Number(l.approved_amount), 0) ||
                Number(customer.requested_loan_amount ?? 0)
            )}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">{isTa ? "பிடித்த வட்டி" : "Interest Taken"}</p>
          <p className="mt-1 text-xl font-bold text-amber-700">
            {formatINR(
              allLoans.reduce((s, l) => s + Number(l.advance_interest), 0)
            )}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">{isTa ? "மொத்த செலுத்தியது" : "Total Paid"}</p>
          <p className="mt-1 text-xl font-bold text-emerald-700">
            {formatINR(
              allLoans.reduce((s, l) => s + Number(l.total_paid), 0)
            )}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">{isTa ? "மீதி நிலுவை" : "Remaining Balance"}</p>
          <p className="mt-1 text-xl font-bold text-blue-700">
            {formatINR(total_outstanding)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">{isTa ? "தாமதத் தொகை" : "Overdue Amount"}</p>
          <p className="mt-1 text-xl font-bold text-red-600">{formatINR(overdue_amount)}</p>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {closed_loans.length > 0 && (
            <button
              type="button"
              onClick={() => window.open(`/api/loans/${closed_loans[0].id}/noc?lang=${lang}`, "_blank")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#a855f7] bg-amber-50 px-3.5 py-2 text-xs font-semibold text-[#8a6a1c] hover:bg-amber-100"
            >
              <Download className="h-3.5 w-3.5" /> NOC Certificate (PDF)
            </button>
          )}
        </div>
      </div>

      {(customer.requested_loan_amount || customer.family_details || customer.id_proof_type || customer.id_proof_reference) && (
        <div className="grid grid-cols-1 gap-5 rounded-xl border border-slate-200 bg-white p-5 lg:grid-cols-3">
          <div className="rounded-xl bg-slate-50/70 p-4 border border-slate-100">
            <p className="text-xs font-medium text-slate-500">{isTa ? "கோரிய கடன் தொகை" : "Requested Loan Amount"}</p>
            <p className="mt-1.5 text-xl font-bold text-slate-900">
              {customer.requested_loan_amount
                ? formatINR(customer.requested_loan_amount)
                : "-"}
            </p>
          </div>

          <div className="rounded-xl bg-slate-50/70 p-4 border border-slate-100">
            <p className="text-xs font-medium text-slate-500">{isTa ? "குடும்ப விவரம்" : "Family Details"}</p>
            {customer.family_details ? (
              <div className="mt-2 space-y-1.5">
                {customer.family_details.split("|").map((item, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200/80"
                  >
                    {item.trim()}
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-1.5 text-sm text-slate-400">—</p>
            )}
          </div>

          <div className="rounded-xl bg-slate-50/70 p-4 border border-slate-100">
            <p className="text-xs font-medium text-slate-500">{isTa ? "KYC ஆவணங்கள்" : "KYC Documents"}</p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() =>
                  setViewDoc({
                    label: "Aadhaar Document",
                    url: `/api/customers/${customer.id}/documents/aadhaar`,
                  })
                }
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors ${
                  customer.id_proof_type
                    ? "border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100"
                    : "border-slate-200 bg-white text-slate-400 hover:bg-slate-50"
                }`}
              >
                <FileText className="h-3.5 w-3.5 shrink-0" /> Aadhaar
              </button>
              <button
                type="button"
                onClick={() =>
                  setViewDoc({
                    label: "PAN Document",
                    url: `/api/customers/${customer.id}/documents/pan`,
                  })
                }
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors ${
                  customer.id_proof_reference
                    ? "border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100"
                    : "border-slate-200 bg-white text-slate-400 hover:bg-slate-50"
                }`}
              >
                <FileText className="h-3.5 w-3.5 shrink-0" /> PAN
              </button>
              <button
                type="button"
                onClick={() =>
                  setViewDoc({
                    label: "Cheque Book",
                    url: `/api/customers/${customer.id}/documents/cheque_book`,
                  })
                }
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <FileText className="h-3.5 w-3.5 shrink-0" /> Cheque Book
              </button>
              <button
                type="button"
                onClick={() =>
                  setViewDoc({
                    label: "Loan Agreement",
                    url: `/api/customers/${customer.id}/documents/loan_agreement`,
                  })
                }
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <FileText className="h-3.5 w-3.5 shrink-0" /> Loan Agreement
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Active Loans */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="mb-3 text-base font-semibold text-slate-900">{isTa ? "செயலில் உள்ள கடன்கள்" : "Active Loans"}</h2>
        {active_loans.length === 0 ? (
          <p className="text-sm text-slate-500">{isTa ? "செயலில் உள்ள கடன்கள் இல்லை." : "No active loans."}</p>
        ) : (
          <div className="space-y-3">
            {active_loans.map((l) => {
              const pct =
                Number(l.approved_amount) > 0
                  ? Math.min(100, Math.round((Number(l.total_paid) / Number(l.approved_amount)) * 100))
                  : 0;
              return (
                <div
                  key={l.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700">
                        {l.loan_code}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          customer.is_active
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-red-100 text-red-700"
                        }`}
                      >
                        {customer.is_active ? l.status : isTa ? "செயலற்றது" : "INACTIVE"}
                      </span>
            </div>
                    <span className="text-xs text-slate-500">
                      Maturity: <strong className="text-slate-700">{formatDate(l.maturity_date)}</strong>
                    </span>
            </div>

                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-sm">
                    <div>
                      <p className="text-xs text-slate-500">Approved</p>
                      <p className="font-semibold text-slate-900">{formatINR(l.approved_amount)}</p>
            </div>
                    <div>
                      <p className="text-xs text-slate-500">Daily Installment</p>
                      <p className="font-semibold text-slate-900">{formatINR(l.daily_installment)}</p>
            </div>
                    <div>
                      <p className="text-xs text-slate-500">Paid</p>
                      <p className="font-semibold text-emerald-700">{formatINR(l.total_paid)}</p>
            </div>
                    <div>
                      <p className="text-xs text-slate-500">Outstanding</p>
                      <p className="font-bold text-blue-700">{formatINR(l.outstanding_balance)}</p>
            </div>
            </div>

                  <div>
                    <div className="mb-1 flex justify-between text-xs text-slate-500">
                      <span>{isTa ? "திருப்பிச் செலுத்தும் முன்னேற்றம்" : "Repayment Progress"}</span>
                      <span className="font-semibold text-slate-700">{pct}%</span>
            </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className="h-full rounded-full bg-emerald-500 transition-all"
                        style={{ width: `${pct}%` }}
                      />
            </div>
            </div>
            </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Real-time 100-Day Collection Calendar */}
      {scheduleLoan && schedule && (
        <CollectionCalendar
          loanCode={scheduleLoan.loan_code}
          durationDays={schedule?.length || 100}
          installments={schedule}
          onMonthChange={(key, label) => {
            setActiveMonthKey(key);
            setActiveMonthLabel(label);
          }}
          onSelectInstallment={(inst) => {
            setCollectLoan(scheduleLoan);
            setPaymentDate(inst.due_date);
            setAmount(
              inst.status === "PAID"
                ? inst.amount_paid
                : inst.status === "SKIPPED"
                  ? inst.due_amount
                  : inst.remaining_due
            );
            setIsPaidChecked(true);
            setMethod("Cash");
            setPayError(null);
          }}
        />
      )}

      {/* Month-wise Payment History */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        {(() => {
          const skippedDateSet = new Set(
            (schedule ?? []).filter((inst) => inst.status === "SKIPPED").map((inst) => inst.due_date)
          );
          const validPayments = recent_payments.filter(
            (p) => !p.is_reversed && !skippedDateSet.has(p.payment_date)
          );
          const rawMonthPayments = activeMonthKey
            ? validPayments.filter((p) => p.payment_date.startsWith(activeMonthKey))
            : validPayments;
          const seenDates = new Set<string>();
          const monthPayments = rawMonthPayments.filter((p) => {
            if (seenDates.has(p.payment_date)) return false;
            seenDates.add(p.payment_date);
            return true;
          });
          const paidDateSet = new Set(monthPayments.map((p) => p.payment_date));
          const todayIso = new Date().toISOString().slice(0, 10);
          const monthScheduleEvents = (schedule ?? []).filter((inst) => {
            if (activeMonthKey && !inst.due_date.startsWith(activeMonthKey)) return false;
            if (paidDateSet.has(inst.due_date)) return false;
            if (inst.status === "PAID" || inst.status === "SKIPPED" || inst.status === "PARTIAL") return true;
            if (inst.status === "PENDING" && inst.due_date <= todayIso) return true;
            return false;
          });
          const totalEntries = monthPayments.length + monthScheduleEvents.length;
          const monthTotal = monthPayments.reduce((sum, p) => sum + Number(p.amount), 0);

          return (
            <>
              <button type="button" onClick={() => setShowPaymentHistory((p) => !p)} className="flex w-full flex-wrap items-center justify-between gap-2 text-left">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    {isTa ? "கட்டண வரலாறு" : "Payment History"} {activeMonthLabel ? `— ${activeMonthLabel}` : ""}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {isTa
                      ? `இந்த மாதத்தில் ${totalEntries} பதிவுகள்`
                      : `${totalEntries} entr${totalEntries === 1 ? "y" : "ies"} in this month`}
                  </p>
            </div>
                <div className="rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700">
                  {isTa ? "மாத மொத்தம்" : "Month Total"}: {formatINR(monthTotal)}</div><span className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50">{showPaymentHistory ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}</span></button>{showPaymentHistory && (<div className="mt-4 border-t border-slate-100 pt-4">

              {totalEntries === 0 ? (
                <p className="py-4 text-center text-sm text-slate-500">
                  No payments recorded in {activeMonthLabel || "this month"}.
                </p>
              ) : (
                <div className="flex flex-col gap-2.5">
                  {monthScheduleEvents.map((inst) => (
                    <div
                      key={`inst-${inst.id}`}
                      style={{ order: Number(inst.due_date.replace(/-/g, "")) }}
                      className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 ${
                        inst.status === "PAID"
                          ? "border-emerald-200 bg-emerald-50/40"
                          : inst.status === "SKIPPED"
                            ? "border-slate-200 bg-slate-50"
                            : inst.status === "PARTIAL"
                              ? "border-amber-200 bg-amber-50/40"
                              : "border-red-200 bg-red-50/40"
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div className="rounded-lg bg-white px-3 py-1.5 text-center border border-slate-200">
                          <p className="text-xs font-bold text-slate-900">
                            {formatDate(inst.due_date)}
                          </p>
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-slate-900">
                            {inst.status === "PAID"
                              ? isTa ? "செலுத்தப்பட்டது" : "Paid"
                              : inst.status === "SKIPPED"
                                ? isTa ? "தவிர்க்கப்பட்டது (Skip)" : "Skipped Day"
                                : inst.status === "PARTIAL"
                                  ? isTa ? "பகுதி கட்டணம்" : "Partial Payment"
                                  : isTa ? "செலுத்தப்படவில்லை" : "Not Paid"}
                          </p>
                          <p className="font-mono text-xs text-slate-500">
                            #{inst.installment_number}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <span
                          className={`text-base font-bold ${
                            inst.status === "PAID"
                              ? "text-emerald-700"
                              : inst.status === "SKIPPED"
                                ? "text-slate-600"
                                : inst.status === "PARTIAL"
                                  ? "text-amber-700"
                                  : "text-red-600"
                          }`}
                        >
                          {inst.status === "PAID"
                            ? formatINR(inst.amount_paid)
                            : inst.status === "SKIPPED"
                              ? formatINR(0)
                              : inst.status === "PARTIAL"
                                ? formatINR(inst.amount_paid)
                                : formatINR(inst.remaining_due)}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                            inst.status === "PAID"
                              ? "bg-emerald-100 text-emerald-700"
                              : inst.status === "SKIPPED"
                                ? "bg-slate-200 text-slate-700"
                                : inst.status === "PARTIAL"
                                  ? "bg-amber-100 text-amber-700"
                                  : "bg-red-100 text-red-700"
                          }`}
                        >
                          {inst.status === "PAID"
                            ? isTa ? "செலுத்தப்பட்டது" : "Paid"
                            : inst.status === "SKIPPED"
                              ? isTa ? "தவிர்க்கப்பட்டது" : "Skipped"
                              : inst.status === "PARTIAL"
                                ? isTa ? "பகுதி" : "Partial"
                                : isTa ? "நிலுவை" : "Not Paid"}
                        </span>
                      </div>
                    </div>
                  ))}
                  {monthPayments.map((p) => (
                    <div
                      key={p.id}
                      style={{ order: Number(p.payment_date.replace(/-/g, "")) }}
                      className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 ${
                        p.is_reversed
                          ? "border-red-200 bg-red-50/40"
                          : "border-slate-200 bg-slate-50/50"
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div className="rounded-lg bg-white px-3 py-1.5 text-center border border-slate-200">
                          <p className="text-xs font-bold text-slate-900">
                            {formatDate(p.payment_date)}
                          </p>
            </div>
                        <div>
                          <p className="text-sm font-semibold text-slate-900">
                            {p.is_reversed
                              ? isTa ? "கட்டணம் ரத்து செய்யப்பட்டது" : "Payment Reversed"
                              : isTa ? `${p.payment_method} மூலம் செலுத்தப்பட்டது` : `Paid via ${p.payment_method}`}
                          </p>
                          <p className="font-mono text-xs text-slate-500">
                            {p.receipt_number}
                          </p>
            </div>
            </div>

                      <div className="flex items-center gap-3">
                        <span
                          className={`text-base font-bold ${
                            p.is_reversed
                              ? "text-red-600 line-through"
                              : "text-emerald-700"
                          }`}
                        >
                          {formatINR(p.amount)}
                        </span>
                        {p.is_reversed ? (
                          <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-medium text-red-700">
                            {isTa ? "ரத்து" : "Reversed"}
                          </span>
                        ) : (
                          <>
                            <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                              {isTa ? "செலுத்தப்பட்டது" : "Paid"}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleReverse(p.id)}
                              disabled={reverseMutation.isPending}
                              className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
                            >
                              <RotateCcw className="h-3 w-3" />
                              {isTa ? "ரத்து செய்" : "Reverse"}
                            </button>
                          </>
                        )}
            </div>
            </div>
                  ))}
            </div>
              )}
                </div>
              )}
            </>
          );
        })()}
      </div>

      {/* Collect Payment Modal */}
      {collectLoan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-slate-900">
              Collect Payment — {collectLoan.loan_code}
            </h2>
            <p className="text-xs text-slate-500">
              {customer.full_name} • Outstanding: {formatINR(collectLoan.outstanding_balance)}
            </p>

            {payError && (
              <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {payError}
            </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!isPaidChecked) {
                  unpayMutation.mutate({ loanId: collectLoan.id, date: paymentDate });
                  return;
                }
                payMutation.mutate(collectLoan.id);
              }}
              className="mt-4 space-y-3"
            >
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Collection Date *
                </label>
                <input
                  type="date"
                  required
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
            </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Amount Received (₹) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={isPaidChecked ? "0.01" : "0"}
                  required={isPaidChecked}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
            </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Payment Method *
                </label>
                <select
                  value={method}
                  onChange={(e) =>
                    setMethod(e.target.value as "Cash" | "UPI" | "Bank Transfer")
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="Cash">Cash</option>
                  <option value="UPI">UPI</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                </select>
            </div>

              <div className="flex items-center gap-6 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5">
                <label className="flex items-center gap-2 text-sm font-medium text-emerald-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isPaidChecked}
                    onChange={() => setIsPaidChecked(true)}
                    className="h-4 w-4 rounded border-slate-300 text-emerald-600"
                  />
                  Paid
                </label>
                <label className="flex items-center gap-2 text-sm font-medium text-red-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={!isPaidChecked}
                    onChange={() => {
                      setIsPaidChecked(false);
                      setAmount("0.00");
                    }}
                    className="h-4 w-4 rounded border-slate-300 text-red-600"
                  />
                  Unpaid (Amount Not Yet Paid)
                </label>
            </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => skipMutation.mutate({ loanId: collectLoan.id, date: paymentDate })}
                  disabled={skipMutation.isPending}
                  className="mr-auto rounded-lg bg-slate-600 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-50"
                >
                  {skipMutation.isPending ? "Skipping..." : isTa ? "தவிர் (₹0.00)" : "Skip (₹0.00)"}
                </button>
                <button
                  type="button"
                  onClick={() => setCollectLoan(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  {isTa ? "ரத்து" : "Cancel"}
                </button>
                <button
                  type="submit"
                  disabled={payMutation.isPending}
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {payMutation.isPending ? "Saving..." : "Save"}
                </button>
            </div>
            </form>
          </div>
        </div>
      )}

      {/* Document Viewer Modal */}
      {viewDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="flex h-[85vh] w-full max-w-3xl flex-col rounded-2xl bg-white p-5 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 className="text-base font-bold text-slate-900">{viewDoc.label}</h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setViewDoc(null)}
                  className="rounded-lg bg-slate-900 px-3 py-1 text-xs font-medium text-white"
                >
                  Close
                </button>
            </div>
            </div>
            <div className="mt-3 flex-1 overflow-auto rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center">
              {docState.loading ? (
                <p className="text-sm text-slate-500">Loading document...</p>
              ) : docState.notFound || !docState.blobUrl ? (
                <div className="text-center p-6">
                  <FileText className="mx-auto h-10 w-10 text-slate-300" />
                  <p className="mt-2 text-sm font-medium text-slate-600">
                    Document not uploaded yet
                  </p>
                </div>
              ) : docState.isImage ? (
                <img
                  src={docState.blobUrl}
                  alt={viewDoc.label}
                  className="max-h-full max-w-full object-contain"
                />
              ) : (
                <iframe
                  src={docState.blobUrl}
                  title={viewDoc.label}
                  className="h-full w-full"
                />
              )}
            </div>
          </div>
        </div>
      )}
      {/* Repeat / New Loan Modal */}
      {newLoanOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-slate-900">
              New 100-Day Loan — {customer.full_name}
            </h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                newLoanMutation.mutate();
              }}
              className="mt-4 space-y-3"
            >
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Approved Loan Amount (₹) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  required
                  value={newLoanAmount}
                  onChange={(e) => setNewLoanAmount(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Advance Interest Deduction (₹) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={newLoanInterest}
                  onChange={(e) => setNewLoanInterest(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setNewLoanOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={newLoanMutation.isPending}
                  className="rounded-lg bg-[#5b21b6] px-4 py-2 text-sm font-semibold text-white hover:bg-[#6d28d9]"
                >
                  {newLoanMutation.isPending ? "Creating..." : "Create & Activate"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
