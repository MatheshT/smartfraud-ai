import React, { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  Bell,
  Bot,
  Briefcase,
  Building2,
  ChevronDown,
  ChevronRight,
  Cpu,
  ExternalLink,
  FileSearch,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  PlaySquare,
  Search,
  Settings,
  ShieldCheck,
  X,
} from "lucide-react";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import type { AlertItem } from "../types/api";
import { BrandLogo } from "./ui/BrandLogo";
import { Dropdown } from "./ui/Dropdown";
import { ErrorBoundary } from "./ui/Skeleton";
import { RiskLevelBadge } from "./ui/Badge";

interface NavItemConfig {
  to: string;
  label: string;
  icon: React.FC<{ className?: string }>;
  hideForViewer?: boolean;
  showAlertBadge?: boolean;
  tag?: string;
}

interface NavGroupConfig {
  title: string;
  items: NavItemConfig[];
}

const NAV_GROUPS: NavGroupConfig[] = [
  {
    title: "Monitoring",
    items: [
      { to: "/dashboard", label: "Overview", icon: LayoutDashboard },
      { to: "/transactions", label: "Transactions", icon: Activity },
      { to: "/alerts", label: "Risk Alerts", icon: AlertTriangle, showAlertBadge: true },
    ],
  },
  {
    title: "Investigation & AI",
    items: [
      { to: "/cases", label: "Investigation Cases", icon: Briefcase },
      { to: "/assistant", label: "AI Risk Assistant", icon: Bot },
      { to: "/demo", label: "Demo Simulator", icon: PlaySquare, hideForViewer: true, tag: "SIM" },
    ],
  },
  {
    title: "Governance",
    items: [
      { to: "/merchants", label: "Merchants", icon: Building2 },
      { to: "/models", label: "Model Performance", icon: Cpu },
      { to: "/audit", label: "Audit Logs", icon: FileSearch, hideForViewer: true },
      { to: "/settings", label: "Settings", icon: Settings },
    ],
  },
];

const ROUTE_TITLES: Record<string, string> = {
  "/": "Risk Overview",
  "/dashboard": "Risk Overview",
  "/transactions": "Transaction Explorer",
  "/alerts": "Risk Alerts",
  "/cases": "Investigation Cases",
  "/merchants": "Merchant Management",
  "/assistant": "AI Risk Assistant",
  "/models": "Model Performance",
  "/audit": "Audit Logs",
  "/settings": "Settings",
  "/demo": "Demo Simulator",
};

