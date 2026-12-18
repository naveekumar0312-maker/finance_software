import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { Eye, EyeOff, Lock, User } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { ApiError } from "@/api/client";

export function LoginPage() {
  const { owner, isLoading, login } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!isLoading && owner) {
    return <Navigate to="/" replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(username, password);
      navigate("/", { replace: true });
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Unable to sign in. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50">
      {/* Left Brand Panel */}
      <div className="relative hidden overflow-hidden lg:flex lg:w-1/2 flex-col justify-between bg-slate-950 p-8 text-white">
        <img
          src="https://images.unsplash.com/photo-1554224155-6726b3ff858f?auto=format&fit=crop&w=1200&q=80"
          alt="Finance background"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover"
        />

        <div className="relative flex items-center gap-4">
          <img
            src="/logo.png"
            alt="Sri Seyon Finance"
            className="h-24 w-24 object-contain"
          />
          <div>
            <span className="text-xl font-bold tracking-tight text-white drop-shadow">
              Sri Seyon Finance
            </span>
            <p className="mt-0.5 text-xs font-semibold text-amber-300 drop-shadow">
              Daily Finance Collection System
            </p>
          </div>
        </div>

        <div className="relative space-y-6 max-w-md">
          <h2 className="text-3xl font-bold leading-tight">
            Precision daily collection &amp; 100-day loan tracking.
          </h2>
        </div>

        <p className="relative w-fit rounded-full bg-slate-900/75 px-4 py-1.5 text-xs font-semibold text-amber-300 backdrop-blur-sm">
          Sri Seyon Finance • Protected Owner Portal
        </p>
      </div>

      {/* Right Login Form */}
      <div className="flex flex-1 items-center justify-center bg-[#f4f6f9] px-4 py-12 sm:px-8">
        <div className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl shadow-slate-300/50">
          <div className="h-1.5 w-full bg-gradient-to-r from-[#5b21b6] via-[#a855f7] to-[#5b21b6]" />
          <div className="p-8 sm:p-10">
            <div className="mb-7 text-center">
              <img
                src="/logo.png"
                alt="Sri Seyon Finance"
                className="mx-auto mb-3 h-28 w-28 object-contain"
              />
              <span className="inline-block rounded-full bg-[#5b21b6]/10 px-3 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-[#5b21b6]">
                Owner Portal
              </span>
              <h1 className="mt-2 text-2xl font-bold tracking-tight text-[#5b21b6]">
                Welcome back
              </h1>
              <p className="mt-1 text-sm text-slate-500">
                Sign in to Sri Seyon Finance
              </p>
            </div>

          {error && (
            <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                Username
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50/50 py-2.5 pl-10 pr-3.5 text-sm text-slate-900 transition-colors focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  placeholder="Enter your username"
                  autoComplete="username"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50/50 py-2.5 pl-10 pr-10 text-sm text-slate-900 transition-colors focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  placeholder="Enter your password"
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-2.5 rounded-md p-0.5 text-slate-400 hover:text-slate-600"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-[#5b21b6] px-4 py-3 text-sm font-semibold text-[#f5f3ff] shadow-lg shadow-[#5b21b6]/25 transition-all hover:bg-[#6d28d9] focus:outline-none focus:ring-2 focus:ring-[#a855f7]/50 disabled:opacity-60"
            >
              {submitting ? "Signing in..." : "Sign In"}
            </button>
          </form>

          <p className="mt-6 border-t border-slate-100 pt-4 text-center text-[11px] text-slate-400">
            Encrypted Session • Sri Seyon Finance
          </p>
          </div>
        </div>
      </div>
    </div>
  );
}
