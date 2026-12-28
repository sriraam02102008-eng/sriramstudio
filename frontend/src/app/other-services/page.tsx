"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowUpRight, Clock, Sparkles } from "lucide-react";

interface ServiceItem {
  id: string;
  slug: string;
  titleEn: string;
  titleTa: string;
  subtitleEn: string;
  category: string;
  isActive: boolean;
  comingSoon: boolean;
  route: string;
  imagePath: string;
}

function OtherServicesContent() {
  const params = useSearchParams();
  const activeTool = params.get("tool");
  const [services, setServices] = useState<ServiceItem[]>([]);

  useEffect(() => {
    fetch("/api/services")
      .then((r) => (r.ok ? r.json() : { services: [] }))
      .then((d) => setServices(d.services || []))
      .catch(() => {});
  }, []);

  const expansion = services.filter((s) => s.category === "EXPANSION");
  const activeExtras = services.filter((s) => !["CORE"].includes(s.category) && s.category !== "EXPANSION");
  const selected = expansion.find((s) => s.slug === activeTool || s.route.includes(activeTool || "---"));

  return (
    <div className="space-y-8">
      <div>
        <div className="text-xs font-bold uppercase tracking-[0.2em]" style={{ color: "var(--accent)" }}>
          STUDIO EXPANSION & SPECIALIZED SERVICES
        </div>
        <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
          Other Photo Services
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Quick launchpad for ready printing/cleanup modules and upcoming specialty tools
        </p>
      </div>

      {selected && (
        <div className="studio-card rounded-2xl border-2 p-6" style={{ borderColor: "var(--accent)" }}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl" style={{ backgroundColor: "var(--accent)", color: "var(--accent-ink)" }}>
                <Clock className="h-6 w-6" />
              </div>
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: "var(--accent)" }}>
                  COMING SOON MODULE
                </span>
                <h2 className="font-display text-2xl font-bold">
                  {selected.titleEn} ({selected.titleTa})
                </h2>
                <p className="text-sm text-[var(--text-secondary)]">{selected.subtitleEn}</p>
              </div>
            </div>
            <Link href="/passport" className="btn-accent flex h-11 items-center gap-2 rounded-xl px-5 text-xs uppercase">
              Use Passport Studio Now <ArrowUpRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      )}

      <div>
        <h2 className="mb-4 font-display text-xl font-bold uppercase">Ready Photo & Print Tools</h2>
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
          {activeExtras.map((s) => (
            <Link key={s.id} href={s.route} className="studio-card group overflow-hidden rounded-2xl">
              <div className="relative h-44 overflow-hidden">
                <img src={s.imagePath} alt={s.titleEn} className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                <span className="absolute left-3 top-3 rounded-full px-2.5 py-1 text-[10px] font-black uppercase" style={{ backgroundColor: "var(--accent)", color: "var(--accent-ink)" }}>
                  READY
                </span>
              </div>
              <div className="p-4">
                <div className="font-display text-base font-bold">{s.titleEn}</div>
                <div className="text-xs font-medium" style={{ color: "var(--accent)" }}>{s.titleTa}</div>
                <p className="mt-1.5 text-xs text-[var(--text-secondary)]">{s.subtitleEn}</p>
              </div>
            </Link>
          ))}
        </div>
      </div>

      <div>
        <h2 className="mb-4 flex items-center gap-2 font-display text-xl font-bold uppercase">
          <Sparkles className="h-5 w-5" style={{ color: "var(--accent)" }} />
          Upcoming Expansion Modules
        </h2>
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
          {expansion.map((s) => (
            <Link key={s.id} href={s.route} className="studio-card group overflow-hidden rounded-2xl">
              <div className="relative h-44 overflow-hidden">
                <img src={s.imagePath} alt={s.titleEn} className="h-full w-full object-cover opacity-80 transition duration-500 group-hover:scale-105" />
                <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-transparent" />
                <span className="absolute left-3 top-3 rounded-full border border-white/25 bg-black/75 px-2.5 py-1 text-[10px] font-bold uppercase text-amber-300">
                  Coming Soon
                </span>
              </div>
              <div className="p-4">
                <div className="font-display text-base font-bold">{s.titleEn}</div>
                <div className="text-xs font-medium" style={{ color: "var(--accent)" }}>{s.titleTa}</div>
                <p className="mt-1.5 text-xs text-[var(--text-secondary)]">{s.subtitleEn}</p>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function OtherServicesPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-[var(--text-secondary)]">Loading Services...</div>}>
      <OtherServicesContent />
    </Suspense>
  );
}
