import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  Save,
  ShieldCheck,
  Sliders,
  Users,
} from "lucide-react";
import { apiFetch, ApiError } from "@/api/client";
import { useAuth } from "@/hooks/useAuth";
import { useLanguage } from "@/context/LanguageContext";

type ProSettings = Record<string, string>;

export function SettingsPage() {
  const { owner } = useAuth();
  const { isTa } = useLanguage();
  const queryClient = useQueryClient();

  const [form, setForm] = useState<ProSettings>({
    company_name: "Sri Seyon Finance",
    company_subtitle: "Daily Collection",
    company_phone: "",
    company_address: "",
    default_interest_pct: "12",
    default_duration_days: "100",
    default_disbursement_method: "Cash",
    pdf_footer_quote: "Thanks to you — We value your trust and timely partnership.",
    noc_signatory: "Authorized Signatory",
    manager_can_delete_customer: "true",
    manager_can_reverse_payment: "true",
    manager_can_edit_loan: "true",
  });
  const [proSaved, setProSaved] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { data: settingsData } = useQuery<ProSettings>({
    queryKey: ["pro-settings"],
    queryFn: () => apiFetch<ProSettings>("/api/settings"),
    enabled: owner?.role === "SUPER_ADMIN",
  });

  useEffect(() => {
    if (settingsData) {
      setForm((prev) => ({ ...prev, ...settingsData }));
    }
  }, [settingsData]);

  const saveProMutation = useMutation({
    mutationFn: () =>
      apiFetch<ProSettings>("/api/settings", {
        method: "PUT",
        body: JSON.stringify(form),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["pro-settings"] });
      setProSaved(true);
      setTimeout(() => setProSaved(false), 3000);
    },
  });

  const changePwdMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ message: string }>("/api/auth/change-password", {
        method: "POST",
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: newPassword,
        }),
      }),
    onSuccess: (res) => {
      setMessage(res.message);
      setError(null);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    },
    onError: (err) => {
      setMessage(null);
      setError(
        err instanceof ApiError
          ? err.message
          : isTa
            ? "கடவுச்சொல்லைப் புதுப்பிக்க முடியவில்லை"
            : "Failed to update password"
      );
    },
  });

  if (owner?.role !== "SUPER_ADMIN") {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-red-200 bg-red-50 p-8 text-center text-sm font-medium text-red-700">
        {isTa
          ? "சூப்பர் அட்மின் மட்டுமே அமைப்புகளை அணுக முடியும்."
          : "Only Super Admin can access Pro Settings."}
      </div>
    );
  }

  const handlePasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setError(null);
    if (newPassword !== confirmPassword) {
      setError(
        isTa
          ? "புதிய கடவுச்சொல்லும் உறுதிப்படுத்தல் கடவுச்சொல்லும் பொருந்தவில்லை."
          : "New password and confirm password do not match."
      );
      return;
    }
    changePwdMutation.mutate();
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#5b21b6]">
            {isTa ? "புரோ அமைப்புகள் & பாதுகாப்பு" : "Pro Settings & Security"}
          </h1>
          <p className="text-sm text-slate-500">
            {isTa
              ? "நிறுவன விவரங்கள், கடன் இயல்புநிலைகள், PDF & மேலாளர் அனுமதிகள்"
              : "Configure company branding, loan defaults, PDF templates, and manager permissions"}
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-purple-200 bg-purple-50 px-3 py-1 text-xs font-semibold text-[#5b21b6]">
          <ShieldCheck className="h-3.5 w-3.5" />
          {isTa ? "சூப்பர் அட்மின் மட்டும்" : "Super Admin Only"}
        </span>
      </div>

      {/* Pro Settings Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          saveProMutation.mutate();
        }}
        className="space-y-5"
      >
        {proSaved && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>
              {isTa ? "புரோ அமைப்புகள் சேமிக்கப்பட்டன!" : "Pro Settings saved successfully!"}
            </span>
          </div>
        )}

        {/* Company & Branding */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="mb-4 flex items-center gap-2.5 border-b border-slate-100 pb-3">
            <Building2 className="h-5 w-5 text-[#5b21b6]" />
            <h2 className="text-base font-semibold text-slate-900">
              {isTa ? "நிறுவன விவரங்கள்" : "Company & Branding"}
            </h2>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                {isTa ? "நிறுவனப் பெயர்" : "Company Name"}
              </label>
              <input
                type="text"
                value={form.company_name}
                onChange={(e) => setForm({ ...form, company_name: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                {isTa ? "துணைத் தலைப்பு" : "Subtitle"}
              </label>
              <input
                type="text"
                value={form.company_subtitle}
                onChange={(e) => setForm({ ...form, company_subtitle: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                {isTa ? "தொலைபேசி எண்" : "Company Phone"}
              </label>
              <input
                type="text"
                value={form.company_phone}
                onChange={(e) => setForm({ ...form, company_phone: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                {isTa ? "முகவரி" : "Company Address"}
              </label>
              <input
                type="text"
                value={form.company_address}
                onChange={(e) => setForm({ ...form, company_address: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
        </div>

        {/* Loan & Interest Defaults */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="mb-4 flex items-center gap-2.5 border-b border-slate-100 pb-3">
            <Sliders className="h-5 w-5 text-[#5b21b6]" />
            <h2 className="text-base font-semibold text-slate-900">
              {isTa ? "கடன் & வட்டி இயல்புநிலைகள்" : "Loan & Interest Defaults"}
            </h2>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                {isTa ? "இயல்புநிலை வட்டி (%)" : "Default Advance Interest (%)"}
              </label>
              <input
                type="number"
                value={form.default_interest_pct}
                onChange={(e) => setForm({ ...form, default_interest_pct: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                {isTa ? "இயல்புநிலை திட்டம்" : "Default Plan"}
              </label>
              <select
                value={form.default_duration_days}
                onChange={(e) => setForm({ ...form, default_duration_days: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="100">100 Days</option>
                <option value="60">60 Days</option>
                <option value="10">10 Weeks</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                {isTa ? "வழங்கும் முறை" : "Default Method"}
              </label>
              <select
                value={form.default_disbursement_method}
                onChange={(e) => setForm({ ...form, default_disbursement_method: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="Cash">Cash</option>
                <option value="UPI">UPI</option>
                <option value="Bank Transfer">Bank Transfer</option>
              </select>
            </div>
          </div>
        </div>

        {/* PDF & NOC Settings */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="mb-4 flex items-center gap-2.5 border-b border-slate-100 pb-3">
            <FileText className="h-5 w-5 text-[#5b21b6]" />
            <h2 className="text-base font-semibold text-slate-900">
              {isTa ? "PDF & NOC அமைப்புகள்" : "PDF & NOC Settings"}
            </h2>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                {isTa ? "PDF அடிக்குறிப்பு வாசகம்" : "PDF Footer Quote"}
              </label>
              <input
                type="text"
                value={form.pdf_footer_quote}
                onChange={(e) => setForm({ ...form, pdf_footer_quote: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                {isTa ? "NOC கையொப்பமிடுபவர்" : "NOC Authorized Signatory"}
              </label>
              <input
                type="text"
                value={form.noc_signatory}
                onChange={(e) => setForm({ ...form, noc_signatory: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
        </div>

        {/* Manager Permissions */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="mb-4 flex items-center gap-2.5 border-b border-slate-100 pb-3">
            <Users className="h-5 w-5 text-[#5b21b6]" />
            <h2 className="text-base font-semibold text-slate-900">
              {isTa ? "மேலாளர் அனுமதிகள்" : "Manager Permissions"}
            </h2>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {[
              {
                key: "manager_can_delete_customer",
                labelEn: "Can Delete Customer",
                labelTa: "வாடிக்கையாளரை நீக்கலாம்",
              },
              {
                key: "manager_can_reverse_payment",
                labelEn: "Can Reverse Payment",
                labelTa: "கட்டணத்தை ரத்து செய்யலாம்",
              },
              {
                key: "manager_can_edit_loan",
                labelEn: "Can Edit Loan",
                labelTa: "கடனைத் திருத்தலாம்",
              },
            ].map((perm) => (
              <label
                key={perm.key}
                className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-800 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={form[perm.key] === "true"}
                  onChange={(e) =>
                    setForm({ ...form, [perm.key]: e.target.checked ? "true" : "false" })
                  }
                  className="h-4 w-4 rounded border-slate-300 text-[#5b21b6]"
                />
                {isTa ? perm.labelTa : perm.labelEn}
              </label>
            ))}
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saveProMutation.isPending}
            className="inline-flex items-center gap-2 rounded-xl bg-[#5b21b6] px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-[#6d28d9] disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            {saveProMutation.isPending
              ? isTa ? "சேமிக்கிறது..." : "Saving..."
              : isTa ? "அமைப்புகளைச் சேமி" : "Save Pro Settings"}
          </button>
        </div>
      </form>

      {/* Change Password Card */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex items-center gap-3 border-b border-slate-100 bg-slate-50/70 px-6 py-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#5b21b6] text-white">
            <KeyRound className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {isTa ? "சூப்பர் அட்மின் கடவுச்சொல்லை மாற்று" : "Change Super Admin Password"}
            </h2>
            <p className="text-xs text-slate-500">
              {isTa
                ? "குறைந்தது 8 எழுத்துகள் கொண்ட வலுவான கடவுச்சொல்லைப் பயன்படுத்தவும்"
                : "Use a strong password with at least 8 characters"}
            </p>
          </div>
        </div>

        <div className="p-6">
          {message && (
            <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{message}</span>
            </div>
          )}
          {error && (
            <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
              {error}
            </div>
          )}

          <form onSubmit={handlePasswordSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                {isTa ? "தற்போதைய கடவுச்சொல்" : "Current Password"}
              </label>
              <div className="relative">
                <input
                  type={showCurrent ? "text" : "password"}
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 pr-10 text-sm focus:border-[#5b21b6] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrent((v) => !v)}
                  className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                >
                  {showCurrent ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  {isTa ? "புதிய கடவுச்சொல் (குறைந்தது 8 எழுத்துகள்)" : "New Password (min 8 chars)"}
                </label>
                <div className="relative">
                  <input
                    type={showNew ? "text" : "password"}
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 pr-10 text-sm focus:border-[#5b21b6] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNew((v) => !v)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                  >
                    {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  {isTa ? "புதிய கடவுச்சொல்லை உறுதிப்படுத்து" : "Confirm New Password"}
                </label>
                <div className="relative">
                  <input
                    type={showConfirm ? "text" : "password"}
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 pr-10 text-sm focus:border-[#5b21b6] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm((v) => !v)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                  >
                    {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={changePwdMutation.isPending}
                className="rounded-xl bg-[#5b21b6] px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#6d28d9] disabled:opacity-60"
              >
                {changePwdMutation.isPending
                  ? isTa ? "புதுப்பிக்கிறது..." : "Updating..."
                  : isTa ? "கடவுச்சொல்லைப் புதுப்பி" : "Update Password"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