export const Layout: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [openAlerts, setOpenAlerts] = useState<AlertItem[]>([]);
  const [openAlertsCount, setOpenAlertsCount] = useState(0);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inEditable =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);
      if ((e.key === "k" && (e.ctrlKey || e.metaKey)) || (e.key === "/" && !inEditable)) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    api
      .getAlerts({ status: "open", page: 1, page_size: 4 })
      .then((res) => {
        setOpenAlerts(res.items);
        setOpenAlertsCount(res.total);
      })
      .catch(() => {});
  }, [location.pathname]);

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  const handleGlobalSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) {
      navigate("/transactions");
      return;
    }
    navigate(`/transactions?search=${encodeURIComponent(q)}`);
  };

  const basePath = `/${location.pathname.split("/").filter(Boolean)[0] || ""}`;
  const currentBreadcrumb = location.pathname.startsWith("/transactions/")
    ? "Transaction Detail"
    : ROUTE_TITLES[basePath] || "Workspace";

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] text-[#0F172A]">
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-[#0F172A]/45 backdrop-blur-[1px] lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Deep Royal Sapphire Executive Rail */}
      <aside
        aria-label="Primary Navigation"
        className={`fixed inset-y-0 left-0 z-40 bg-[#0B1B46] bg-gradient-to-b from-[#0A173B] via-[#0F2357] to-[#16337E] text-white border-r border-[#1E3A8A]/70 shadow-[6px_0_24px_rgba(11,27,70,0.12)] flex flex-col transition-all duration-200 lg:static lg:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        } ${collapsed ? "w-[88px]" : "w-[356px]"}`}
      >
        {/* Top Logo Header */}
        <div className="h-16 px-4 flex items-center justify-between bg-[#091536] border-b border-[#1E3A8A]/60 shrink-0">
          <Link to="/dashboard" className="truncate">
            {collapsed ? (
              <div className="w-10 h-10 rounded-[10px] bg-[#234DE0] bg-gradient-to-b from-[#3B6BFF] to-[#1D40AF] text-white font-heading font-extrabold text-base flex items-center justify-center shadow-[0_4px_12px_rgba(37,99,235,0.45)] ring-1 ring-white/25">
                SF
              </div>
            ) : (
              <BrandLogo size="sm" variant="light" subtitle="Risk Manager" />
            )}
          </Link>
          <button
            type="button"
            aria-label="Close navigation menu"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-1.5 rounded-[8px] text-[#DBEAFE] hover:bg-[#183178] hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
          <button
            type="button"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            onClick={() => setCollapsed((c) => !c)}
            className="hidden lg:inline-flex p-1.5 rounded-[8px] text-[#DBEAFE] hover:text-white hover:bg-[#183178] transition-colors"
          >
            {collapsed ? (
              <PanelLeftOpen className="w-5 h-5" />
            ) : (
              <PanelLeftClose className="w-5 h-5" />
            )}
          </button>
        </div>

        {/* Executive Telemetry & Navigation Stack */}
        <div className="flex-1 p-3.5 space-y-3.5 overflow-y-auto">
          {/* Card 1: Workspace Tenant Summary Card */}
          {!collapsed && (
            <div className="p-3.5 rounded-[16px] bg-[#142966] border border-[#3B82F6]/35 space-y-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#BAE6FD]">
                  <Building2 className="w-3.5 h-3.5 text-[#93C5FD]" />
                  Workspace Scope
                </span>
                <span className="px-2 py-0.5 rounded-full text-xs font-mono font-bold uppercase bg-[#1D4ED8] text-white border border-[#60A5FA]/50">
                  {user?.role || "USER"}
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-[9px] bg-[#1E40AF] border border-[#60A5FA]/50 text-white font-mono text-xs font-extrabold flex items-center justify-center shrink-0">
                  {user?.merchant_id === "mer_nova_retail"
                    ? "NR"
                    : user?.merchant_id === "mer_orbit_digital"
                      ? "OD"
                      : "HQ"}
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-mono font-bold text-white truncate">
                    {user?.merchant_id || "All Merchants (Admin)"}
                  </div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#86EFAC]">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#4ADE80]" />
                    Sandbox Active
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Card 2: Main Navigation Card */}
          <nav
            className={`rounded-[16px] bg-[#102256] border border-[#25459C]/60 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] ${
              collapsed ? "p-2 space-y-2" : "p-3 space-y-4"
            }`}
          >
            {NAV_GROUPS.map((group) => {
              const visibleItems = group.items.filter(
                (item) => !(item.hideForViewer && user?.role === "viewer")
              );
              if (visibleItems.length === 0) return null;

              return (
                <div key={group.title} className="space-y-1">
                  {!collapsed && (
                    <div className="px-2.5 pt-1 pb-1.5 text-xs font-extrabold uppercase tracking-wider text-[#93C5FD]">
                      {group.title}
                    </div>
                  )}

                  {visibleItems.map((item) => {
                    const Icon = item.icon;
                    const isOverviewAlias =
                      item.to === "/dashboard" && location.pathname === "/";
                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        onClick={() => setMobileOpen(false)}
                        title={collapsed ? item.label : undefined}
                        className={({ isActive }) => {
                          const active = isActive || isOverviewAlias;
                          return `group flex items-center justify-between px-2.5 py-2 rounded-[11px] text-sm transition-all duration-150 ${
                            active
                              ? "bg-[#234DE0] bg-gradient-to-r from-[#2563EB] to-[#234DE0] text-white font-bold shadow-[0_6px_18px_-4px_rgba(37,99,235,0.6),inset_0_1px_0_rgba(255,255,255,0.28)]"
                              : "text-[#F1F5F9] font-semibold hover:bg-[#19337A] hover:text-white"
                          } ${collapsed ? "justify-center px-2" : ""}`;
                        }}
                      >
                        {({ isActive }) => {
                          const active = isActive || isOverviewAlias;
                          return (
                            <>
                              <span className="flex items-center gap-2 min-w-0">
                                <span
                                  className={`w-6 h-6 rounded-[7px] flex items-center justify-center shrink-0 transition-colors ${
                                    active
                                      ? "bg-[#1D4ED8] text-white"
                                      : "bg-[#183178] text-[#93C5FD] group-hover:bg-[#1E40AF] group-hover:text-white"
                                  }`}
                                >
                                  <Icon className="w-4 h-4" />
                                </span>
                                {!collapsed && <span className="truncate">{item.label}</span>}
                              </span>

                              {!collapsed && item.showAlertBadge && openAlertsCount > 0 && (
                                <span
                                  className={`px-2 py-0.5 rounded-full text-xs font-mono font-bold ${
                                    active
                                      ? "bg-white text-[#1E3A8A]"
                                      : "bg-[#B91C1C] text-white border border-[#FCA5A5]/40"
                                  }`}
                                >
                                  {openAlertsCount > 99 ? "99+" : openAlertsCount}
                                </span>
                              )}

                              {!collapsed && item.tag && (
                                <span
                                  className={`hidden 2xl:inline-block px-2 py-0.5 rounded text-xs font-mono font-bold ${
                                    active
                                      ? "bg-[#1D4ED8] text-white border border-white/25"
                                      : "bg-[#166534] text-[#DCFCE7] border border-[#4ADE80]/40"
                                  }`}
                                >
                                  {item.tag}
                                </span>
                              )}
                            </>
                          );
                        }}
                      </NavLink>
                    );
                  })}
                </div>
              );
            })}
          </nav>

          {/* Card 3: Defensive Sandbox Card */}
          {!collapsed && (
            <div className="p-3.5 rounded-[16px] bg-[#142966] border border-[#3B82F6]/35 space-y-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-sm font-bold text-white">
                  <ShieldCheck className="w-4 h-4 text-[#86EFAC]" />
                  <span>Defensive Sandbox</span>
                </span>
                <span className="relative flex h-2.5 w-2.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#4ADE80] opacity-60" />
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#4ADE80]" />
                </span>
              </div>
              <p className="text-xs text-[#DBEAFE] leading-snug">
                Synthetic events only. Zero real payments blocked.
              </p>
              <Link
                to="/landing"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#93C5FD] hover:text-white transition-colors pt-0.5"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>View Product Showcase</span>
              </Link>
            </div>
          )}
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Translucent Optical-Glass Command Header */}
        <header className="h-16 px-4 sm:px-6 sf-glass border-b border-[#CBD5E1]/90 shadow-[0_1px_10px_rgba(15,23,42,0.03)] flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-[8px] border border-[#94A3B8] text-[#0F172A] hover:bg-[#F1F5F9]"
            >
              <Menu className="w-5 h-5" />
            </button>

            <nav aria-label="Breadcrumb" className="hidden sm:flex items-center gap-2 text-base whitespace-nowrap min-w-0">
              <Link to="/dashboard" className="hidden 2xl:inline text-[#334155] hover:text-[#234DE0] font-semibold shrink-0">
                SmartFraud AI
              </Link>
              <ChevronRight className="hidden 2xl:inline w-4 h-4 text-[#475569] shrink-0" />
              <span className="font-bold text-[#0F172A] truncate">{currentBreadcrumb}</span>
            </nav>

            <span className="hidden 2xl:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#DCFCE7] border border-[#86EFAC] text-xs font-mono font-bold text-[#14532D] shrink-0">
              <span className="w-2 h-2 rounded-full bg-[#16A34A] animate-pulse" />
              Engine Live • v1.0.0
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <form onSubmit={handleGlobalSearch} className="hidden md:block relative w-48 xl:w-56">
              <Search className="w-4 h-4 text-[#334155] absolute left-3 top-3.5 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="search"
                aria-label="Search transactions by ID"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search tx ID..."
                className="w-full min-h-[44px] py-2 pl-9 pr-10 text-sm text-[#0F172A] placeholder-[#475569] rounded-[8px] border border-[#94A3B8] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-[#234DE0] focus:ring-2 focus:ring-[#234DE0]/20 transition-colors"
              />
              {!searchQuery && (
                <kbd
                  aria-hidden="true"
                  className="hidden xl:inline-flex items-center justify-center px-1.5 py-0.5 text-xs font-mono font-bold text-[#334155] bg-white border border-[#CBD5E1] rounded absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                >
                  /
                </kbd>
              )}
            </form>

            <Dropdown
              trigger={
                <button
                  type="button"
                  aria-label="Risk alert notifications"
                  className="relative p-2.5 rounded-[8px] border border-[#94A3B8] bg-white text-[#0F172A] hover:bg-[#F8FAFC] hover:border-[#234DE0] transition-colors"
                >
                  <Bell className="w-4 h-4" />
                  {openAlertsCount > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-[20px] px-1 rounded-full bg-[#B91C1C] text-white text-xs font-bold flex items-center justify-center">
                      {openAlertsCount > 99 ? "99+" : openAlertsCount}
                    </span>
                  )}
                </button>
              }
            >
              <div className="px-4 py-2.5 border-b border-[#CBD5E1] flex items-center justify-between">
                <span className="text-xs font-bold text-[#0F172A]">Open Risk Alerts</span>
                <span className="text-xs font-mono font-bold text-[#1E3A8A]">
                  {openAlertsCount}
                </span>
              </div>
              {openAlerts.length === 0 ? (
                <div className="px-4 py-4 text-xs text-[#334155] text-center">
                  No open alerts pending.
                </div>
              ) : (
                <div className="divide-y divide-[#CBD5E1]">
                  {openAlerts.map((al) => (
                    <button
                      key={al.id}
                      type="button"
                      onClick={() => navigate(`/transactions/${al.transaction_id}`)}
                      className="w-full text-left px-4 py-2.5 hover:bg-[#F8FAFC] transition-colors space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-[#0F172A] truncate">
                          {al.external_tx_id || al.transaction_id}
                        </span>
                        <RiskLevelBadge level={al.risk_level} />
                      </div>
                      <p className="text-xs text-[#334155] line-clamp-1">{al.summary}</p>
                    </button>
                  ))}
                </div>
              )}
              <div className="px-4 py-2.5 border-t border-[#CBD5E1] bg-[#F8FAFC]">
                <Link
                  to="/alerts"
                  className="text-xs font-bold text-[#1E3A8A] hover:underline block text-center"
                >
                  View All Risk Alerts →
                </Link>
              </div>
            </Dropdown>

            <Dropdown
              trigger={
                <button
                  type="button"
                  aria-label="User profile menu"
                  className="inline-flex items-center gap-2.5 pl-2 pr-3 py-1.5 rounded-[10px] border border-[#94A3B8] bg-white hover:bg-[#F8FAFC] hover:border-[#234DE0] transition-all shadow-xs"
                >
                  <div className="w-7 h-7 rounded-full bg-[#234DE0] bg-gradient-to-b from-[#2E5BFF] to-[#1D4ED8] ring-2 ring-[#234DE0]/20 text-white text-xs font-bold flex items-center justify-center">
                    {(user?.full_name || "U").charAt(0).toUpperCase()}
                  </div>
                  <div className="hidden sm:block text-left leading-tight">
                    <div className="text-xs font-bold text-[#0F172A] max-w-[130px] truncate">
                      {user?.full_name?.split("(")[0].trim()}
                    </div>
                    <div className="text-xs font-mono font-bold uppercase text-[#1E3A8A]">
                      {user?.role}
                    </div>
                  </div>
                  <ChevronDown className="w-4 h-4 text-[#334155]" />
                </button>
              }
            >
              <div className="px-4 py-2.5 border-b border-[#CBD5E1]">
                <div className="text-xs font-bold text-[#0F172A] truncate">{user?.email}</div>
                <div className="text-xs font-mono font-semibold text-[#1E3A8A] mt-0.5">
                  Scope: {user?.merchant_id || "ALL_MERCHANTS"}
                </div>
              </div>
              <Link
                to="/settings"
                className="flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC]"
              >
                <Settings className="w-4 h-4 text-[#234DE0]" />
                Workspace Settings
              </Link>
              <Link
                to="/landing"
                className="flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC]"
              >
                <ExternalLink className="w-4 h-4 text-[#234DE0]" />
                Product Overview Page
              </Link>
              <div className="border-t border-[#CBD5E1] mt-1 pt-1">
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full flex items-center gap-2 px-4 py-2.5 text-xs font-bold text-[#991B1B] hover:bg-[#FEE2E2]"
                >
                  <LogOut className="w-4 h-4" />
                  Sign Out
                </button>
              </div>
            </Dropdown>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 sf-grid-bg bg-[#F2F6FC]">
          <div key={location.pathname} className="max-w-[1440px] mx-auto sf-animate-in">
            <ErrorBoundary>
              <Outlet />
            </ErrorBoundary>
          </div>
        </main>
      </div>
    </div>
  );
};
