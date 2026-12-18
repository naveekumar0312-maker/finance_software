import { createContext, useContext, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch, ApiError } from "@/api/client";
import type { Owner } from "@/types";

interface AuthContextValue {
  owner: Owner | null;
  isLoading: boolean;
  login: (username: string, password: string) => Promise<Owner>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();

  const { data: owner = null, isLoading } = useQuery<Owner | null>({
    queryKey: ["auth", "me"],
    queryFn: async () => {
      if (!document.cookie.includes("fb100_csrf=")) {
        return null;
      }
      try {
        return await apiFetch<Owner>("/api/auth/me");
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          return null;
        }
        throw err;
      }
    },
    retry: false,
    staleTime: 60_000,
  });

  const loginMutation = useMutation({
    mutationFn: (creds: { username: string; password: string }) =>
      apiFetch<Owner>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify(creds),
      }),
    onSuccess: (data) => {
      queryClient.setQueryData(["auth", "me"], data);
    },
  });

  const logoutMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ message: string }>("/api/auth/logout", {
        method: "POST",
      }),
    onSuccess: () => {
      queryClient.setQueryData(["auth", "me"], null);
      queryClient.clear();
    },
  });

  return (
    <AuthContext.Provider
      value={{
        owner,
        isLoading,
        login: (username, password) =>
          loginMutation.mutateAsync({ username, password }),
        logout: () => logoutMutation.mutateAsync().then(() => undefined),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
