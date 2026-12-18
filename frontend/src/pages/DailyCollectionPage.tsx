import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { IndianRupee, Printer, Search } from "lucide-react";
import { apiFetch, ApiError } from "@/api/client";
import type {
  DailyCollectionRow,
  DailyCollectionSummary,
  PaymentResponse,
} from "@/types";
import { formatDate, formatINR } from "@/utils/format";

export function DailyCollectionPage() {
  const queryClient = useQueryClient();
  const [viewDate, setViewDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [search, setSearch] = useState("");
  const [selectedRow, setSelectedRow] = useState<DailyCollectionRow | null>(null);
  const [paymentDate, setPaymentDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<"Cash" | "UPI" | "Bank Transfer">("Cash");
  const [payError, setPayError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<PaymentResponse | null>(null);

  const { data, isLoading } = useQuery<DailyCollectionSummary>({
    queryKey: ["collections", viewDate],
    queryFn: () =>
      apiFetch<DailyCollectionSummary>(
        `/api/collections/today?collection_date=${viewDate}`
      ),
  });

  const payMutation = useMutation({
    mutationFn: (loanId: number) =>
      apiFetch<PaymentResponse>(`/api/loans/${loanId}/payments`, {
        method: "POST",
        headers: {
          "Idempotency-Key": `ui-${loanId}-${Date.now()}`,
        },
        body: JSON.stringify({
          amount: Number(amount).toFixed(2),
          payment_date: paymentDate,
          payment_method: method,
        }),
      }),
    onSuccess: (res) => {
      setViewDate(res.payment_date);
      queryClient.invalidateQueries({ queryKey: ["collections"] });
      queryClient.invalidateQueries({ queryKey: ["loans"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      setSelectedRow(null);
      setReceipt(res);
    },
    onError: (err) => {
      setPayError(err instanceof ApiError ? err.message : "Failed to record payment");
    },
  });

  const openPayModal = (row: DailyCollectionRow) => {
    setSelectedRow(row);
    setPaymentDate(new Date().toISOString().slice(0, 10));
    setAmount(
      Number(row.total_payable) > 0 ? row.total_payable : row.daily_installment
    );
    setMethod("Cash");
    setPayError(null);
  };

  const filteredRows = (data?.rows ?? []).filter((r) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      r.customer_name.toLowerCase().includes(q) ||
      r.customer_code.toLowerCase().includes(q) ||
      r.loan_code.toLowerCase().includes(q) ||
      r.mobile_number.includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Daily Collection</h1>
          <p className="text-sm text-slate-500">
            Collection sheet for {data ? formatDate(data.collection_date) : formatDate(viewDate)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-xs font-medium text-slate-600">Date:</label>
          <input
            type="date"
            value={viewDate}
            onChange={(e) => setViewDate(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
          />
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-6">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Today's Scheduled</p>
          <p className="mt-1 text-lg font-bold text-slate-900">
            {formatINR(data?.scheduled_collection ?? 0)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Previous Overdue</p>
          <p className="mt-1 text-lg font-bold text-red-600">
            {formatINR(data?.previous_overdue ?? 0)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Total Payable</p>
          <p className="mt-1 text-lg font-bold text-blue-700">
            {formatINR(data?.total_currently_payable ?? 0)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Collected Today</p>
          <p className="mt-1 text-lg font-bold text-emerald-700">
            {formatINR(data?.amount_collected_today ?? 0)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Pending</p>
          <p className="mt-1 text-lg font-bold text-amber-600">
            {data?.pending_customers_count ?? 0}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Paid Today</p>
          <p className="mt-1 text-lg font-bold text-emerald-700">
            {data?.paid_customers_count ?? 0}
          </p>
        </div>
      </div>

      {/* Search */}
      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search customer, mobile, or loan ID..."
          className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm"
        />
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {isLoading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading collection sheet...</div>
        ) : filteredRows.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">No active loans to collect.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Loan ID</th>
                  <th className="px-4 py-3">Daily</th>
                  <th className="px-4 py-3">Prev Overdue</th>
                  <th className="px-4 py-3">Total Payable</th>
                  <th className="px-4 py-3">Received Today</th>
                  <th className="px-4 py-3">Outstanding</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRows.map((r) => (
                  <tr key={r.loan_id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{r.customer_name}</p>
                      <p className="text-xs text-slate-500">
                        {r.customer_code} • {r.mobile_number}
                      </p>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-blue-700">
                      {r.loan_code}
                    </td>
                    <td className="px-4 py-3">{formatINR(r.daily_installment)}</td>
                    <td className="px-4 py-3 text-red-600">{formatINR(r.previous_overdue)}</td>
                    <td className="px-4 py-3 font-semibold">{formatINR(r.total_payable)}</td>
                    <td className="px-4 py-3 text-emerald-700">
                      {formatINR(r.amount_received_today)}
                    </td>
                    <td className="px-4 py-3">{formatINR(r.outstanding_balance)}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          r.status === "PAID"
                            ? "bg-emerald-50 text-emerald-700"
                            : r.status === "OVERDUE"
                              ? "bg-red-50 text-red-700"
                              : "bg-amber-50 text-amber-700"
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openPayModal(r)}
                        className="inline-flex items-center gap-1 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800"
                      >
                        <IndianRupee className="h-3.5 w-3.5" /> Collect
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Record Payment Modal */}
      {selectedRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-slate-900">
              Record Payment — {selectedRow.loan_code}
            </h2>
            <p className="text-xs text-slate-500">
              {selectedRow.customer_name} • Outstanding: {formatINR(selectedRow.outstanding_balance)}
            </p>

            {payError && (
              <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {payError}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                payMutation.mutate(selectedRow.loan_id);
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
                  min="0.01"
                  required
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

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedRow(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={payMutation.isPending}
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {payMutation.isPending ? "Saving..." : "Confirm Payment"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Receipt Modal */}
      {receipt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="border-b border-slate-200 pb-3 text-center">
              <h2 className="text-lg font-bold text-slate-900">FinanceBook 100</h2>
              <p className="text-xs text-slate-500">Payment Receipt</p>
            </div>
            <div className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500">Receipt No</span>
                <span className="font-mono font-semibold">{receipt.receipt_number}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Date</span>
                <span>{formatDate(receipt.payment_date)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Amount Paid</span>
                <span className="font-bold text-emerald-700">{formatINR(receipt.amount)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Method</span>
                <span>{receipt.payment_method}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Remaining Balance</span>
                <span className="font-semibold">{formatINR(receipt.outstanding_after_payment)}</span>
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2 print:hidden">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium"
              >
                <Printer className="h-4 w-4" /> Print
              </button>
              <button
                type="button"
                onClick={() => setReceipt(null)}
                className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
