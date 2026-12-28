"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Download, Eye, History, Search, Trash2, X } from "lucide-react";
import { BeforeAfterCompare } from "@/components/BeforeAfterCompare";
import { ConfirmDeleteDialog } from "@/components/ConfirmDeleteDialog";

interface HistoryJob {
  id: string;
  customerName: string | null;
  customerPhone: string | null;
  serviceType: string;
  status: string;
  originalFilename: string;
  processedFilename: string | null;
  widthCm: number;
  heightCm: number;
  dpi: number;
  pixelWidth: number;
  pixelHeight: number;
  outputFormat: string;
  copies: number;
  paperSize: string | null;
  createdAt: string;
  originalUrl: string | null;
  processedUrl: string | null;
  secondaryUrl: string | null;
  previewUrl: string | null;
}

export default function PhotoHistoryPage() {
  const [jobs, setJobs] = useState<HistoryJob[]>([]);
  const [q, setQ] = useState("");
  const [serviceType, setServiceType] = useState("ALL");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const [inspectJob, setInspectJob] = useState<HistoryJob | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<HistoryJob | null>(null);
  const [deleteFilesToo, setDeleteFilesToo] = useState(true);
  const [deleting, setDeleting] = useState(false);

  const loadHistory = useCallback(async () => {
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (serviceType !== "ALL") params.set("serviceType", serviceType);
    if (from) params.set("from", from);
    if (to) params.set("to", to);

    const res = await fetch(`/api/history?${params.toString()}`, { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      setJobs(d.jobs || []);
    }
  }, [q, serviceType, from, to]);

  useEffect(() => {
    const t = setTimeout(() => void loadHistory(), 150);
    return () => clearTimeout(t);
  }, [loadHistory]);

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await fetch(`/api/history/${deleteTarget.id}?deleteFiles=${deleteFilesToo}`, {
        method: "DELETE",
      });
      setDeleteTarget(null);
      await loadHistory();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <div className="text-xs font-bold uppercase tracking-[0.2em]" style={{ color: "var(--accent)" }}>
          PRIVATE ARCHIVE & DOWNLOADS
        </div>
        <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
          Photo Processing History
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          All customer photos are stored privately on disk — re-download processed images or permanently delete old customer files
        </p>
      </div>

      {/* Filters */}
      <div className="studio-card flex flex-wrap items-center gap-3 rounded-2xl p-4 text-xs">
        <div className="flex min-w-[220px] flex-1 items-center gap-2 rounded-xl border px-3 py-2" style={{ borderColor: "var(--border-subtle)" }}>
          <Search className="h-4 w-4 text-[var(--text-secondary)]" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search filename, customer name or mobile..."
            className="w-full bg-transparent outline-none"
          />
        </div>
        <select
          value={serviceType}
          onChange={(e) => setServiceType(e.target.value)}
          className="rounded-xl border px-3 py-2.5"
          style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
        >
          <option value="ALL">All Services</option>
          <option value="PASSPORT_ORIGINAL">Passport (Original BG)</option>
          <option value="PASSPORT_WHITE">Passport (White BG)</option>
          <option value="MULTIPLE_SHEET">Multiple Print Sheet</option>
          <option value="PHOTO_CLEANUP">Photo Cleanup</option>
        </select>
        <input
          type="date"
          value={from}
          onChange={(e) => setFrom(e.target.value)}
          className="rounded-xl border bg-transparent px-2.5 py-2"
          style={{ borderColor: "var(--border-subtle)" }}
        />
        <input
          type="date"
          value={to}
          onChange={(e) => setTo(e.target.value)}
          className="rounded-xl border bg-transparent px-2.5 py-2"
          style={{ borderColor: "var(--border-subtle)" }}
        />
      </div>

      {jobs.length === 0 ? (
        <div className="studio-card flex flex-col items-center justify-center rounded-2xl p-12 text-center text-sm text-[var(--text-secondary)]">
          <History className="mb-3 h-10 w-10 opacity-40" />
          No photo jobs match your filters yet.
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {jobs.map((j) => (
            <div key={j.id} className="studio-card flex flex-col overflow-hidden rounded-2xl">
              <div className="relative h-48 bg-black">
                {(j.previewUrl || j.processedUrl) && (
                  <img
                    src={(j.previewUrl || j.processedUrl) as string}
                    alt={j.originalFilename}
                    className="h-full w-full object-contain"
                  />
                )}
                <span
                  className="absolute left-3 top-3 rounded-lg px-2.5 py-1 text-[10px] font-black uppercase"
                  style={{ backgroundColor: "var(--accent)", color: "var(--accent-ink)" }}
                >
                  {j.serviceType.replace("_", " ")}
                </span>
              </div>

              <div className="flex flex-1 flex-col justify-between p-4 text-xs space-y-3">
                <div>
                  <div className="truncate font-bold">{j.customerName || j.originalFilename}</div>
                  <div className="text-[var(--text-secondary)]">
                    {j.customerPhone || "Walk-in"} • {new Date(j.createdAt).toLocaleString("en-IN")}
                  </div>
                  <div className="mt-1.5 text-[11px] text-[var(--text-secondary)]">
                    {j.pixelWidth}×{j.pixelHeight} px • {j.dpi} DPI • {j.copies} cop{j.copies === 1 ? "y" : "ies"}
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setInspectJob(j)}
                    className="flex h-9 items-center gap-1 rounded-lg border px-2.5 font-semibold hover:border-[var(--accent)]"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    <Eye className="h-3.5 w-3.5" /> View
                  </button>
                  {j.processedUrl && (
                    <a
                      href={`${j.processedUrl}?download=1&name=${j.processedFilename || "photo.jpg"}`}
                      className="btn-accent flex h-9 items-center gap-1 rounded-lg px-3"
                    >
                      <Download className="h-3.5 w-3.5" /> Primary
                    </a>
                  )}
                  {j.secondaryUrl && (
                    <a
                      href={`${j.secondaryUrl}?download=1`}
                      className="flex h-9 items-center gap-1 rounded-lg border px-2.5 font-semibold hover:border-[var(--accent)]"
                      style={{ borderColor: "var(--border-subtle)" }}
                    >
                      <Download className="h-3.5 w-3.5" /> {j.serviceType === "MULTIPLE_SHEET" ? "PDF" : "PNG"}
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setDeleteFilesToo(true);
                      setDeleteTarget(j);
                    }}
                    className="ml-auto flex h-9 items-center justify-center rounded-lg border border-red-500/30 px-2.5 text-red-400 hover:bg-red-500/10"
                    title="Delete job & private files"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Inspect Modal */}
      {inspectJob && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm">
          <div
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border p-6 shadow-2xl space-y-4"
            style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-subtle)" }}
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-xl font-bold">
                  {inspectJob.customerName || inspectJob.originalFilename}
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  {inspectJob.serviceType} • {inspectJob.pixelWidth}×{inspectJob.pixelHeight} px @ {inspectJob.dpi} DPI
                </p>
              </div>
              <button type="button" onClick={() => setInspectJob(null)}>
                <X className="h-5 w-5" />
              </button>
            </div>
            {inspectJob.originalUrl && (inspectJob.previewUrl || inspectJob.processedUrl) && (
              <BeforeAfterCompare
                beforeUrl={inspectJob.originalUrl}
                afterUrl={(inspectJob.previewUrl || inspectJob.processedUrl) as string}
              />
            )}
          </div>
        </div>
      )}

      <ConfirmDeleteDialog
        open={Boolean(deleteTarget)}
        title="Delete Photo Job?"
        description={`Delete record for "${deleteTarget?.originalFilename}"? ${
          deleteFilesToo
            ? "Both original and processed private image files will also be permanently deleted from disk for customer privacy."
            : ""
        }`}
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
}
