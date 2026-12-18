import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { apiFetch } from "@/api/client";
import { CustomDatePicker } from "@/components/CustomDatePicker";
import { useLanguage } from "@/context/LanguageContext";
import type { OverdueCustomerRow } from "@/types";
import { formatDate, formatINR } from "@/utils/format";

type AgingBucket = "all" | "1-7" | "8-15" | "16-30" | "30+";

export function OverduePage() {
  const { isTa } = useLanguage();
  const [bucket, setBucket] = useState<AgingBucket>("all");
  const [searchText, setSearchText] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const { data, isLoading } = useQuery<OverdueCustomerRow[]>({
    queryKey: ["overdue", bucket],
    queryFn: () => {
      const params = new URLSearchParams();
      if (bucket === "1-7") {
        params.set("min_days", "1");
        params.set("max_days", "7");
      } else if (bucket === "8-15") {
        params.set("min_days", "8");
        params.set("max_days", "15");
      } else if (bucket === "16-30") {
        params.set("min_days", "16");
        params.set("max_days", "30");
      } else if (bucket === "30+") {
        params.set("min_days", "31");
      }
      const qs = params.toString();
      return apiFetch<OverdueCustomerRow[]>(`/api/overdue${qs ? `?${qs}` : ""}`);
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          {isTa ? "நிலுவை & தாமதம்" : "Pending & Overdue"}
        </h1>
        <p className="text-sm text-slate-500">
          {isTa
            ? "அபராதம் இல்லாமல் தாமதமான தவணைகளைக் கண்காணிக்கவும்"
            : "Track overdue installments and aging buckets without automatic penalties"}
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {(
          [
            { key: "all", label: isTa ? "அனைத்து தாமதம்" : "All Overdue" },
            { key: "1-7", label: isTa ? "1–7 நாட்கள்" : "1–7 Days" },
            { key: "8-15", label: isTa ? "8–15 நாட்கள்" : "8–15 Days" },
            { key: "16-30", label: isTa ? "16–30 நாட்கள்" : "16–30 Days" },
            { key: "30+", label: isTa ? "30 நாட்களுக்கு மேல்" : "Above 30 Days" },
          ] as const
        ).map((b) => (
          <button
            key={b.key}
            type="button"
            onClick={() => setBucket(b.key)}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
              bucket === b.key
                ? "bg-red-600 text-white"
                : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            {b.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex sm:flex-wrap sm:items-end sm:gap-4">
        <div className="col-span-2 sm:min-w-[220px] sm:flex-1">
          <label className="mb-1 block text-xs font-medium text-slate-600">{isTa ? "தேடு" : "Search"}</label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder={isTa ? "வாடிக்கையாளர், கைபேசி அல்லது கடன் எண்..." : "Customer, mobile, or Loan ID..."}
              className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm"
            />
          </div>
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">{isTa ? "தொடக்க தேதி" : "Start Date"}</label>
          <CustomDatePicker value={startDate} onChange={setStartDate} className="w-full sm:w-40" />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">{isTa ? "முடிவு தேதி" : "End Date"}</label>
          <CustomDatePicker value={endDate} onChange={setEndDate} className="w-full sm:w-40" />
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {isLoading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading overdue accounts...</div>
        ) : !data || data.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">No overdue accounts found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Loan ID</th>
                  <th className="px-4 py-3">Overdue Amount</th>
                  <th className="px-4 py-3">Oldest Unpaid</th>
                  <th className="px-4 py-3">Overdue Days</th>
                  <th className="px-4 py-3">Total Outstanding</th>
                  <th className="px-4 py-3">Last Payment</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data
                  .filter((r) => {
                    if (startDate && r.oldest_unpaid_due_date < startDate) return false;
                    if (endDate && r.oldest_unpaid_due_date > endDate) return false;
                    if (searchText.trim()) {
                      const q = searchText.toLowerCase();
                      if (
                        !r.customer_name.toLowerCase().includes(q) &&
                        !r.mobile_number.includes(q) &&
                        !r.loan_code.toLowerCase().includes(q)
                      ) {
                        return false;
                      }
                    }
                    return true;
                  })
                  .map((r) => (
                  <tr key={r.loan_id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <Link
                        to={`/customers/${r.customer_id}`}
                        className="font-medium text-slate-900 hover:text-blue-700"
                      >
                        {r.customer_name}
                      </Link>
                      <p className="text-xs text-slate-500">{r.mobile_number}</p>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-blue-700">
                      {r.loan_code}
                    </td>
                    <td className="px-4 py-3 font-bold text-red-600">
                      {formatINR(r.overdue_amount)}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      #{r.oldest_unpaid_installment_number} ({formatDate(r.oldest_unpaid_due_date)})
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-700">
                        {r.overdue_days} days
                      </span>
                    </td>
                    <td className="px-4 py-3 font-medium">{formatINR(r.total_outstanding)}</td>
                    <td className="px-4 py-3 text-slate-500">
                      {r.last_payment_date ? formatDate(r.last_payment_date) : "Never"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
