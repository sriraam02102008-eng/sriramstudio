"use client";

import React, { useCallback, useEffect, useState } from "react";
import { BarChart3, Calendar, Filter, RefreshCw, Users } from "lucide-react";

interface WindowStats {
  jobs: number;
  photos: number;
  passportOriginal: number;
  passportWhite: number;
  multipleSheets: number;
  cleanup: number;
}

interface StatsResponse {
  today: WindowStats;
  week: WindowStats;
  month: WindowStats;
  year: WindowStats;
  allTime: WindowStats;
  filtered: { jobs: number; photos: number };
  business: {
    totalCustomers: number;
    totalOrders: number;
    completedOrders: number;
    totalSales: number;
    pendingPayments: number;
  };
  dailySeries: Array<{ date: string; label: string; photos: number; jobs: number }>;
  monthlySeries: Array<{ month: string; photos: number; jobs: number; passport: number; whiteBg: number }>;
  yearlySeries: Array<{ year: string; photos: number; jobs: number }>;
}

export default function StatisticsPage() {
  const [data, setData] = useState<StatsResponse | null>(null);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [loading, setLoading] = useState(true);

  const loadStats = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (from) params.set("from", from);
      if (to) params.set("to", to);
      const res = await fetch(`/api/statistics?${params.toString()}`, { cache: "no-store" });
      if (res.ok) {
        setData(await res.json());
      }
    } finally {
      setLoading(false);
    }
  }, [from, to]);

  useEffect(() => {
    void loadStats();
  }, [loadStats]);

  const maxDaily = Math.max(1, ...(data?.dailySeries.map((d) => d.photos) || [1]));
  const maxMonthly = Math.max(1, ...(data?.monthlySeries.map((m) => m.photos) || [1]));

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="text-xs font-bold uppercase tracking-[0.2em]" style={{ color: "var(--accent)" }}>
            LIVE PHOTO & REVENUE ANALYTICS
          </div>
          <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
            Photo Statistics
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Counts only successfully processed & saved jobs (excludes failed or cancelled jobs)
          </p>
        </div>

        {/* Date Filter Bar */}
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border p-2.5" style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-subtle)" }}>
          <Calendar className="ml-1 h-4 w-4 text-[var(--text-secondary)]" />
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="rounded-lg border bg-transparent px-2.5 py-1.5 text-xs"
            style={{ borderColor: "var(--border-subtle)" }}
          />
          <span className="text-xs text-[var(--text-secondary)]">to</span>
          <input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="rounded-lg border bg-transparent px-2.5 py-1.5 text-xs"
            style={{ borderColor: "var(--border-subtle)" }}
          />
          <button
            type="button"
            onClick={() => void loadStats()}
            className="btn-accent flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs"
          >
            <Filter className="h-3.5 w-3.5" /> Apply
          </button>
          {(from || to) && (
            <button
              type="button"
              onClick={() => {
                setFrom("");
                setTo("");
              }}
              className="flex h-9 items-center gap-1 rounded-xl border px-3 text-xs"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {loading && !data ? (
        <div className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
          <RefreshCw className="h-4 w-4 animate-spin" /> Loading real SQLite statistics...
        </div>
      ) : (
        data && (
          <>
            {/* 4 Time Horizon Cards: Today, Week, Month, Year */}
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {[
                { title: "Today", w: data.today, accent: true },
                { title: "This Week", w: data.week },
                { title: "This Month", w: data.month },
                { title: "This Year", w: data.year },
              ].map((card) => (
                <div key={card.title} className="studio-card rounded-2xl p-6">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                      {card.title}
                    </span>
                    <BarChart3 className="h-4 w-4" style={{ color: "var(--accent)" }} />
                  </div>
                  <div
                    className="mt-3 font-display text-5xl font-black tracking-tight"
                    style={{ color: card.accent ? "var(--accent)" : "var(--text-primary)" }}
                  >
                    {card.w.photos}
                  </div>
                  <div className="mt-1 text-xs text-[var(--text-secondary)]">
                    Total Photos ({card.w.jobs} completed jobs)
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-2 border-t pt-3 text-[11px]" style={{ borderColor: "var(--border-subtle)" }}>
                    <div>Passport Orig: <strong>{card.w.passportOriginal}</strong></div>
                    <div>White BG: <strong>{card.w.passportWhite}</strong></div>
                    <div>Multi Sheet: <strong>{card.w.multipleSheets}</strong></div>
                    <div>Cleanup: <strong>{card.w.cleanup}</strong></div>
                  </div>
                </div>
              ))}
            </div>

            {/* Totals Summary Strip */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="studio-card rounded-2xl p-5">
                <div className="flex items-center gap-2 text-xs font-bold uppercase text-[var(--text-secondary)]">
                  <Users className="h-4 w-4" style={{ color: "var(--accent)" }} />
                  Total Customers
                </div>
                <div className="mt-2 font-display text-3xl font-black">
                  {data.business.totalCustomers}
                </div>
              </div>
              <div className="studio-card rounded-2xl p-5">
                <div className="text-xs font-bold uppercase text-[var(--text-secondary)]">
                  All-Time Photos Processed
                </div>
                <div className="mt-2 font-display text-3xl font-black">
                  {data.allTime.photos}
                </div>
              </div>
              <div className="studio-card rounded-2xl p-5">
                <div className="text-xs font-bold uppercase text-[var(--text-secondary)]">
                  {from || to ? "Filtered Range Photos" : "Total Order Revenue"}
                </div>
                <div className="mt-2 font-display text-3xl font-black" style={{ color: "var(--accent)" }}>
                  {from || to ? data.filtered.photos : `₹${Math.round(data.business.totalSales).toLocaleString("en-IN")}`}
                </div>
              </div>
              <div className="studio-card rounded-2xl p-5">
                <div className="text-xs font-bold uppercase text-[var(--text-secondary)]">
                  Pending Print Balances
                </div>
                <div className="mt-2 font-display text-3xl font-black text-amber-400">
                  ₹{Math.round(data.business.pendingPayments).toLocaleString("en-IN")}
                </div>
              </div>
            </div>

            {/* Interactive Charts: 14-Day Daily + 12-Month Comparison */}
            <div className="grid gap-6 lg:grid-cols-2">
              <div className="studio-card rounded-2xl p-6">
                <div className="mb-4 font-display text-lg font-bold uppercase">
                  Daily Photo-Processing Activity (Last 14 Days)
                </div>
                <div
                  className="grid h-52 items-end gap-2 pt-4"
                  style={{ gridTemplateColumns: "repeat(14, minmax(0, 1fr))" }}
                >
                  {data.dailySeries.map((d) => {
                    const pct = d.photos > 0 ? Math.max(10, Math.round((d.photos / maxDaily) * 100)) : 3;
                    return (
                      <div key={d.date} className="group flex h-full flex-col items-center justify-end gap-1.5">
                        <span className="text-[10px] font-bold">{d.photos > 0 ? d.photos : ""}</span>
                        <div
                          className="w-full rounded-t-md transition-all"
                          style={{
                            height: `${pct}%`,
                            backgroundColor: d.photos > 0 ? "var(--accent)" : "var(--border-subtle)",
                          }}
                          title={`${d.label}: ${d.photos} photos (${d.jobs} jobs)`}
                        />
                        <span className="truncate text-[10px] text-[var(--text-secondary)]">
                          {d.label.split(" ")[0]}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="studio-card rounded-2xl p-6">
                <div className="mb-4 font-display text-lg font-bold uppercase">
                  Monthly Photo Volume ({new Date().getFullYear()})
                </div>
                <div className="grid h-52 grid-cols-12 items-end gap-2 pt-4">
                  {data.monthlySeries.map((m) => {
                    const pct = m.photos > 0 ? Math.max(10, Math.round((m.photos / maxMonthly) * 100)) : 3;
                    return (
                      <div key={m.month} className="flex h-full flex-col items-center justify-end gap-1.5">
                        <span className="text-[10px] font-bold">{m.photos > 0 ? m.photos : ""}</span>
                        <div
                          className="w-full rounded-t-md transition-all"
                          style={{
                            height: `${pct}%`,
                            backgroundColor: m.photos > 0 ? "var(--accent)" : "var(--border-subtle)",
                          }}
                          title={`${m.month}: ${m.photos} photos (Orig: ${m.passport}, White: ${m.whiteBg})`}
                        />
                        <span className="text-[10px] text-[var(--text-secondary)]">{m.month}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Yearly Breakdown Table */}
            <div className="studio-card rounded-2xl p-6">
              <div className="mb-4 font-display text-lg font-bold uppercase">Yearly Summary</div>
              <div className="grid gap-3 sm:grid-cols-3 md:grid-cols-4">
                {data.yearlySeries.map((y) => (
                  <div
                    key={y.year}
                    className="rounded-xl border p-4"
                    style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-secondary)" }}
                  >
                    <div className="text-xs font-bold text-[var(--text-secondary)]">Year {y.year}</div>
                    <div className="mt-1 font-display text-2xl font-black" style={{ color: "var(--accent)" }}>
                      {y.photos} photos
                    </div>
                    <div className="text-xs text-[var(--text-secondary)]">{y.jobs} completed jobs</div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )
      )}
    </div>
  );
}
