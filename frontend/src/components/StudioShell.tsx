"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  Bell,
  Camera,
  ChevronLeft,
  ChevronRight,
  Eraser,
  Grid2x2,
  History,
  Image as ImageIcon,
  Languages,
  LayoutDashboard,
  Menu,
  Moon,
  Printer,
  Search,
  Settings,
  Sparkles,
  Sun,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { useStudio } from "@/components/StudioContext";
import { LABELS } from "@/lib/i18n";

interface NavItem {
  href: string;
  labelKey: keyof typeof LABELS;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { href: "/", labelKey: "dashboard", icon: LayoutDashboard },
  { href: "/passport", labelKey: "passport", icon: Camera },
  { href: "/white-background", labelKey: "whiteBg", icon: UserCheck },
  { href: "/multiple-prints", labelKey: "multiplePrints", icon: Grid2x2 },
  { href: "/photo-cleanup", labelKey: "photoCleanup", icon: Eraser },
  { href: "/statistics", labelKey: "statistics", icon: BarChart3 },
  { href: "/orders", labelKey: "printOrders", icon: Printer },
  { href: "/customers", labelKey: "customers", icon: Users },
  { href: "/history", labelKey: "history", icon: History },
  { href: "/other-services", labelKey: "otherServices", icon: Sparkles },
  { href: "/settings", labelKey: "settings", icon: Settings },
];

