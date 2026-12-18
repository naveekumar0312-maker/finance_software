import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RotateCcw, Search } from "lucide-react";
import { apiFetch } from "@/api/client";
import { CustomDatePicker } from "@/components/CustomDatePicker";
import { CustomSelect } from "@/components/CustomSelect";
import { useLanguage } from "@/context/LanguageContext";
import type { LoanListResponse, PaymentResponse } from "@/types";
import { formatDate, formatINR } from "@/utils/format";

export function LedgerPage() {
  const { isTa } = useLanguage();
  const queryClient = useQueryClient();
  const [selectedLoanId, setSelectedLoanId] = useState<string>("");
  const [searchText, setSearchText] = useState<string>("");
  const [fromDate, setFromDate] = useState<string>("");
  const [toDate, setToDate] = useState<string>("");

  const { data: loansData } = useQuery<LoanListResponse>({
    queryKey: ["loans", "ALL"],
    queryFn: () => apiFetch<LoanListResponse>("/api/loans?limit=200"),
  });

  const selectedLoan = loansData?.items.find((l) => String(l.id) === selectedLoanId);

  const { data: payments } = useQuery<PaymentResponse[]>({
    queryKey: ["loan-payments", selectedLoanId],
    queryFn: () => apiFetch<PaymentResponse[]>(`/api/loans/${selectedLoanId}/payments`),
    enabled: Boolean(selectedLoanId),
  });

  const reverseMutation = useMutation({
    mutationFn: ({ paymentId, reason }: { paymentId: number; reason: string }) =>
      apiFetch<PaymentResponse>(`/api/payments/${paymentId}/reverse`, {
        method: "POST",
        body: JSON.stringify({ reason }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["loan-payments", selectedLoanId] });
      queryClient.invalidateQueries({ queryKey: ["loans"] });
    },
  });

  const handleReverse = (paymentId: number) => {
    const reason = window.prompt("Enter reason for reversing this payment:");
    if (reason && reason.trim().length >= 3) {
      reverseMutation.mutate({ paymentId, reason: reason.trim() });
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          {isTa ? "வாடிக்கையாளர் கணக்கு" : "Customer Ledger"}
        </h1>
        <p className="text-sm text-slate-500">
          {isTa
            ? "விரிவான கடன் அறிக்கை, தவணை ஒதுக்கீடு மற்றும் திருத்தங்கள்"
            : "Detailed loan statement, payment allocations, and audited reversals"}
        </p>
      </div>

      <div className="flex flex-wrap items-end gap-4 rounded-xl border border-slate-200 bg-white p-4">
        <div className="min-w-[220px] flex-1">
          <label className="mb-1 block text-xs font-medium text-slate-600">
            Select Customer
          </label>
          <CustomSelect
            value={selectedLoanId}
            onChange={setSelectedLoanId}
            placeholder="Choose a customer..."
            options={(loansData?.items ?? [])
              .filter((l) => {
                if (!searchText.trim()) return true;
                const q = searchText.toLowerCase();
                return (
                  (l.customer_name ?? "").toLowerCase().includes(q) ||
                  l.loan_code.toLowerCase().includes(q)
                );
              })
              .map((l) => ({
                value: String(l.id),
                label: `${l.loan_code} — ${l.customer_name} (${l.status})`,
              }))}
          />
        </div>

        <div className="min-w-[200px] flex-1">
          <label className="mb-1 block text-xs font-medium text-slate-600">
            Search
          </label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Name, Loan ID, or Receipt..."
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">
            From Date
          </label>
          <CustomDatePicker value={fromDate} onChange={setFromDate} className="w-40" />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">
            To Date
          </label>
          <CustomDatePicker value={toDate} onChange={setToDate} className="w-40" />
        </div>
      </div>

      {selectedLoan && (
        <div className="grid grid-cols-2 gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:grid-cols-5">
          <div>
            <p className="text-xs text-slate-500">Approved</p>
            <p className="font-bold">{formatINR(selectedLoan.approved_amount)}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Advance Interest</p>
            <p className="font-bold text-amber-700">{formatINR(selectedLoan.advance_interest)}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Net Disbursed</p>
            <p className="font-bold text-emerald-700">{formatINR(selectedLoan.net_disbursement)}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Daily Installment</p>
            <p className="font-bold">{formatINR(selectedLoan.daily_installment)}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Status</p>
            <p className="font-bold text-blue-700">{selectedLoan.status}</p>
          </div>
        </div>
      )}

      {selectedLoan && (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">Receipt</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Method</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Allocations</th>
                  <th className="px-4 py-3">Outstanding After</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(() => {
                  const filteredPayments = (payments ?? []).filter((p) => {
                    if (fromDate && p.payment_date < fromDate) return false;
                    if (toDate && p.payment_date > toDate) return false;
                    if (searchText.trim()) {
                      const q = searchText.toLowerCase();
                      if (
                        !p.receipt_number.toLowerCase().includes(q) &&
                        !p.payment_method.toLowerCase().includes(q)
                      ) {
                        return false;
                      }
                    }
                    return true;
                  });
                  if (filteredPayments.length === 0) {
                    return (
                      <tr>
                        <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                          No payments found for the selected filters.
                        </td>
                      </tr>
                    );
                  }
                  return filteredPayments.map((p) => (
                    <tr key={p.id} className={p.is_reversed ? "bg-red-50/40" : ""}>
                      <td className="px-4 py-3 font-mono text-xs">{p.receipt_number}</td>
                      <td className="px-4 py-3">{formatDate(p.payment_date)}</td>
                      <td className="px-4 py-3">{p.payment_method}</td>
                      <td className="px-4 py-3 font-semibold">{formatINR(p.amount)}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {p.allocations
                          .map((a) => `#${a.installment_number} (${formatINR(a.allocated_amount)})`)
                          .join(", ")}
                      </td>
                      <td className="px-4 py-3">{formatINR(p.outstanding_after_payment)}</td>
                      <td className="px-4 py-3 text-right">
                        {p.is_reversed ? (
                          <span className="rounded bg-red-100 px-2 py-0.5 text-xs text-red-700">
                            Reversed
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleReverse(p.id)}
                            className="inline-flex items-center gap-1 rounded border border-red-200 px-2 py-1 text-xs text-red-600 hover:bg-red-50"
                          >
                            <RotateCcw className="h-3 w-3" /> Reverse
                          </button>
                        )}
                      </td>
                    </tr>
                  ));
                })()}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
