import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { CheckCircle2, Eye, EyeOff, KeyRound, ShieldCheck } from "lucide-react";
import { apiFetch, ApiError } from "@/api/client";
import { useLanguage } from "@/context/LanguageContext";

export function SettingsPage() {
  const { isTa } = useLanguage();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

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

  const handleSubmit = (e: React.FormEvent) => {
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
    <div className="mx-auto max-w-3xl space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#5b21b6]">
            {isTa ? "அமைப்புகள் & பாதுகாப்பு" : "Settings & Security"}
          </h1>
          <p className="text-sm text-slate-500">
            {isTa
              ? "உரிமையாளர் கணக்கு கடவுச்சொல் மற்றும் பாதுகாப்பு அமைப்புகள்"
              : "Manage owner account password and portal security"}
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-purple-50 px-3 py-1 text-xs font-semibold text-[#5b21b6] border border-purple-200">
          <ShieldCheck className="h-3.5 w-3.5" />
          {isTa ? "பாதுகாக்கப்பட்ட கணக்கு" : "Protected Owner Portal"}
        </span>
      </div>

      {/* Change Password Card */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex items-center gap-3 border-b border-slate-100 bg-slate-50/70 px-6 py-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#5b21b6] text-white">
            <KeyRound className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {isTa ? "உரிமையாளர் கடவுச்சொல்லை மாற்று" : "Change Owner Password"}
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

          <form onSubmit={handleSubmit} className="space-y-4">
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
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 pr-10 text-sm focus:border-[#5b21b6] focus:outline-none focus:ring-2 focus:ring-purple-500/20"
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
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 pr-10 text-sm focus:border-[#5b21b6] focus:outline-none focus:ring-2 focus:ring-purple-500/20"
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
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 pr-10 text-sm focus:border-[#5b21b6] focus:outline-none focus:ring-2 focus:ring-purple-500/20"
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
                  ? isTa
                    ? "புதுப்பிக்கிறது..."
                    : "Updating..."
                  : isTa
                  ? "கடவுச்சொல்லைப் புதுப்பி"
                  : "Update Password"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
