"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  BarChart3,
  Camera,
  Eraser,
  Grid2x2,
  Printer,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Users,
} from "lucide-react";
import { useStudio } from "@/components/StudioContext";
import { LABELS } from "@/lib/i18n";

interface StatsSnapshot {
  today: { photos: number; jobs: number; passportOriginal: number; passportWhite: number };
  week: { photos: number; jobs: number };
  month: { photos: number; jobs: number };
  year: { photos: number; jobs: number };
  business: {
    totalCustomers: number;
    totalOrders: number;
    completedOrders: number;
    totalSales: number;
    pendingPayments: number;
  };
  dailySeries: Array<{ date: string; label: string; photos: number; jobs: number }>;
}

export default function DashboardHomePage() {
  const { settings, health, lang } = useStudio();
  const [stats, setStats] = useState<StatsSnapshot | null>(null);

  useEffect(() => {
    fetch("/api/statistics", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) setStats(d);
      })
      .catch(() => {});
  }, []);

  const maxDaily = Math.max(1, ...(stats?.dailySeries?.map((d) => d.photos) || [1]));

  return (
    <div className="space-y-14 pb-10">
      {/* EDITORIAL HERO SECTION */}
      <section className="grid items-center gap-8 lg:grid-cols-12 lg:gap-12">
        <div className="space-y-6 lg:col-span-7">
          <div className="inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-[11px] font-bold uppercase tracking-[0.22em]" style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-card)" }}>
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: "var(--accent)" }} />
            <span>{settings.shopName} • AI STUDIO OS</span>
          </div>

          <h1 className="font-display text-5xl font-black uppercase leading-[0.94] tracking-tight sm:text-6xl xl:text-7xl">
            WE CREATE
            <br />
            <span style={{ color: "var(--accent)" }}>PERFECT</span>
            <br />
            PHOTOGRAPHS.
          </h1>

          <p className="max-w-xl text-base leading-relaxed text-[var(--text-secondary)] sm:text-lg">
            Professional photography, intelligent editing and premium printing — all in one place.
          </p>

          <div className="flex flex-wrap items-center gap-4 pt-2">
            <Link
              href="/passport"
              className="btn-accent flex min-h-[56px] items-center gap-3 rounded-2xl px-7 text-sm uppercase tracking-wider"
            >
              <Camera className="h-5 w-5" />
              <span>{LABELS.passport.en}</span>
              <ArrowUpRight className="h-4 w-4" />
            </Link>

            <Link
              href="/white-background"
              className="flex min-h-[56px] items-center gap-3 rounded-2xl border px-7 text-sm font-bold uppercase tracking-wider transition hover:border-[var(--accent)]"
              style={{
                backgroundColor: "var(--bg-card)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <UserCheck className="h-5 w-5" style={{ color: "var(--accent)" }} />
              <span>{LABELS.whiteBg.en}</span>
              <ArrowUpRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="flex flex-wrap items-center gap-5 pt-2 text-xs text-[var(--text-secondary)]">
            <span className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4" style={{ color: "var(--accent)" }} />
              Original Face Identity Lock
            </span>
            <span className="flex items-center gap-2">
              <Grid2x2 className="h-4 w-4" style={{ color: "var(--accent)" }} />
              {settings.defaultWidthCm} × {settings.defaultHeightCm} cm @ {settings.defaultDpi} DPI
            </span>
          </div>
        </div>

        {/* Hero Visual Composition with Subtle Neon Glow */}
        <div className="relative lg:col-span-5">
          <div
            className="pointer-events-none absolute -inset-4 rounded-[32px] opacity-60 blur-3xl"
            style={{ background: "radial-gradient(circle at 60% 40%, var(--accent-glow), transparent 70%)" }}
          />
          <div
            className="relative overflow-hidden rounded-[28px] border shadow-2xl"
            style={{
              backgroundColor: "var(--bg-card)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <img
              src="/images/hero-studio.jpg"
              alt="Sriraam Studio Photography Setup"
              className="aspect-[4/4.2] w-full object-cover transition duration-500 hover:scale-[1.03]"
            />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/50 to-transparent p-6 text-white">
              <div className="flex items-end justify-between gap-4">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-[0.2em]" style={{ color: "var(--accent)" }}>
                    {health?.aiEngine?.online ? "AI VISION ACTIVE" : "LOCAL STUDIO MODE"}
                  </div>
                  <div className="mt-1 font-display text-xl font-bold">
                    Touch & Process in Seconds
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-display text-3xl font-black" style={{ color: "var(--accent)" }}>
                    {stats?.today.photos ?? 0}
                  </div>
                  <div className="text-[10px] uppercase tracking-wider text-neutral-300">
                    Photos Today
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* EXPLORE OUR SERVICES — ASYMMETRIC EDITORIAL IMAGE GRID */}
      <section className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4 border-t pt-8" style={{ borderColor: "var(--border-subtle)" }}>
          <div>
            <div className="text-xs font-bold uppercase tracking-[0.24em]" style={{ color: "var(--accent)" }}>
              TOUCH ANY IMAGE TO START
            </div>
            <h2 className="mt-1 font-display text-3xl font-black uppercase tracking-tight sm:text-4xl">
              EXPLORE OUR SERVICES
            </h2>
          </div>
          <Link
            href="/other-services"
            className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] hover:text-[var(--accent)]"
          >
            All Photo Services <ArrowUpRight className="h-4 w-4" />
          </Link>
        </div>

        {/* Row 1: Prominent Passport Services (Service 1 Largest + Service 2) */}
        <div className="grid gap-6 lg:grid-cols-12">
          {/* SERVICE 1: PASSPORT PHOTO - ORIGINAL BACKGROUND */}
          <Link
            href="/passport"
            className="studio-card group relative overflow-hidden rounded-[26px] lg:col-span-7"
          >
            <div className="relative h-72 overflow-hidden sm:h-88">
              <img
                src="/images/service-passport-original.jpg"
                alt="Passport Photo Original Background"
                className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black via-black/45 to-transparent" />
              <div className="absolute left-5 top-5 flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[11px] font-black uppercase tracking-wider" style={{ backgroundColor: "var(--accent)", color: "var(--accent-ink)" }}>
                <Camera className="h-3.5 w-3.5" />
                #1 MOST USED
              </div>
              <div className="absolute right-5 top-5 flex h-11 w-11 items-center justify-center rounded-full border border-white/25 bg-black/50 text-white transition group-hover:border-transparent group-hover:bg-[var(--accent)] group-hover:text-black">
                <ArrowUpRight className="h-5 w-5" />
              </div>

              <div className="absolute inset-x-0 bottom-0 p-6 text-white">
                <h3 className="font-display text-2xl font-extrabold uppercase tracking-tight sm:text-3xl">
                  {LABELS.passport.en} — Original Background
                </h3>
                {lang === "bilingual" && (
                  <p className="mt-1 text-sm font-semibold" style={{ color: "var(--accent)" }}>
                    {LABELS.passport.ta}
                  </p>
                )}
                <p className="mt-2 max-w-lg text-xs text-neutral-300 sm:text-sm">
                  Auto face crop, shadow cleanup, natural exposure & exact 3.05 × 4.05 cm (200 DPI) print output with Face Identity Lock.
                </p>
              </div>
            </div>
          </Link>

          {/* SERVICE 2: PASSPORT PHOTO - WHITE BACKGROUND */}
          <Link
            href="/white-background"
            className="studio-card group relative overflow-hidden rounded-[26px] lg:col-span-5"
          >
            <div className="relative h-72 overflow-hidden sm:h-88">
              <img
                src="/images/service-passport-white.jpg"
                alt="White Background Passport Photo"
                className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black via-black/45 to-transparent" />
              <div className="absolute left-5 top-5 flex items-center gap-2 rounded-full border border-white/25 bg-black/65 px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-wider text-white">
                <UserCheck className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
                PURE #FFFFFF
              </div>
              <div className="absolute right-5 top-5 flex h-11 w-11 items-center justify-center rounded-full border border-white/25 bg-black/50 text-white transition group-hover:border-transparent group-hover:bg-[var(--accent)] group-hover:text-black">
                <ArrowUpRight className="h-5 w-5" />
              </div>

              <div className="absolute inset-x-0 bottom-0 p-6 text-white">
                <h3 className="font-display text-2xl font-extrabold uppercase tracking-tight">
                  {LABELS.whiteBg.en} Passport
                </h3>
                {lang === "bilingual" && (
                  <p className="mt-1 text-sm font-semibold" style={{ color: "var(--accent)" }}>
                    {LABELS.whiteBg.ta} பாஸ்போர்ட்
                  </p>
                )}
                <p className="mt-2 text-xs text-neutral-300 sm:text-sm">
                  AI background cutout with crisp hair edges, zero white patches & pure white backdrop.
                </p>
              </div>
            </div>
          </Link>
        </div>

        {/* Row 2: Multiple Prints, Photo Cleanup, Print Orders, Customers */}
        <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-4">
          {[
            {
              href: "/multiple-prints",
              img: "/images/service-multiple-prints.jpg",
              icon: Grid2x2,
              en: "Multiple Passport Prints",
              ta: LABELS.multiplePrints.ta,
              desc: "4, 8, 16, 32 or custom copies on A4 & 4×6 sheets (JPEG + PDF)",
            },
            {
              href: "/photo-cleanup",
              img: "/images/service-photo-cleanup.jpg",
              icon: Eraser,
              en: "Photo Cleanup",
              ta: LABELS.photoCleanup.ta,
              desc: "Old photo restoration, blur fix, noise & scratch removal",
            },
            {
              href: "/orders",
              img: "/images/service-print-orders.jpg",
              icon: Printer,
              en: "Print Order Management",
              ta: LABELS.printOrders.ta,
              desc: "Customer orders, copies, advance payment & delivery tracking",
            },
            {
              href: "/customers",
              img: "/images/service-customers.jpg",
              icon: Users,
              en: "Customer Management",
              ta: LABELS.customers.ta,
              desc: "Search repeat customers, phone records & order history",
            },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <Link
                key={card.href}
                href={card.href}
                className="studio-card group flex flex-col overflow-hidden rounded-[22px]"
              >
                <div className="relative h-52 overflow-hidden">
                  <img
                    src={card.img}
                    alt={card.en}
                    className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                  <div className="absolute right-3.5 top-3.5 flex h-9 w-9 items-center justify-center rounded-full border border-white/25 bg-black/55 text-white transition group-hover:border-transparent group-hover:bg-[var(--accent)] group-hover:text-black">
                    <ArrowUpRight className="h-4 w-4" />
                  </div>
                </div>
                <div className="flex flex-1 flex-col justify-between p-5">
                  <div>
                    <div className="flex items-center gap-2">
                      <Icon className="h-4 w-4 shrink-0" style={{ color: "var(--accent)" }} />
                      <h3 className="font-display text-lg font-extrabold uppercase tracking-tight">
                        {card.en}
                      </h3>
                    </div>
                    {lang === "bilingual" && (
                      <div className="mt-0.5 text-xs font-semibold" style={{ color: "var(--accent)" }}>
                        {card.ta}
                      </div>
                    )}
                    <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                      {card.desc}
                    </p>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>

        {/* Row 3: Quick Strip to Other Photo Services */}
        <Link
          href="/other-services"
          className="studio-card group flex flex-col items-start justify-between gap-4 rounded-2xl p-5 sm:flex-row sm:items-center"
        >
          <div className="flex items-center gap-4">
            <div
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl"
              style={{ backgroundColor: "var(--bg-elevated)", color: "var(--accent)" }}
            >
              <Sparkles className="h-6 w-6" />
            </div>
            <div>
              <div className="font-display text-base font-extrabold uppercase">
                Other Photo Services — Background Change • Size Conversion • ID Card • Custom Editing
              </div>
              <div className="text-xs text-[var(--text-secondary)]">
                Explore upcoming studio tools & quick navigation
              </div>
            </div>
          </div>
          <span className="flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-bold uppercase tracking-wider transition group-hover:border-[var(--accent)]" style={{ borderColor: "var(--border-subtle)" }}>
            Open Hub <ArrowUpRight className="h-4 w-4" />
          </span>
        </Link>
      </section>

      {/* YOUR STUDIO AT A GLANCE — LIVE SQLITE STATISTICS */}
      <section className="space-y-6 border-t pt-8" style={{ borderColor: "var(--border-subtle)" }}>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="text-xs font-bold uppercase tracking-[0.24em]" style={{ color: "var(--accent)" }}>
              LIVE DATABASE METRICS
            </div>
            <h2 className="mt-1 font-display text-3xl font-black uppercase tracking-tight sm:text-4xl">
              YOUR STUDIO AT A GLANCE
            </h2>
          </div>
          <Link
            href="/statistics"
            className="flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-bold uppercase tracking-wider hover:border-[var(--accent)]"
            style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-card)" }}
          >
            <BarChart3 className="h-4 w-4" style={{ color: "var(--accent)" }} />
            Full Reports
          </Link>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {[
            { label: LABELS.todayPhotos.en, ta: LABELS.todayPhotos.ta, val: stats?.today.photos ?? 0, highlight: true },
            { label: LABELS.weekPhotos.en, ta: LABELS.weekPhotos.ta, val: stats?.week.photos ?? 0 },
            { label: LABELS.monthPhotos.en, ta: LABELS.monthPhotos.ta, val: stats?.month.photos ?? 0 },
            { label: LABELS.yearPhotos.en, ta: LABELS.yearPhotos.ta, val: stats?.year.photos ?? 0 },
            { label: LABELS.totalOrders.en, ta: LABELS.totalOrders.ta, val: stats?.business.totalOrders ?? 0 },
            {
              label: LABELS.pendingPayments.en,
              ta: LABELS.pendingPayments.ta,
              val: `₹${Math.round(stats?.business.pendingPayments ?? 0).toLocaleString("en-IN")}`,
            },
          ].map((m) => (
            <div key={m.label} className="studio-card rounded-2xl p-5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                {m.label}
              </div>
              {lang === "bilingual" && (
                <div className="text-[11px] text-[var(--text-secondary)]">{m.ta}</div>
              )}
              <div
                className="mt-3 font-display text-4xl font-black tracking-tight"
                style={{ color: m.highlight ? "var(--accent)" : "var(--text-primary)" }}
              >
                {m.val}
              </div>
            </div>
          ))}
        </div>

        {/* Minimal 14-Day Activity Chart */}
        <div className="studio-card rounded-2xl p-6">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <div className="font-display text-base font-bold uppercase">
                14-Day Studio Photo Activity
              </div>
              <div className="text-xs text-[var(--text-secondary)]">
                Counts only successfully processed & saved jobs
              </div>
            </div>
            <div className="text-xs font-bold" style={{ color: "var(--accent)" }}>
              {stats?.business.totalCustomers ?? 0} Registered Customers
            </div>
          </div>

          <div className="grid h-40 grid-cols-14 items-end gap-2 pt-4">
            {(stats?.dailySeries || []).map((d) => {
              const pct = d.photos > 0 ? Math.max(12, Math.round((d.photos / maxDaily) * 100)) : 4;
              return (
                <div key={d.date} className="group flex h-full flex-col items-center justify-end gap-1.5">
                  <span className="text-[10px] font-bold opacity-0 transition group-hover:opacity-100">
                    {d.photos}
                  </span>
                  <div
                    className="w-full rounded-t-md transition-all duration-300"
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
      </section>
    </div>
  );
}
