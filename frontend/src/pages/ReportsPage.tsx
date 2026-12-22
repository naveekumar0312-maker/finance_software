import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronUp, Download } from "lucide-react";
import { apiFetch } from "@/api/client";
import { CustomDatePicker } from "@/components/CustomDatePicker";
import { CustomSelect } from "@/components/CustomSelect";
import { useLanguage } from "@/context/LanguageContext";
import type { CustomerListResponse } from "@/types";
import { formatDate, formatINR } from "@/utils/format";

interface CollectionReport {
  start_date: string;
  end_date: string;
  total_collected: string;
  method_summary: { payment_method: string; count: number; total_amount: string }[];
  rows: {
    receipt_number: string;
    payment_date: string;
    customer_code: string;
    customer_name: string;
    loan_code: string;
    payment_method: string;
    amount: string;
  }[];
}

export function ReportsPage() {
  const { lang, isTa } = useLanguage();
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [showCollections, setShowCollections] = useState(false);

  const { data: customersData } = useQuery<CustomerListResponse>({
    queryKey: ["customers", "report-select"],
    queryFn: () => apiFetch<CustomerListResponse>("/api/customers?is_active=true&limit=200"),
  });

  const { data } = useQuery<CollectionReport>({
    queryKey: ["reports", "collections", startDate, endDate, customerId],
    queryFn: () => {
      const params = new URLSearchParams();
      if (startDate) params.set("start_date", startDate);
      if (endDate) params.set("end_date", endDate);
      if (customerId) params.set("customer_id", customerId);
      const qs = params.toString();
      return apiFetch<CollectionReport>(`/api/reports/collections${qs ? `?${qs}` : ""}`);
    },
  });

  const downloadExport = (reportType: string, format: "xlsx" | "pdf") => {
    const params = new URLSearchParams({
      report_type: reportType,
      format,
      lang,
    });
    if (startDate) params.set("start_date", startDate);
    if (endDate) params.set("end_date", endDate);
    if (customerId) params.set("customer_id", customerId);
    window.open(`/api/reports/export?${params.toString()}`, "_blank");
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          {isTa ? "அறிக்கைகள் & ஏற்றுமதி" : "Reports & Exports"}
        </h1>
        <p className="text-sm text-slate-500">
          {isTa
            ? "PDF அறிக்கையைப் பதிவிறக்க வாடிக்கையாளரைத் தேர்ந்தெடுக்கவும்"
            : "Select a customer to download their PDF statement"}
        </p>
      </div>

      {/* Date Range & Customer Filter */}
      <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex sm:flex-wrap sm:items-end sm:gap-4">
        <div className="col-span-2 sm:col-span-1">
          <label className="mb-1 block text-xs font-medium text-slate-600">
            {isTa ? "வாடிக்கையாளர்" : "Customer"}
          </label>
          <CustomSelect
            value={customerId}
            onChange={setCustomerId}
            placeholder={isTa ? "அனைத்து வாடிக்கையாளர்கள்" : "All Customers"}
            className="w-full sm:min-w-[220px]"
            options={[
              { value: "", label: isTa ? "அனைத்து வாடிக்கையாளர்கள்" : "All Customers" },
              ...(customersData?.items.map((c) => ({
                value: String(c.id),
                label: `${c.customer_code} — ${c.full_name}`,
              })) ?? []),
            ]}
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">
            {isTa ? "தொடக்க தேதி" : "Start Date"}
          </label>
          <CustomDatePicker value={startDate} onChange={setStartDate} className="w-full sm:w-40" />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">
            {isTa ? "முடிவு தேதி" : "End Date"}
          </label>
          <CustomDatePicker value={endDate} onChange={setEndDate} className="w-full sm:w-40" />
        </div>
        {customerId && (
          <button
            type="button"
            onClick={() => downloadExport("collections", "pdf")}
            className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#5b21b6] px-4 py-2 text-sm font-semibold text-white hover:bg-[#6d28d9] sm:col-span-1"
          >
            <Download className="h-4 w-4" />{" "}
            {isTa ? "வாடிக்கையாளர் PDF பதிவிறக்கு" : "Download Customer PDF"}
          </button>
        )}
        <div className="col-span-2 flex items-center justify-between border-t border-slate-100 pt-2 sm:col-span-1 sm:ml-auto sm:block sm:border-t-0 sm:pt-0 sm:text-right">
          <p className="text-xs text-slate-500">{isTa ? "மொத்த வசூல்" : "Total Collected"}</p>
          <p className="text-xl font-bold text-emerald-700">
            {formatINR(data?.total_collected ?? 0)}
          </p>
        </div>
      </div>

      {/* Collection Rows */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <button
          type="button"
          onClick={() => setShowCollections((v) => !v)}
          className="flex w-full items-center justify-between px-4 py-3 text-left hover:bg-slate-50 transition-colors"
        >
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              {isTa ? `வசூல் பரிவர்த்தனைகள் (${data?.rows.length ?? 0})` : `Collection Transactions (${data?.rows.length ?? 0})`}
            </h2>
            <p className="text-xs text-slate-500">
              {showCollections
                ? isTa ? "மறைக்க கிளிக் செய்யவும்" : "Click to hide"
                : isTa ? "ரசீது வாரியான வசூல் விவரங்களைக் காண கிளிக் செய்யவும்" : "Click to view receipt-wise collection details"}
            </p>
          </div>
          {showCollections ? (
            <ChevronUp className="h-4 w-4 text-slate-500" />
          ) : (
            <ChevronDown className="h-4 w-4 text-slate-500" />
          )}
        </button>
        {showCollections && (
          <div className="overflow-x-auto border-t border-slate-200">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">{isTa ? "ரசீது" : "Receipt"}</th>
                  <th className="px-4 py-3">{isTa ? "தேதி" : "Date"}</th>
                  <th className="px-4 py-3">{isTa ? "வாடிக்கையாளர்" : "Customer"}</th>
                  <th className="px-4 py-3">{isTa ? "கடன் எண்" : "Loan ID"}</th>
                  <th className="px-4 py-3">{isTa ? "முறை" : "Method"}</th>
                  <th className="px-4 py-3 text-right">{isTa ? "தொகை" : "Amount"}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {!data || data.rows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      {isTa ? "இந்த தேதிகளில் வசூல் இல்லை." : "No collections in this date range."}
                    </td>
                  </tr>
                ) : (
                  data.rows.map((r) => (
                    <tr key={r.receipt_number}>
                      <td className="px-4 py-3 font-mono text-xs">{r.receipt_number}</td>
                      <td className="px-4 py-3">{formatDate(r.payment_date)}</td>
                      <td className="px-4 py-3">{r.customer_name}</td>
                      <td className="px-4 py-3 font-mono text-xs text-blue-700">{r.loan_code}</td>
                      <td className="px-4 py-3">{r.payment_method}</td>
                      <td className="px-4 py-3 text-right font-semibold">{formatINR(r.amount)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
