import { useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  BarChart3,
  ClipboardList,
  Languages,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Shield,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useLanguage } from "@/context/LanguageContext";

const navItems = [
  { to: "/", labelEn: "Dashboard", labelTa: "டாஷ்போர்டு", icon: LayoutDashboard, end: true },
  { to: "/customers", labelEn: "Customers", labelTa: "வாடிக்கையாளர்கள்", icon: Users },
  { to: "/enquiries", labelEn: "Enquiries", labelTa: "விசாரணைகள்", icon: ClipboardList },
  { to: "/overdue", labelEn: "Pending & Overdue", labelTa: "நிலுவை & தாமதம்", icon: AlertTriangle },
  { to: "/reports", labelEn: "Reports", labelTa: "அறிக்கைகள்", icon: BarChart3 },
  { to: "/users", labelEn: "Manage Logins", labelTa: "உள்நுழைவுகள்", icon: Shield, superAdminOnly: true },
  { to: "/settings", labelEn: "Pro Settings", labelTa: "அமைப்புகள்", icon: Settings, superAdminOnly: true },
];

export function AppLayout() {
  const { owner, logout } = useAuth();
  const { lang, setLang, isTa } = useLanguage();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  const sidebarContent = (
    <div className="flex h-full flex-col border-r border-purple-900/40 bg-gradient-to-b from-[#4c1d95] via-[#5b21b6] to-[#3b0764] text-white">
      <div
        className={`flex border-b border-white/15 px-3 py-3.5 ${
          collapsed ? "flex-col items-center gap-2" : "items-center justify-between"
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src="/logo.png"
            alt="Sri Seyon Finance"
            className="h-9 w-9 shrink-0 rounded-lg bg-white p-0.5 object-contain"
          />
          {!collapsed && (
            <div className="min-w-0">
              <span className="block truncate text-sm font-bold tracking-tight text-white">
                Sri Seyon Finance
              </span>
              <p className="truncate text-[11px] text-purple-200">Daily Collection</p>
            </div>
          )}
        </div>
        <button
          type="button"
          className="hidden rounded-md p-1.5 text-purple-200 hover:bg-white/10 hover:text-white lg:inline-flex"
          onClick={() => setCollapsed((c) => !c)}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
        </button>
        <button
          type="button"
          className="rounded-md p-1 text-slate-500 hover:text-slate-900 lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {navItems
          .filter((item) => !("superAdminOnly" in item && item.superAdminOnly) || owner?.role === "SUPER_ADMIN")
          .map((item) => {
          const Icon = item.icon;
          const label = isTa ? item.labelTa : item.labelEn;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              title={collapsed ? label : undefined}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center ${collapsed ? "justify-center" : "gap-3"} rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? "bg-white text-[#4c1d95] font-semibold shadow-sm"
                    : "text-purple-100 hover:bg-white/10 hover:text-white"
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              {!collapsed && <span>{label}</span>}
            </NavLink>
          );
        })}
      </nav>

      <div className="space-y-2 border-t border-white/15 p-3">
        {!collapsed ? (
          <div className="flex items-center justify-between rounded-lg border border-white/20 bg-white/10 p-1">
            <span className="flex items-center gap-1.5 pl-2 text-xs font-medium text-purple-200">
              <Languages className="h-3.5 w-3.5" />
            </span>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => setLang("en")}
                className={`rounded-md px-2 py-1 text-xs font-semibold transition-colors ${
                  lang === "en" ? "bg-white text-[#4c1d95]" : "text-purple-100 hover:bg-white/10"
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLang("ta")}
                className={`rounded-md px-2 py-1 text-xs font-semibold transition-colors ${
                  lang === "ta" ? "bg-white text-[#4c1d95]" : "text-purple-100 hover:bg-white/10"
                }`}
              >
                தமிழ்
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setLang(isTa ? "en" : "ta")}
            title={isTa ? "Switch to English" : "தமிழுக்கு மாற்று"}
            className="flex w-full items-center justify-center rounded-lg border border-white/20 bg-white/10 py-2 text-xs font-bold text-white hover:bg-white/20"
          >
            {isTa ? "EN" : "த"}
          </button>
        )}
        <button
          type="button"
          onClick={handleLogout}
          title={collapsed ? (isTa ? "வெளியேறு" : "Logout") : undefined}
          className={`flex w-full items-center ${collapsed ? "justify-center" : "gap-3"} rounded-lg px-3 py-2.5 text-sm font-medium text-purple-100 transition-colors hover:bg-red-500/20 hover:text-white`}
        >
          <LogOut className="h-4 w-4 shrink-0" />
          {!collapsed && <span>{isTa ? "வெளியேறு" : "Logout"}</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#f4f6fa]">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden shrink-0 transition-all duration-200 lg:block lg:sticky lg:top-0 lg:h-screen ${
          collapsed ? "w-16" : "w-64"
        }`}
      >
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[80vw]">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex flex-1 flex-col min-w-0">
        <header className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100"
            aria-label="Open navigation"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="text-base font-bold text-slate-900">
            FinanceBook 100
          </span>
          <div className="w-8" />
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
