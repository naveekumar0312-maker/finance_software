import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Download, Languages, X } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { apiFetch } from "@/api/client";
import { useAuth } from "@/hooks/useAuth";
import { formatINR } from "@/utils/format";

interface TrendPoint {
  label: string;
  amount: string;
}

interface DashboardData {
  total_customers: number;
  active_loans: number;
  closed_loans: number;
  total_approved_value: string;
  total_net_disbursement: string;
  total_advance_interest: string;
  total_collections: string;
  total_outstanding: string;
  today_scheduled_collection: string;
  today_actual_collection: string;
  today_pending_collection: string;
  total_overdue_amount: string;
  daily_trend: TrendPoint[];
  monthly_trend: TrendPoint[];
}

const LABELS = {
  en: {
    loading: "Loading portfolio analytics...",
    welcome: "Welcome to Sri Seyon Finance",
    subtitle: "Portfolio overview — collections, disbursements & 100-day receivables",
    exportReports: "Export Reports",
    totalCollections: "Total Collections",
    totalOutstanding: "Total Outstanding",
    overdue: "Overdue",
    customersActiveLoans: "Customers & Active Loans",
    closed: "Closed",
    approvedLoanValue: "Approved Loan Value",
    loans: "Loans",
    netDisbursement: "Net Disbursement",
    cashGiven: "Cash Given",
    advanceInterest: "Advance Interest",
    todaysScheduled: "Today's Scheduled",
    target: "Target",
    todaysCollected: "Today's Collected",
    todaysPending: "Today's Pending",
    collectionOverview: "Collection Overview",
    monthlyTrendSub: "Monthly collection trend (Last 6 Months)",
    collected: "Collected",
    dailyCollections: "Daily Collections",
    last14Days: "Last 14 Days",
    today: "Today",
    portfolioBreakdown: "Portfolio Breakdown",
    approved: "Approved",
    viewCustomers: "View Customers",
    outstanding: "Outstanding",
  },
  ta: {
    loading: "டாஷ்போர்டு விவரங்கள் ஏற்றப்படுகின்றன...",
    welcome: "ஸ்ரீ சேயோன் ஃபைனான்ஸ் வரவேற்கிறது",
    subtitle: "கடன் தொகுப்பு — வசூல், வழங்கல் & 100-நாள் வரவுகள்",
    exportReports: "அறிக்கைகள்",
    totalCollections: "மொத்த வசூல்",
    totalOutstanding: "மொத்த நிலுவை",
    overdue: "தாமதம்",
    customersActiveLoans: "வாடிக்கையாளர்கள் & செயலில் உள்ள கடன்கள்",
    closed: "முடிந்தது",
    approvedLoanValue: "அனுமதிக்கப்பட்ட கடன் மதிப்பு",
    loans: "கடன்கள்",
    netDisbursement: "நிகர வழங்கல்",
    cashGiven: "வழங்கிய தொகை",
    advanceInterest: "முன்பண வட்டி",
    todaysScheduled: "இன்றைய இலக்கு",
    target: "இலக்கு",
    todaysCollected: "இன்றைய வசூல்",
    todaysPending: "இன்றைய நிலுவை",
    collectionOverview: "வசூல் விவரம்",
    monthlyTrendSub: "மாதாந்திர வசூல் போக்கு (கடந்த 6 மாதங்கள்)",
    collected: "வசூல்",
    dailyCollections: "தினசரி வசூல்",
    last14Days: "கடந்த 14 நாட்கள்",
    today: "இன்று",
    portfolioBreakdown: "கடன் தொகுப்பு பிரிவு",
    approved: "அனுமதித்தது",
    viewCustomers: "வாடிக்கையாளர்கள்",
    outstanding: "நிலுவை",
  },
} as const;

