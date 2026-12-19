import { useMemo, useState } from "react";
import { Check, ChevronLeft, ChevronRight } from "lucide-react";
import type { LoanInstallment } from "@/types";

interface CollectionCalendarProps {
  loanCode: string;
  durationDays?: number;
  installments: LoanInstallment[];
  onSelectInstallment: (inst: LoanInstallment) => void;
  onMonthChange?: (monthKey: string, label: string) => void;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function CollectionCalendar({
  loanCode,
  durationDays = 100,
  installments,
  onSelectInstallment,
  onMonthChange,
}: CollectionCalendarProps) {
  const byDate = useMemo(() => {
    const map = new Map<string, LoanInstallment>();
    for (const inst of installments) {
      map.set(inst.due_date, inst);
    }
    return map;
  }, [installments]);

  const months = useMemo(() => {
    const seen = new Set<string>();
    const list: { year: number; month: number; label: string }[] = [];
    for (const inst of installments) {
      const [y, m] = inst.due_date.split("-").map(Number);
      const key = `${y}-${m}`;
      if (!seen.has(key)) {
        seen.add(key);
        const label = new Date(y, m - 1, 1).toLocaleDateString("en-IN", {
          month: "long",
          year: "numeric",
        });
        list.push({ year: y, month: m - 1, label });
      }
    }
    return list;
  }, [installments]);

  const [monthIdx, setMonthIdx] = useState(0);
  const activeMonth = months[monthIdx] ?? months[0];

  const handleMonthStep = (nextIdx: number) => {
    setMonthIdx(nextIdx);
    const m = months[nextIdx];
    if (m && onMonthChange) {
      const key = `${m.year}-${String(m.month + 1).padStart(2, "0")}`;
      onMonthChange(key, m.label);
    }
  };

  if (!activeMonth) {
    return null;
  }

  const firstDayOfWeek = new Date(activeMonth.year, activeMonth.month, 1).getDay();
  const daysInMonth = new Date(activeMonth.year, activeMonth.month + 1, 0).getDate();

  const cells: (number | null)[] = [
    ...Array.from({ length: firstDayOfWeek }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  const isWeekly =
    installments.length > 1 &&
    (() => {
      const d1 = new Date(installments[0].due_date).getTime();
      const d2 = new Date(installments[1].due_date).getTime();
      return Math.round((d2 - d1) / 86_400_000) >= 6;
    })();

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            {isWeekly
              ? `${durationDays}-Week Collection Calendar — ${loanCode}`
              : `${durationDays}-Day Collection Calendar — ${loanCode}`}
          </h2>
          <p className="text-xs text-slate-500">
            Tap any highlighted date to enter amount &amp; mark Paid / Unpaid
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={monthIdx <= 0}
            onClick={() => handleMonthStep(Math.max(0, monthIdx - 1))}
            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
            aria-label="Previous month"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-[140px] text-center text-sm font-semibold text-slate-900">
            {activeMonth.label}
          </span>
          <button
            type="button"
            disabled={monthIdx >= months.length - 1}
            onClick={() => handleMonthStep(Math.min(months.length - 1, monthIdx + 1))}
            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
            aria-label="Next month"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Weekday Headers */}
      <div className="mt-4 grid grid-cols-7 gap-2 text-center text-xs font-semibold text-slate-500">
        {WEEKDAYS.map((d) => (
          <div key={d} className="py-1">
            {d}
          </div>
        ))}
      </div>

      {/* Calendar Days */}
      <div className="mt-1 grid grid-cols-7 gap-1 sm:gap-2">
        {cells.map((day, idx) => {
          if (day === null) {
            return <div key={`empty-${idx}`} className="h-14 sm:h-20 rounded-lg sm:rounded-xl bg-slate-50/40" />;
          }

          const iso = `${activeMonth.year}-${String(activeMonth.month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
          const inst = byDate.get(iso);

          if (!inst) {
            return (
              <div
                key={iso}
                className="flex h-14 sm:h-20 flex-col justify-between rounded-lg sm:rounded-xl border border-slate-100 bg-slate-50/50 p-1 sm:p-2 text-slate-400"
              >
                <span className="text-[11px] sm:text-xs font-medium">{day}</span>
              </div>
            );
          }

          const isPaid = inst.status === "PAID";
          const isPartial = inst.status === "PARTIAL";
          const isSkipped = inst.status === "SKIPPED";
          const todayIso = new Date().toISOString().slice(0, 10);
          const isOverdueOrUnpaid = !isPaid && !isPartial && !isSkipped && inst.due_date <= todayIso;

          return (
            <button
              key={iso}
              type="button"
              onClick={() => onSelectInstallment(inst)}
              className={`flex h-14 sm:h-20 flex-col justify-between rounded-lg sm:rounded-xl border p-1 sm:p-2 text-left transition-all cursor-pointer ${
                isPaid
                  ? "border-emerald-300 bg-emerald-50 text-emerald-900 hover:border-emerald-500"
                  : isSkipped
                    ? "border-slate-300 bg-slate-100 text-slate-600 hover:border-slate-400"
                    : isPartial
                      ? "border-amber-300 bg-amber-50 text-amber-900 hover:border-amber-500"
                      : isOverdueOrUnpaid
                        ? "border-red-300 bg-red-50 text-red-800 hover:border-red-500"
                        : "border-red-200 bg-red-50/40 text-red-700 hover:border-red-400"
              }`}
            >
              <div className="flex items-center justify-between gap-0.5">
                <span className="text-[11px] sm:text-xs font-bold">
                  {day}
                  {isWeekly && (
                    <span className="ml-1 text-[9px] font-semibold text-purple-700">
                      W{inst.installment_number}
                    </span>
                  )}
                </span>
                <span
                  className={`flex h-3 w-3 sm:h-4 sm:w-4 shrink-0 items-center justify-center rounded border ${
                    isPaid
                      ? "border-emerald-600 bg-emerald-600 text-white"
                      : isSkipped
                        ? "border-slate-400 bg-slate-400 text-white"
                        : isPartial
                          ? "border-amber-500 bg-amber-400 text-white"
                          : "border-red-400 bg-white"
                  }`}
                >
                  {isPaid && <Check className="h-3 w-3" />}
                </span>
              </div>
              {isSkipped ? (
                <span className="text-[10px] font-medium text-slate-600 truncate">
                  Skipped
                </span>
              ) : (
                !isPaid && (
                  <span className="text-[10px] font-medium text-red-600 truncate">
                    Not Paid
                  </span>
                )
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
