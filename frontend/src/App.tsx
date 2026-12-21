import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider, useAuth } from "@/hooks/useAuth";
import { LanguageProvider } from "@/context/LanguageContext";
import { AppLayout } from "@/layouts/AppLayout";
import { LoginPage } from "@/pages/LoginPage";
import { CustomersPage } from "@/pages/CustomersPage";
import { CustomerProfilePage } from "@/pages/CustomerProfilePage";
import { CreateLoanPage } from "@/pages/CreateLoanPage";
import { LoansPage } from "@/pages/LoansPage";
import { DailyCollectionPage } from "@/pages/DailyCollectionPage";
import { OverduePage } from "@/pages/OverduePage";
import { DashboardPage } from "@/pages/DashboardPage";
import { LedgerPage } from "@/pages/LedgerPage";
import { ReportsPage } from "@/pages/ReportsPage";
import { EnquiriesPage } from "@/pages/EnquiriesPage";
import { SettingsPage } from "@/pages/SettingsPage";
import { UsersPage } from "@/pages/UsersPage";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { owner, isLoading } = useAuth();
  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-slate-500">
        Loading FinanceBook 100...
      </div>
    );
  }
  if (!owner) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <LanguageProvider>
        <AuthProvider>
          <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route
              element={
                <ProtectedRoute>
                  <AppLayout />
                </ProtectedRoute>
              }
            >
              <Route path="/" element={<DashboardPage />} />
              <Route path="/customers" element={<CustomersPage />} />
              <Route path="/enquiries" element={<EnquiriesPage />} />
              <Route path="/customers/:id" element={<CustomerProfilePage />} />
              <Route path="/loans/new" element={<CreateLoanPage />} />
              <Route path="/loans" element={<LoansPage />} />
              <Route path="/collections" element={<DailyCollectionPage />} />
              <Route path="/overdue" element={<OverduePage />} />
              <Route path="/ledger" element={<LedgerPage />} />
              <Route path="/reports" element={<ReportsPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/users" element={<UsersPage />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          </BrowserRouter>
        </AuthProvider>
      </LanguageProvider>
    </QueryClientProvider>
  );
}

export default App;