export function DashboardPage() {
  const { owner } = useAuth();
  const { lang, setLang } = useLanguage();
  const [selectedCardIdx, setSelectedCardIdx] = useState<number | null>(null);
  const t = LABELS[lang];

  const handleLangChange = (next: "en" | "ta") => {
    setLang(next);
  };

  const { data, isLoading, isError } = useQuery<DashboardData>({
    queryKey: ["dashboard"],
    queryFn: () => apiFetch<DashboardData>("/api/reports/dashboard"),
  });

  if (isLoading) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-slate-500">
        {t.loading}
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-red-600">
        {lang === "ta" ? "டாஷ்போர்டு ஏற்ற முடியவில்லை. மீண்டும் முயற்சிக்கவும்." : "Failed to load dashboard. Please refresh."}
      </div>
    );
  }

  const approvedNum = Number(data.total_approved_value) || 0;
  const collectedNum = Number(data.total_collections) || 0;
  const outstandingNum = Number(data.total_outstanding) || 0;
  const interestNum = Number(data.total_advance_interest) || 0;
  const overdueNum = Number(data.total_overdue_amount) || 0;
  const recoveryPct =
    approvedNum > 0 ? Math.min(100, Math.round((collectedNum / approvedNum) * 100)) : 0;

  const netDisbursedNum = Number(data.total_net_disbursement) || 0;
  const todaySchedNum = Number(data.today_scheduled_collection) || 0;
  const todayActualNum = Number(data.today_actual_collection) || 0;
  const todayPendNum = Number(data.today_pending_collection) || 0;

  const topRings = [
    {
      title: t.totalCollections,
      value: formatINR(data.total_collections),
      badge: `${recoveryPct}%`,
      badgeTone: "bg-emerald-50 text-emerald-700",
      ringData: [
        { name: t.collected, value: Math.max(1, collectedNum) },
        { name: "Remaining", value: Math.max(0, outstandingNum) },
      ],
      colors: ["#5b21b6", "#e2e8f0"],
    },
    {
      title: t.totalOutstanding,
      value: formatINR(data.total_outstanding),
      badge: `${t.overdue} ${formatINR(data.total_overdue_amount)}`,
      badgeTone: overdueNum > 0 ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-700",
      ringData: [
        { name: t.outstanding, value: Math.max(1, outstandingNum) },
        { name: t.overdue, value: Math.max(0, overdueNum) },
      ],
      colors: ["#10b981", "#ef4444"],
    },
    {
      title: t.customersActiveLoans,
      value: `${data.total_customers} / ${data.active_loans}`,
      badge: `${data.closed_loans} ${t.closed}`,
      badgeTone: "bg-amber-50 text-amber-700",
      ringData: [
        { name: "Active", value: Math.max(1, data.active_loans) },
        { name: t.closed, value: Math.max(0, data.closed_loans) },
      ],
      colors: ["#a855f7", "#e2e8f0"],
    },
    {
      title: t.approvedLoanValue,
      value: formatINR(data.total_approved_value),
      badge: `${data.active_loans + data.closed_loans} ${t.loans}`,
      badgeTone: "bg-slate-100 text-slate-700",
      ringData: [
        { name: "Net", value: Math.max(1, netDisbursedNum) },
        { name: "Interest", value: Math.max(0, interestNum) },
      ],
      colors: ["#5b21b6", "#a855f7"],
    },
    {
      title: t.netDisbursement,
      value: formatINR(data.total_net_disbursement),
      badge: t.cashGiven,
      badgeTone: "bg-blue-50 text-blue-700",
      ringData: [
        { name: "Net", value: Math.max(1, netDisbursedNum) },
        { name: "Interest", value: Math.max(0, interestNum) },
      ],
      colors: ["#6d28d9", "#e2e8f0"],
    },
    {
      title: t.advanceInterest,
      value: formatINR(data.total_advance_interest),
      badge: approvedNum > 0 ? `${Math.round((interestNum / approvedNum) * 100)}%` : "0%",
      badgeTone: "bg-amber-50 text-amber-700",
      ringData: [
        { name: "Interest", value: Math.max(1, interestNum) },
        { name: "Net", value: Math.max(0, netDisbursedNum) },
      ],
      colors: ["#a855f7", "#e2e8f0"],
    },
    {
      title: t.todaysScheduled,
      value: formatINR(data.today_scheduled_collection),
      badge: t.target,
      badgeTone: "bg-slate-100 text-slate-700",
      ringData: [
        { name: t.collected, value: Math.max(0, todayActualNum) },
        { name: "Pending", value: Math.max(1, todayPendNum) },
      ],
      colors: ["#5b21b6", "#e2e8f0"],
    },
    {
      title: t.todaysCollected,
      value: formatINR(data.today_actual_collection),
      badge: todaySchedNum > 0 ? `${Math.min(100, Math.round((todayActualNum / todaySchedNum) * 100))}%` : "0%",
      badgeTone: "bg-emerald-50 text-emerald-700",
      ringData: [
        { name: t.collected, value: Math.max(1, todayActualNum) },
        { name: "Pending", value: Math.max(0, todayPendNum) },
      ],
      colors: ["#10b981", "#e2e8f0"],
    },
    {
      title: t.todaysPending,
      value: formatINR(data.today_pending_collection),
      badge: `${t.overdue} ${formatINR(data.total_overdue_amount)}`,
      badgeTone: "bg-red-50 text-red-700",
      ringData: [
        { name: "Pending", value: Math.max(1, todayPendNum) },
        { name: "Overdue", value: Math.max(0, overdueNum) },
      ],
      colors: ["#f59e0b", "#ef4444"],
    },
  ];

  const dailyChartData = data.daily_trend.map((d) => ({
    label: d.label,
    amount: Number(d.amount),
  }));

  const monthlyChartData = data.monthly_trend.map((m) => ({
    label: m.label,
    amount: Number(m.amount),
  }));

  const portfolioBreakdown = [
    { name: t.collected, value: Math.max(0, collectedNum), color: "#5b21b6" },
    { name: t.outstanding, value: Math.max(0, outstandingNum), color: "#a855f7" },
    { name: t.advanceInterest, value: Math.max(0, interestNum), color: "#10b981" },
    { name: t.overdue, value: Math.max(0, overdueNum), color: "#ef4444" },
  ];

  return (
    <div className="space-y-6">
      {/* Separate Welcome Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-gradient-to-r from-[#4c1d95] via-[#5b21b6] to-[#7c3aed] px-6 py-5 text-white shadow-sm">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
              {lang === "ta"
                ? `வணக்கம், ${owner?.full_name || owner?.username || "உரிமையாளர்"}!`
                : `Welcome back, ${owner?.full_name || owner?.username || "Owner"}!`}
            </h1>
            <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-purple-100">
              {owner?.role === "SUPER_ADMIN"
                ? lang === "ta" ? "சூப்பர் அட்மின்" : "Super Admin"
                : lang === "ta" ? "மேலாளர்" : "Manager"}
            </span>
          </div>
          <p className="mt-1 text-xs sm:text-sm text-purple-100">{t.subtitle}</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="inline-flex items-center rounded-xl border border-white/20 bg-white/10 p-1">
            <Languages className="ml-2 mr-1 h-4 w-4 text-purple-200" />
            <button
              type="button"
              onClick={() => handleLangChange("en")}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                lang === "en"
                  ? "bg-white text-[#4c1d95]"
                  : "text-purple-100 hover:bg-white/10"
              }`}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => handleLangChange("ta")}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                lang === "ta"
                  ? "bg-white text-[#4c1d95]"
                  : "text-purple-100 hover:bg-white/10"
              }`}
            >
              தமிழ்
            </button>
          </div>
          <Link
            to="/reports"
            className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-[#4c1d95] shadow-sm hover:bg-purple-50"
          >
            <Download className="h-4 w-4" /> {t.exportReports}
          </Link>
        </div>
      </div>

      {/* Top 9 Donut-Ring KPI Cards (Click for details popup) */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {topRings.map((card, idx) => (
          <button
            key={card.title}
            type="button"
            onClick={() => setSelectedCardIdx(idx)}
            className="flex w-full items-center gap-4 rounded-2xl border border-slate-200/80 bg-white p-5 text-left shadow-xs transition-all hover:border-purple-300 hover:shadow-md cursor-pointer"
          >
            <div className="h-16 w-16 shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={card.ringData}
                    dataKey="value"
                    innerRadius={20}
                    outerRadius={30}
                    strokeWidth={0}
                  >
                    {card.ringData.map((_, cIdx) => (
                      <Cell key={cIdx} fill={card.colors[cIdx % card.colors.length]} />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-slate-500">{card.title}</p>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <span className="text-xl font-bold text-slate-900">{card.value}</span>
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${card.badgeTone}`}>
                  {card.badge}
                </span>
              </div>
            </div>
          </button>
        ))}
      </div>

      {/* Monthly Collection Overview Bar Chart */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">{t.collectionOverview}</h2>
            <p className="text-xs text-slate-500">{t.monthlyTrendSub}</p>
          </div>
          <div className="flex items-center gap-4 text-xs font-medium text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#5b21b6]" /> {t.collected}
            </span>
          </div>
        </div>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={monthlyChartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
              <Tooltip
                formatter={(val: number) => [formatINR(val), t.collected]}
                contentStyle={{
                  borderRadius: "0.75rem",
                  border: "1px solid #e2e8f0",
                  fontSize: "12px",
                }}
              />
              <Bar dataKey="amount" fill="#5b21b6" radius={[8, 8, 0, 0]} maxBarSize={44} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Bottom Row: Daily Area Chart + Portfolio Breakdown Donut */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">{t.dailyCollections}</h2>
              <p className="text-xs text-slate-500">{t.last14Days}</p>
            </div>
            <span className="rounded-full bg-[#a855f7]/15 px-2.5 py-0.5 text-xs font-semibold text-[#9a7828]">
              {t.today}: {formatINR(data.today_actual_collection)}
            </span>
          </div>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dailyChartData}>
                <defs>
                  <linearGradient id="navyGoldGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#5b21b6" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#5b21b6" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(val: number) => [formatINR(val), t.collected]}
                  contentStyle={{
                    borderRadius: "0.75rem",
                    border: "1px solid #e2e8f0",
                    fontSize: "12px",
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="amount"
                  stroke="#5b21b6"
                  strokeWidth={2.5}
                  fill="url(#navyGoldGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">{t.portfolioBreakdown}</h2>
              <p className="text-xs text-slate-500">{t.approved}: {formatINR(data.total_approved_value)}</p>
            </div>
            <Link
              to="/customers"
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              {t.viewCustomers}
            </Link>
          </div>
          <div className="flex flex-col items-center gap-6 sm:flex-row">
            <div className="h-52 w-52 shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={portfolioBreakdown}
                    dataKey="value"
                    innerRadius={52}
                    outerRadius={82}
                    paddingAngle={2}
                  >
                    {portfolioBreakdown.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(val: number) => formatINR(val)} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="flex-1 space-y-2.5 w-full">
              {portfolioBreakdown.map((item) => (
                <div key={item.name} className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-2 font-medium text-slate-700">
                    <span
                      className="h-3 w-3 rounded-full"
                      style={{ backgroundColor: item.color }}
                    />
                    {item.name}
                  </span>
                  <span className="font-bold text-slate-900">{formatINR(item.value)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* KPI Card Detail Popup Modal */}
      {selectedCardIdx !== null && topRings[selectedCardIdx] && (() => {
        const card = topRings[selectedCardIdx];
        const detailsList: { label: string; value: string }[][] = [
          [
            { label: t.totalCollections, value: formatINR(data.total_collections) },
            { label: t.approvedLoanValue, value: formatINR(data.total_approved_value) },
            { label: t.totalOutstanding, value: formatINR(data.total_outstanding) },
            { label: lang === "ta" ? "வசூல் விகிதம்" : "Recovery Rate", value: `${recoveryPct}%` },
          ],
          [
            { label: t.totalOutstanding, value: formatINR(data.total_outstanding) },
            { label: t.overdue, value: formatINR(data.total_overdue_amount) },
            { label: t.totalCollections, value: formatINR(data.total_collections) },
          ],
          [
            { label: lang === "ta" ? "மொத்த வாடிக்கையாளர்கள்" : "Total Customers", value: String(data.total_customers) },
            { label: lang === "ta" ? "செயலில் உள்ள கடன்கள்" : "Active Loans", value: String(data.active_loans) },
            { label: lang === "ta" ? "முடிந்த கடன்கள்" : "Closed Loans", value: String(data.closed_loans) },
          ],
          [
            { label: t.approvedLoanValue, value: formatINR(data.total_approved_value) },
            { label: t.netDisbursement, value: formatINR(data.total_net_disbursement) },
            { label: t.advanceInterest, value: formatINR(data.total_advance_interest) },
            { label: t.loans, value: String(data.active_loans + data.closed_loans) },
          ],
          [
            { label: t.netDisbursement, value: formatINR(data.total_net_disbursement) },
            { label: t.approvedLoanValue, value: formatINR(data.total_approved_value) },
            { label: t.advanceInterest, value: formatINR(data.total_advance_interest) },
          ],
          [
            { label: t.advanceInterest, value: formatINR(data.total_advance_interest) },
            { label: t.approvedLoanValue, value: formatINR(data.total_approved_value) },
            { label: t.netDisbursement, value: formatINR(data.total_net_disbursement) },
          ],
          [
            { label: t.todaysScheduled, value: formatINR(data.today_scheduled_collection) },
            { label: t.todaysCollected, value: formatINR(data.today_actual_collection) },
            { label: t.todaysPending, value: formatINR(data.today_pending_collection) },
          ],
          [
            { label: t.todaysCollected, value: formatINR(data.today_actual_collection) },
            { label: t.todaysScheduled, value: formatINR(data.today_scheduled_collection) },
            { label: t.todaysPending, value: formatINR(data.today_pending_collection) },
          ],
          [
            { label: t.todaysPending, value: formatINR(data.today_pending_collection) },
            { label: t.overdue, value: formatINR(data.total_overdue_amount) },
            { label: t.todaysScheduled, value: formatINR(data.today_scheduled_collection) },
          ],
        ];
        const rows = detailsList[selectedCardIdx] ?? [];
        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
            onClick={() => setSelectedCardIdx(null)}
          >
            <div
              className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <p className="text-xs font-medium text-slate-500">{card.title}</p>
                  <div className="mt-1 flex items-center gap-2">
                    <span className="text-2xl font-bold text-[#5b21b6]">{card.value}</span>
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${card.badgeTone}`}>
                      {card.badge}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedCardIdx(null)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="mt-4 space-y-2.5">
                {rows.map((r) => (
                  <div
                    key={r.label}
                    className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-2.5 text-sm"
                  >
                    <span className="text-slate-600">{r.label}</span>
                    <span className="font-bold text-slate-900">{r.value}</span>
                  </div>
                ))}
              </div>
              <div className="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedCardIdx(null)}
                  className="rounded-xl bg-[#5b21b6] px-4 py-2 text-sm font-semibold text-white hover:bg-[#6d28d9]"
                >
                  {lang === "ta" ? "மூடு" : "Close"}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
