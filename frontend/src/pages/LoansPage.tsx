import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Calendar, Play, Plus } from "lucide-react";
import { apiFetch } from "@/api/client";
import type { Loan, LoanInstallment, LoanListResponse } from "@/types";
import { formatDate, formatINR } from "@/utils/format";

export function LoansPage() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<"ACTIVE" | "DRAFT" | "CLOSED" | "ALL">("ACTIVE");
  const [scheduleLoan, setScheduleLoan] = useState<Loan | null>(null);

  const { data, isLoading } = useQuery<LoanListResponse>({
    queryKey: ["loans", statusFilter],
    queryFn: () => {
      const qs = statusFilter === "ALL" ? "" : `?status=${statusFilter}`;
      return apiFetch<LoanListResponse>(`/api/loans${qs}`);
    },
  });

  const { data: schedule } = useQuery<LoanInstallment[]>({
    queryKey: ["loan-schedule", scheduleLoan?.id],
    queryFn: () => apiFetch<LoanInstallment[]>(`/api/loans/${scheduleLoan!.id}/schedule`),
    enabled: Boolean(scheduleLoan),
  });

  const activateMutation = useMutation({
    mutationFn: (loanId: number) =>
      apiFetch<Loan>(`/api/loans/${loanId}/activate`, { method: "POST" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["loans"] });
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Loans</h1>
          <p className="text-sm text-slate-500">
            Active, draft, and closed 100-day finance accounts
          </p>
        </div>
        <Link
          to="/loans/new"
          className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800"
        >
          <Plus className="h-4 w-4" />
          Create Finance
        </Link>
      </div>

      <div className="flex gap-2">
        {(["ACTIVE", "DRAFT", "CLOSED", "ALL"] as const).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setStatusFilter(s)}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
              statusFilter === s
                ? "bg-blue-700 text-white"
                : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {isLoading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading loans...</div>
        ) : !data || data.items.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">No loans found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">Loan ID</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Approved</th>
                  <th className="px-4 py-3">Net Disbursed</th>
                  <th className="px-4 py-3">Daily</th>
                  <th className="px-4 py-3">Maturity</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.items.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-blue-700">
                      {l.loan_code}
                    </td>
                    <td className="px-4 py-3">
                      <Link
                        to={`/customers/${l.customer_id}`}
                        className="font-medium text-slate-900 hover:text-blue-700"
                      >
                        {l.customer_name}
                      </Link>
                    </td>
                    <td className="px-4 py-3">{formatINR(l.approved_amount)}</td>
                    <td className="px-4 py-3 text-emerald-700">{formatINR(l.net_disbursement)}</td>
                    <td className="px-4 py-3 font-medium">{formatINR(l.daily_installment)}</td>
                    <td className="px-4 py-3">{formatDate(l.maturity_date)}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          l.status === "ACTIVE"
                            ? "bg-emerald-50 text-emerald-700"
                            : l.status === "DRAFT"
                              ? "bg-amber-50 text-amber-700"
                              : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {l.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right space-x-2">
                      {l.status === "DRAFT" && (
                        <button
                          type="button"
                          onClick={() => activateMutation.mutate(l.id)}
                          className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-700"
                        >
                          <Play className="h-3 w-3" /> Activate
                        </button>
                      )}
                      {l.status !== "DRAFT" && (
                        <button
                          type="button"
                          onClick={() => setScheduleLoan(l)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Calendar className="h-3 w-3" /> Schedule
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 100-Day Schedule Modal */}
      {scheduleLoan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  100-Day Schedule — {scheduleLoan.loan_code}
                </h2>
                <p className="text-xs text-slate-500">{scheduleLoan.customer_name}</p>
              </div>
              <button
                type="button"
                onClick={() => setScheduleLoan(null)}
                className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-medium"
              >
                Close
              </button>
            </div>
            <div className="mt-4 flex-1 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2">#</th>
                    <th className="px-3 py-2">Due Date</th>
                    <th className="px-3 py-2">Due</th>
                    <th className="px-3 py-2">Paid</th>
                    <th className="px-3 py-2">Remaining</th>
                    <th className="px-3 py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {schedule?.map((inst) => (
                    <tr key={inst.id}>
                      <td className="px-3 py-2 font-mono">{inst.installment_number}</td>
                      <td className="px-3 py-2">{formatDate(inst.due_date)}</td>
                      <td className="px-3 py-2">{formatINR(inst.due_amount)}</td>
                      <td className="px-3 py-2 text-emerald-700">{formatINR(inst.amount_paid)}</td>
                      <td className="px-3 py-2">{formatINR(inst.remaining_due)}</td>
                      <td className="px-3 py-2">{inst.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
