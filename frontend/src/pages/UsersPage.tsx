import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, EyeOff, KeyRound, Plus, Shield, UserCheck, UserX } from "lucide-react";
import { apiFetch, ApiError } from "@/api/client";
import { useAuth } from "@/hooks/useAuth";
import { useLanguage } from "@/context/LanguageContext";
import type { Owner } from "@/types";
import { formatDate } from "@/utils/format";

export function UsersPage() {
  const { owner } = useAuth();
  const { isTa } = useLanguage();
  const queryClient = useQueryClient();

  const [createOpen, setCreateOpen] = useState(false);
  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<"MANAGER" | "SUPER_ADMIN">("MANAGER");
  const [error, setError] = useState<string | null>(null);

  const { data: users, isLoading } = useQuery<Owner[]>({
    queryKey: ["users"],
    queryFn: () => apiFetch<Owner[]>("/api/users"),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch<Owner>("/api/users", {
        method: "POST",
        body: JSON.stringify({
          full_name: fullName,
          username,
          password,
          role,
        }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["users"] });
      setCreateOpen(false);
      setFullName("");
      setUsername("");
      setPassword("");
      setRole("MANAGER");
      setError(null);
    },
    onError: (err) => {
      setError(err instanceof ApiError ? err.message : "Failed to create login");
    },
  });

  const toggleMutation = useMutation({
    mutationFn: (userId: number) =>
      apiFetch<Owner>(`/api/users/${userId}/toggle-active`, { method: "PATCH" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["users"] });
    },
  });

  const resetMutation = useMutation({
    mutationFn: ({ userId, newPassword }: { userId: number; newPassword: string }) =>
      apiFetch<Owner>(`/api/users/${userId}/reset-password`, {
        method: "POST",
        body: JSON.stringify({ new_password: newPassword }),
      }),
    onSuccess: () => {
      window.alert(isTa ? "கடவுச்சொல் மாற்றப்பட்டது." : "Password reset successfully.");
    },
  });

  const handleResetPassword = (userId: number, name: string) => {
    const pwd = window.prompt(
      isTa ? `${name} க்கான புதிய கடவுச்சொல் (குறைந்தது 6 எழுத்துகள்):` : `Enter new password for ${name} (min 6 chars):`
    );
    if (pwd && pwd.trim().length >= 6) {
      resetMutation.mutate({ userId, newPassword: pwd.trim() });
    }
  };

  if (owner?.role !== "SUPER_ADMIN") {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-8 text-center text-sm text-red-700">
        {isTa
          ? "சூப்பர் அட்மின் மட்டுமே உள்நுழைவுகளை நிர்வகிக்க முடியும்."
          : "Only Super Admin can manage user logins."}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#5b21b6]">
            {isTa ? "உள்நுழைவு மேலாண்மை" : "Manage Logins"}
          </h1>
          <p className="text-sm text-slate-500">
            {isTa
              ? "சூப்பர் அட்மின் & மேலாளர் உள்நுழைவுகளை உருவாக்கி நிர்வகிக்கவும்"
              : "Create and manage Super Admin and Manager logins"}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-[#5b21b6] px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-[#6d28d9]"
        >
          <Plus className="h-4 w-4" />
          {isTa ? "புதிய உள்நுழைவு" : "Create Login"}
        </button>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        {isLoading ? (
          <div className="p-8 text-center text-sm text-slate-500">
            {isTa ? "ஏற்றப்படுகிறது..." : "Loading logins..."}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">{isTa ? "பெயர்" : "Name"}</th>
                  <th className="px-4 py-3">{isTa ? "பயனர் பெயர்" : "Username"}</th>
                  <th className="px-4 py-3">{isTa ? "பங்கு" : "Role"}</th>
                  <th className="px-4 py-3">{isTa ? "நிலை" : "Status"}</th>
                  <th className="px-4 py-3">{isTa ? "கடைசி உள்நுழைவு" : "Last Login"}</th>
                  <th className="px-4 py-3 text-right">{isTa ? "செயல்கள்" : "Actions"}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users?.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-semibold text-slate-900">{u.full_name}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">{u.username}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          u.role === "SUPER_ADMIN"
                            ? "bg-purple-100 text-[#5b21b6]"
                            : "bg-blue-50 text-blue-700"
                        }`}
                      >
                        <Shield className="h-3 w-3" />
                        {u.role === "SUPER_ADMIN"
                          ? isTa ? "சூப்பர் அட்மின்" : "Super Admin"
                          : isTa ? "மேலாளர்" : "Manager"}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          u.is_active
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-red-100 text-red-700"
                        }`}
                      >
                        {u.is_active
                          ? isTa ? "செயலில்" : "Active"
                          : isTa ? "முடக்கப்பட்டது" : "Disabled"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {u.last_login_at ? formatDate(u.last_login_at) : "—"}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleResetPassword(u.id, u.full_name)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          <KeyRound className="h-3 w-3" />
                          {isTa ? "கடவுச்சொல்" : "Reset"}
                        </button>
                        {u.id !== owner?.id && (
                          <button
                            type="button"
                            onClick={() => toggleMutation.mutate(u.id)}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium ${
                              u.is_active
                                ? "border-red-200 text-red-600 hover:bg-red-50"
                                : "border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                            }`}
                          >
                            {u.is_active ? <UserX className="h-3 w-3" /> : <UserCheck className="h-3 w-3" />}
                            {u.is_active
                              ? isTa ? "முடக்கு" : "Disable"
                              : isTa ? "செயல்படுத்து" : "Activate"}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create Login Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-slate-900">
              {isTa ? "புதிய உள்நுழைவு உருவாக்கு" : "Create New Login"}
            </h2>
            {error && (
              <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {error}
              </div>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                createMutation.mutate();
              }}
              className="mt-4 space-y-3"
            >
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  {isTa ? "முழுப் பெயர்" : "Full Name"}
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#5b21b6] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  {isTa ? "பயனர் பெயர்" : "Username"}
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-[#5b21b6] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  {isTa ? "கடவுச்சொல் (குறைந்தது 6 எழுத்துகள்)" : "Password (min 6 chars)"}
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 pr-10 text-sm focus:border-[#5b21b6] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  {isTa ? "பங்கு" : "Role"}
                </label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as "MANAGER" | "SUPER_ADMIN")}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="MANAGER">{isTa ? "மேலாளர் (Manager)" : "Manager"}</option>
                  <option value="SUPER_ADMIN">{isTa ? "சூப்பர் அட்மின் (Super Admin)" : "Super Admin"}</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  {isTa ? "ரத்து" : "Cancel"}
                </button>
                <button
                  type="submit"
                  disabled={createMutation.isPending}
                  className="rounded-xl bg-[#5b21b6] px-4 py-2 text-sm font-semibold text-white hover:bg-[#6d28d9]"
                >
                  {createMutation.isPending
                    ? isTa ? "உருவாக்குகிறது..." : "Creating..."
                    : isTa ? "உருவாக்கு" : "Create"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
