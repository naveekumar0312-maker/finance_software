import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2 } from "lucide-react";
import { apiFetch, ApiError } from "@/api/client";
import type { CustomerListResponse, Loan } from "@/types";
import { formatINR } from "@/utils/format";

export function CreateLoanPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const today = new Date().toISOString().slice(0, 10);
  const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);

  const [customerId, setCustomerId] = useState("");
  const [approvedAmount, setApprovedAmount] = useState("100000");
  const [advanceInterest, setAdvanceInterest] = useState("12000");
  const [disbursementDate, setDisbursementDate] = useState(today);
  const [firstCollectionDate, setFirstCollectionDate] = useState(tomorrow);
  const [disbursementMethod, setDisbursementMethod] = useState("Cash");
  const [referenceNumber, setReferenceNumber] = useState("");
  const [notes, setNotes] = useState("");
  const [disclosureText, setDisclosureText] = useState(
    "100 consecutive calendar days daily collection (Sundays & holidays included). Advance interest deducted at disbursement."
  );
  const [activateImmediately, setActivateImmediately] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const { data: customersData } = useQuery<CustomerListResponse>({
    queryKey: ["customers", "active-select"],
    queryFn: () => apiFetch<CustomerListResponse>("/api/customers?is_active=true&limit=200"),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch<Loan>("/api/loans", {
        method: "POST",
        body: JSON.stringify({
          customer_id: Number(customerId),
          approved_amount: Number(approvedAmount).toFixed(2),
          advance_interest: Number(advanceInterest).toFixed(2),
          disbursement_date: disbursementDate,
          first_collection_date: firstCollectionDate || null,
          disbursement_method: disbursementMethod,
          reference_number: referenceNumber || null,
          notes: notes || null,
          disclosure_text: disclosureText || null,
          activate_immediately: activateImmediately,
        }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["loans"] });
      navigate("/loans");
    },
    onError: (err) => {
      setError(err instanceof ApiError ? err.message : "Failed to create loan");
    },
  });

  const approvedNum = Math.max(0, Number(approvedAmount) || 0);
  const interestNum = Math.max(0, Number(advanceInterest) || 0);
  const netDisbursement = Math.max(0, approvedNum - interestNum);
  const dailyInstallment = approvedNum / 100;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!customerId) {
      setError("Please select a customer.");
      return;
    }
    createMutation.mutate();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Create Finance</h1>
        <p className="text-sm text-slate-500">
          100-day daily collection loan with explicit advance interest deduction
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 lg:col-span-2"
        >
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Customer *
            </label>
            <select
              required
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">Select active customer...</option>
              {customersData?.items.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.customer_code} — {c.full_name} ({c.mobile_number})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Approved Loan Amount (₹) *
              </label>
              <input
                type="number"
                step="0.01"
                min="1"
                required
                value={approvedAmount}
                onChange={(e) => setApprovedAmount(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Advance Interest Deduction (₹) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={advanceInterest}
                onChange={(e) => setAdvanceInterest(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Disbursement Date *
              </label>
              <input
                type="date"
                required
                value={disbursementDate}
                onChange={(e) => setDisbursementDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                First Collection Date *
              </label>
              <input
                type="date"
                required
                value={firstCollectionDate}
                onChange={(e) => setFirstCollectionDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Disbursement Method *
              </label>
              <select
                value={disbursementMethod}
                onChange={(e) => setDisbursementMethod(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="Cash">Cash</option>
                <option value="UPI">UPI</option>
                <option value="Bank Transfer">Bank Transfer</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Reference Number
              </label>
              <input
                type="text"
                value={referenceNumber}
                onChange={(e) => setReferenceNumber(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Loan Disclosure
            </label>
            <textarea
              rows={2}
              value={disclosureText}
              onChange={(e) => setDisclosureText(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Notes
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={activateImmediately}
              onChange={(e) => setActivateImmediately(e.target.checked)}
              className="rounded border-slate-300"
            />
            Activate loan & generate 100 daily installments immediately
          </label>

          <button
            type="submit"
            disabled={createMutation.isPending}
            className="w-full rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
          >
            {createMutation.isPending
              ? "Creating Loan..."
              : activateImmediately
                ? "Create & Activate Loan"
                : "Save as Draft"}
          </button>
        </form>

        {/* Live Summary */}
        <div className="h-fit rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex items-center gap-2 text-slate-900">
            <CheckCircle2 className="h-5 w-5 text-blue-700" />
            <h2 className="text-base font-semibold">Loan Summary Preview</h2>
          </div>

          <div className="space-y-2.5 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-500">Approved Amount</span>
              <span className="font-semibold">{formatINR(approvedNum)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Advance Interest</span>
              <span className="font-semibold text-amber-700">
                - {formatINR(interestNum)}
              </span>
            </div>
            <div className="border-t border-slate-100 pt-2 flex justify-between">
              <span className="font-medium text-slate-700">Net Disbursement</span>
              <span className="font-bold text-emerald-700">
                {formatINR(netDisbursement)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Total Repayment</span>
              <span className="font-semibold">{formatINR(approvedNum)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Duration</span>
              <span className="font-semibold">100 Calendar Days</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Daily Installment</span>
              <span className="font-bold text-blue-700">
                {formatINR(dailyInstallment)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