export function StudioShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { settings, health, theme, lang, setTheme, setLang } = useStudio();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<{
    customers: Array<{ id: string; name: string; phone: string }>;
    orders: Array<{ id: string; orderNumber: string; customerName: string; totalAmount: number }>;
  }>({ customers: [], orders: [] });

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!searchOpen) return;
    const t = setTimeout(async () => {
      try {
        const q = encodeURIComponent(searchQuery.trim());
        const [cRes, oRes] = await Promise.all([
          fetch(`/api/customers?q=${q}`),
          fetch(`/api/orders?q=${q}`),
        ]);
        const cJson = cRes.ok ? await cRes.json() : { customers: [] };
        const oJson = oRes.ok ? await oRes.json() : { orders: [] };
        setSearchResults({
          customers: (cJson.customers || []).slice(0, 5),
          orders: (oJson.orders || []).slice(0, 5),
        });
      } catch {}
    }, 200);
    return () => clearTimeout(t);
  }, [searchOpen, searchQuery]);

  const aiLoading = health === null;
  const aiOnline = health?.aiEngine?.online ?? false;
  const aiMode = health?.aiEngine?.mode ?? "local";
  const aiConfigured = health?.aiEngine?.configured ?? true;
  const dbOnline = health?.database?.online ?? true;

  return (
    <div className="flex min-h-screen w-full" style={{ backgroundColor: "var(--bg-primary)" }}>
      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/70 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Left Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex flex-col border-r transition-all duration-300 lg:sticky lg:top-0 lg:h-screen ${
          collapsed ? "w-20" : "w-68"
        } ${mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}`}
        style={{
          backgroundColor: "var(--bg-secondary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        {/* Brand Header */}
        <div
          className="flex h-20 items-center justify-between border-b px-4"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <Link href="/" className="flex items-center gap-3 overflow-hidden">
            {settings.logoUrl ? (
              <img
                src={settings.logoUrl}
                alt={settings.shopName}
                className="h-10 w-10 shrink-0 rounded-xl object-cover ring-1 ring-white/15"
              />
            ) : (
              <div
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl font-display text-lg font-black tracking-tight"
                style={{ backgroundColor: "var(--accent)", color: "var(--accent-ink)" }}
              >
                SR
              </div>
            )}
            {!collapsed && (
              <div className="min-w-0">
                <div className="truncate font-display text-base font-bold tracking-wider">
                  {settings.shopName}
                </div>
                <div className="truncate text-[11px] text-[var(--text-secondary)]">
                  AI Photo & Print
                </div>
              </div>
            )}
          </Link>

          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            title={collapsed ? "Expand Sidebar" : "Collapse Sidebar"}
            className="hidden h-8 w-8 items-center justify-center rounded-lg border text-[var(--text-secondary)] hover:text-[var(--text-primary)] lg:flex"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1.5 text-[var(--text-secondary)] lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 space-y-1.5 overflow-y-auto px-3 py-4">
          {NAV_ITEMS.map((item) => {
            const active =
              item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            const Icon = item.icon;
            const label = LABELS[item.labelKey];

            return (
              <Link
                key={item.href}
                href={item.href}
                title={label.en}
                className={`group relative flex min-h-[46px] items-center gap-3.5 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all ${
                  active
                    ? "font-semibold"
                    : "text-[var(--text-secondary)] hover:bg-white/5 hover:text-[var(--text-primary)]"
                }`}
                style={
                  active
                    ? {
                        backgroundColor: "var(--accent)",
                        color: "var(--accent-ink)",
                        boxShadow: "0 0 24px var(--accent-glow)",
                      }
                    : undefined
                }
              >
                <Icon className="h-5 w-5 shrink-0" />
                {!collapsed && (
                  <div className="min-w-0 flex-1 leading-tight">
                    <div className="truncate">{label.en}</div>
                    {lang === "bilingual" && (
                      <div
                        className={`truncate text-[11px] ${
                          active ? "opacity-80" : "text-[var(--text-secondary)]"
                        }`}
                      >
                        {label.ta}
                      </div>
                    )}
                  </div>
                )}
              </Link>
            );
          })}
        </nav>

        {/* AI Engine Live Status Footer */}
        <div
          className="border-t p-3"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div
            className="flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-xs"
            style={{
              backgroundColor: "var(--bg-card)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <span
              className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                aiOnline ? "bg-emerald-400 shadow-[0_0_10px_#34d399]" : "bg-amber-400"
              }`}
            />
            {!collapsed && (
              <div className="min-w-0">
                <div className="truncate font-semibold">
                  {aiLoading
                    ? "Checking AI Engine..."
                    : aiOnline
                    ? "AI Engine Ready"
                    : "AI Engine Offline"}
                </div>
                <div className="truncate text-[11px] text-[var(--text-secondary)]">
                  {aiLoading
                    ? "Connecting to backend..."
                    : aiOnline
                    ? aiMode === "cloud"
                      ? "Render AI + rembg live"
                      : "OpenCV + rembg live"
                    : !aiConfigured
                    ? "Set PYTHON_AI_URL in Vercel"
                    : aiMode === "cloud"
                    ? "Render backend unreachable"
                    : "Start port 8000 backend"}
                </div>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Main Content Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Minimal Navigation Bar */}
        <header
          className="sticky top-0 z-30 flex h-20 items-center justify-between border-b px-4 backdrop-blur-md lg:px-8"
          style={{
            backgroundColor: "color-mix(in srgb, var(--bg-primary) 88%, transparent)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="flex h-11 w-11 items-center justify-center rounded-xl border lg:hidden"
              style={{ borderColor: "var(--border-subtle)" }}
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden items-center gap-2 sm:flex">
              <ImageIcon className="h-4 w-4" style={{ color: "var(--accent)" }} />
              <span className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--text-secondary)]">
                {settings.shopName} • STUDIO WORKSPACE
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Language Switch */}
            <button
              type="button"
              onClick={() => setLang(lang === "bilingual" ? "en" : "bilingual")}
              className="flex h-10 items-center gap-2 rounded-xl border px-3 text-xs font-semibold transition hover:border-[var(--accent)]"
              style={{
                backgroundColor: "var(--bg-card)",
                borderColor: "var(--border-subtle)",
              }}
              title="Toggle English / Tamil labels"
            >
              <Languages className="h-4 w-4" style={{ color: "var(--accent)" }} />
              <span>{lang === "bilingual" ? "EN + தமிழ்" : "English"}</span>
            </button>

            {/* Theme Switch */}
            <button
              type="button"
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
              className="flex h-10 w-10 items-center justify-center rounded-xl border transition hover:border-[var(--accent)]"
              style={{
                backgroundColor: "var(--bg-card)",
                borderColor: "var(--border-subtle)",
              }}
              title="Switch Dark / Light Theme"
              aria-label="Toggle theme"
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4 text-amber-300" />
              ) : (
                <Moon className="h-4 w-4 text-slate-700" />
              )}
            </button>

            {/* Search Icon */}
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="flex h-10 w-10 items-center justify-center rounded-xl border transition hover:border-[var(--accent)]"
              style={{
                backgroundColor: "var(--bg-card)",
                borderColor: "var(--border-subtle)",
              }}
              title="Quick Search Customers & Orders"
              aria-label="Search"
            >
              <Search className="h-4 w-4" />
            </button>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                className="relative flex h-10 w-10 items-center justify-center rounded-xl border transition hover:border-[var(--accent)]"
                style={{
                  backgroundColor: "var(--bg-card)",
                  borderColor: "var(--border-subtle)",
                }}
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                {(!aiOnline || !dbOnline) && (
                  <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-amber-400" />
                )}
              </button>

              {notifOpen && (
                <div
                  className="absolute right-0 mt-2 w-80 rounded-2xl border p-4 shadow-2xl"
                  style={{
                    backgroundColor: "var(--bg-card)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <div className="flex items-center justify-between pb-2">
                    <span className="text-xs font-bold uppercase tracking-wider">
                      Studio System Status
                    </span>
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      className="text-[var(--text-secondary)]"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="space-y-2 text-xs">
                    <div className="rounded-xl border p-3" style={{ borderColor: "var(--border-subtle)" }}>
                      <div className="font-semibold">
                        Database:{" "}
                        {dbOnline
                          ? `Connected (${health?.database?.provider === "postgresql" ? "Neon PostgreSQL" : "SQLite"})`
                          : "Disconnected"}
                      </div>
                      {!dbOnline && health?.database?.error && (
                        <p className="mt-1 text-red-400">{health.database.error}</p>
                      )}
                    </div>
                    <div className="rounded-xl border p-3" style={{ borderColor: "var(--border-subtle)" }}>
                      <div className="font-semibold">
                        AI Vision Engine:{" "}
                        {aiOnline
                          ? aiMode === "cloud"
                            ? "Online (Render Cloud)"
                            : "Online (Port 8000)"
                          : "Offline"}
                      </div>
                      {!aiOnline && (
                        <p className="mt-1 text-[var(--text-secondary)]">
                          {health?.aiEngine?.error ||
                            (aiMode === "cloud"
                              ? "Set PYTHON_AI_URL in Vercel Environment Variables to your Render FastAPI URL."
                              : "Run start-studio.bat or start FastAPI uvicorn on port 8000 for photo processing.")}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Studio Operator Profile */}
            <Link
              href="/settings"
              className="hidden items-center gap-2.5 rounded-xl border px-3 py-1.5 sm:flex"
              style={{
                backgroundColor: "var(--bg-card)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div
                className="flex h-7 w-7 items-center justify-center rounded-lg text-xs font-black"
                style={{ backgroundColor: "var(--accent)", color: "var(--accent-ink)" }}
              >
                S
              </div>
              <div className="text-left leading-tight">
                <div className="text-xs font-bold">Studio Desk</div>
                <div className="text-[10px] text-[var(--text-secondary)]">Operator</div>
              </div>
            </Link>
          </div>
        </header>

        {/* Page Container */}
        <main className="flex-1 px-4 py-6 lg:px-8 lg:py-8">{children}</main>
      </div>

      {/* Quick Global Search Modal */}
      {searchOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/75 p-4 pt-20 backdrop-blur-sm">
          <div
            className="w-full max-w-xl rounded-2xl border p-5 shadow-2xl"
            style={{
              backgroundColor: "var(--bg-card)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div className="flex items-center gap-3 border-b pb-3" style={{ borderColor: "var(--border-subtle)" }}>
              <Search className="h-5 w-5" style={{ color: "var(--accent)" }} />
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search customer name, phone, or order number..."
                className="w-full bg-transparent text-sm outline-none"
              />
              <button type="button" onClick={() => setSearchOpen(false)}>
                <X className="h-5 w-5 text-[var(--text-secondary)]" />
              </button>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                  Customers
                </div>
                {searchResults.customers.length === 0 ? (
                  <div className="text-xs text-[var(--text-secondary)]">No matching customers</div>
                ) : (
                  <div className="space-y-1.5">
                    {searchResults.customers.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          setSearchOpen(false);
                          router.push(`/customers?q=${encodeURIComponent(c.phone)}`);
                        }}
                        className="block w-full rounded-xl border p-2.5 text-left text-xs hover:border-[var(--accent)]"
                        style={{ borderColor: "var(--border-subtle)" }}
                      >
                        <div className="font-semibold">{c.name}</div>
                        <div className="text-[var(--text-secondary)]">{c.phone}</div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                  Print Orders
                </div>
                {searchResults.orders.length === 0 ? (
                  <div className="text-xs text-[var(--text-secondary)]">No matching orders</div>
                ) : (
                  <div className="space-y-1.5">
                    {searchResults.orders.map((o) => (
                      <button
                        key={o.id}
                        type="button"
                        onClick={() => {
                          setSearchOpen(false);
                          router.push(`/orders?q=${encodeURIComponent(o.orderNumber)}`);
                        }}
                        className="block w-full rounded-xl border p-2.5 text-left text-xs hover:border-[var(--accent)]"
                        style={{ borderColor: "var(--border-subtle)" }}
                      >
                        <div className="font-semibold">{o.orderNumber}</div>
                        <div className="text-[var(--text-secondary)]">
                          {o.customerName} • ₹{o.totalAmount}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
