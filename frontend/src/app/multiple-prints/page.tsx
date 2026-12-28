"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileText,
  Grid2x2,
  Image as ImageIcon,
  Loader2,
  Printer,
  Upload,
} from "lucide-react";
import { useStudio } from "@/components/StudioContext";
import { prepareUploadForRuntime } from "@/lib/cloud-image";

interface RecentJob {
  id: string;
  originalFilename: string;
  serviceType: string;
  processedUrl: string | null;
  previewUrl: string | null;
  widthCm: number;
  heightCm: number;
  createdAt: string;
}

interface SheetResult {
  jobId: string;
  paperSize: string;
  orientation: string;
  copiesRequested: number;
  copiesPerPage: number;
  pagesCount: number;
  cols: number;
  rows: number;
  sheetDpi: number;
  sheetWidthPx: number;
  sheetHeightPx: number;
  previewUrl: string;
  sheetUrls: string[];
  pdfUrl: string;
  sheetDataUrls?: string[];
  pdfDataUrl?: string;
}

function MultiplePrintsContent() {
  const params = useSearchParams();
  const initialJobId = params.get("jobId") || "";
  const { settings } = useStudio();
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [recentJobs, setRecentJobs] = useState<RecentJob[]>([]);
  const [selectedJobId, setSelectedJobId] = useState(initialJobId);
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [uploadPreview, setUploadPreview] = useState<string | null>(null);

  const [copies, setCopies] = useState<number>(8);
  const [customCopies, setCustomCopies] = useState<string>("12");
  const [useCustom, setUseCustom] = useState(false);
  const [paperSize, setPaperSize] = useState<"4x6" | "A4">(settings.defaultPaperSize || "4x6");
  const [photoWCm, setPhotoWCm] = useState(settings.defaultWidthCm || 3.05);
  const [photoHCm, setPhotoHCm] = useState(settings.defaultHeightCm || 4.05);
  const [spacingMm, setSpacingMm] = useState(3);
  const [cutGuides, setCutGuides] = useState(true);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sheet, setSheet] = useState<SheetResult | null>(null);

  useEffect(() => {
    if (initialJobId && typeof window !== "undefined") {
      try {
        const cached = sessionStorage.getItem(`sriraam_job_${initialJobId}`);
        if (cached && cached.startsWith("data:image/")) {
          fetch(cached)
            .then((r) => r.blob())
            .then((blob) => {
              const f = new File([blob], `passport-${initialJobId}.png`, {
                type: blob.type || "image/png",
              });
              setUploadedFile(f);
              setUploadPreview(cached);
            })
            .catch(() => {});
        }
      } catch {}
    }

    fetch("/api/history?limit=12")
      .then((r) => (r.ok ? r.json() : { jobs: [] }))
      .then((d) => {
        const list = (d.jobs || []).filter(
          (j: RecentJob) =>
            j.serviceType === "PASSPORT_ORIGINAL" || j.serviceType === "PASSPORT_WHITE"
        );
        setRecentJobs(list);
        if (!initialJobId && list.length > 0) {
          setSelectedJobId(list[0].id);
        }
      })
      .catch(() => {});
  }, [initialJobId]);

  const activeCopies = useCustom ? Math.max(1, Math.min(100, Number(customCopies) || 1)) : copies;

  const generateSheet = async () => {
    if (!uploadedFile && !selectedJobId) {
      setError("Please select a recent processed passport photo or upload one.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const fd = new FormData();
      if (uploadedFile) {
        const uploadFile = await prepareUploadForRuntime(uploadedFile);
        fd.append("file", uploadFile);
      } else {
        fd.append("sourceJobId", selectedJobId);
      }
      fd.append("copies", String(activeCopies));
      fd.append("paperSize", paperSize);
      fd.append("photoWCm", String(photoWCm));
      fd.append("photoHCm", String(photoHCm));
      fd.append("spacingMm", String(spacingMm));
      fd.append("cutGuides", String(cutGuides));
      if (customerName.trim()) fd.append("customerName", customerName.trim());
      if (customerPhone.trim()) fd.append("customerPhone", customerPhone.trim());

      const res = await fetch("/api/multiple-prints", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to generate print sheet.");
      setSheet(json as SheetResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate print sheet.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <div className="text-xs font-bold uppercase tracking-[0.2em]" style={{ color: "var(--accent)" }}>
          SERVICE 03 • MULTI-COPY PRINT LAYOUT
        </div>
        <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
          Multiple Passport Photos on One Sheet
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Automatically arranges exact {photoWCm} × {photoHCm} cm photos onto 4 × 6 inch or A4 sheets without distortion
        </p>
      </div>

      <div className="grid gap-6 xl:grid-cols-12">
        {/* Controls */}
        <div className="space-y-5 xl:col-span-5">
          {/* Source Passport Photo Picker */}
          <div className="studio-card rounded-2xl p-5 space-y-4">
            <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              1. Choose Processed Photo or Upload
            </div>

            {recentJobs.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-semibold">Recent Processed Passport Photos</div>
                <div className="grid grid-cols-4 gap-2">
                  {recentJobs.slice(0, 8).map((j) => {
                    const active = !uploadedFile && selectedJobId === j.id;
                    return (
                      <button
                        key={j.id}
                        type="button"
                        onClick={() => {
                          setUploadedFile(null);
                          setUploadPreview(null);
                          setSelectedJobId(j.id);
                        }}
                        className={`overflow-hidden rounded-xl border-2 p-1 transition ${
                          active ? "border-[var(--accent)]" : "border-transparent"
                        }`}
                        style={{ backgroundColor: "var(--bg-secondary)" }}
                      >
                        {j.previewUrl || j.processedUrl ? (
                          <img
                            src={(j.previewUrl || j.processedUrl) as string}
                            alt={j.originalFilename}
                            className="aspect-[3/4] w-full rounded-lg object-cover"
                          />
                        ) : (
                          <div className="aspect-[3/4] w-full bg-neutral-800" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed text-xs font-bold hover:border-[var(--accent)]"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <Upload className="h-4 w-4" style={{ color: "var(--accent)" }} />
              {uploadedFile ? `Uploaded: ${uploadedFile.name}` : "Or Upload Another Passport Photo"}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0] || null;
                if (f) {
                  setUploadedFile(f);
                  setUploadPreview(URL.createObjectURL(f));
                  setSelectedJobId("");
                }
              }}
            />
            {uploadPreview && (
              <div className="flex items-center gap-3 rounded-xl border p-2.5 text-xs" style={{ borderColor: "var(--border-subtle)" }}>
                <img src={uploadPreview} alt="Uploaded" className="h-14 w-11 rounded object-cover" />
                <span className="truncate font-semibold">{uploadedFile?.name}</span>
              </div>
            )}
          </div>

          {/* Copies & Paper Size */}
          <div className="studio-card rounded-2xl p-5 space-y-4">
            <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              2. Copies & Photo Paper Size
            </div>

            <div>
              <div className="mb-2 text-xs font-semibold">Number of Copies</div>
              <div className="grid grid-cols-5 gap-2">
                {[4, 8, 16, 32].map((n) => {
                  const active = !useCustom && copies === n;
                  return (
                    <button
                      key={n}
                      type="button"
                      onClick={() => {
                        setUseCustom(false);
                        setCopies(n);
                      }}
                      className="min-h-[48px] rounded-xl border text-sm font-black transition"
                      style={{
                        backgroundColor: active ? "var(--accent)" : "var(--bg-secondary)",
                        color: active ? "var(--accent-ink)" : "var(--text-primary)",
                        borderColor: active ? "var(--accent)" : "var(--border-subtle)",
                      }}
                    >
                      {n}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setUseCustom(true)}
                  className="min-h-[48px] rounded-xl border text-xs font-bold transition"
                  style={{
                    backgroundColor: useCustom ? "var(--accent)" : "var(--bg-secondary)",
                    color: useCustom ? "var(--accent-ink)" : "var(--text-primary)",
                    borderColor: useCustom ? "var(--accent)" : "var(--border-subtle)",
                  }}
                >
                  Custom
                </button>
              </div>
              {useCustom && (
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={customCopies}
                  onChange={(e) => setCustomCopies(e.target.value)}
                  className="mt-2.5 w-full rounded-xl border bg-transparent px-3 py-2.5 text-sm font-bold"
                  style={{ borderColor: "var(--border-subtle)" }}
                  placeholder="Enter copies (1 - 100)"
                />
              )}
            </div>

            <div>
              <div className="mb-2 text-xs font-semibold">Paper Size</div>
              <div className="grid grid-cols-2 gap-3">
                {[
                  { id: "4x6" as const, title: "4 × 6 Inch", sub: "10.16 × 15.24 cm (Up to 8/sheet)" },
                  { id: "A4" as const, title: "A4 Sheet", sub: "21.0 × 29.7 cm (Up to 36/sheet)" },
                ].map((p) => {
                  const active = paperSize === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setPaperSize(p.id)}
                      className="rounded-2xl border p-3.5 text-left transition"
                      style={{
                        backgroundColor: active ? "color-mix(in srgb, var(--accent) 14%, var(--bg-secondary))" : "var(--bg-secondary)",
                        borderColor: active ? "var(--accent)" : "var(--border-subtle)",
                      }}
                    >
                      <div className="font-display text-sm font-extrabold">{p.title}</div>
                      <div className="mt-0.5 text-[11px] text-[var(--text-secondary)]">{p.sub}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 text-xs">
              <label className="space-y-1">
                <span className="text-[var(--text-secondary)]">Photo W (cm)</span>
                <input
                  type="number"
                  step="0.05"
                  value={photoWCm}
                  onChange={(e) => setPhotoWCm(Number(e.target.value) || 3.05)}
                  className="w-full rounded-xl border bg-transparent px-2.5 py-2 font-semibold"
                  style={{ borderColor: "var(--border-subtle)" }}
                />
              </label>
              <label className="space-y-1">
                <span className="text-[var(--text-secondary)]">Photo H (cm)</span>
                <input
                  type="number"
                  step="0.05"
                  value={photoHCm}
                  onChange={(e) => setPhotoHCm(Number(e.target.value) || 4.05)}
                  className="w-full rounded-xl border bg-transparent px-2.5 py-2 font-semibold"
                  style={{ borderColor: "var(--border-subtle)" }}
                />
              </label>
              <label className="space-y-1">
                <span className="text-[var(--text-secondary)]">Gap (mm)</span>
                <input
                  type="number"
                  min={0}
                  max={15}
                  value={spacingMm}
                  onChange={(e) => setSpacingMm(Number(e.target.value))}
                  className="w-full rounded-xl border bg-transparent px-2.5 py-2 font-semibold"
                  style={{ borderColor: "var(--border-subtle)" }}
                />
              </label>
            </div>

            <label className="flex items-center justify-between text-xs">
              <span className="font-semibold">Include Subtle Scissors Cut Borders</span>
              <input
                type="checkbox"
                checked={cutGuides}
                onChange={(e) => setCutGuides(e.target.checked)}
                className="h-4 w-4 accent-[var(--accent)]"
              />
            </label>

            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                placeholder="Customer Name (Optional)"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="rounded-xl border bg-transparent px-3 py-2.5 text-xs"
                style={{ borderColor: "var(--border-subtle)" }}
              />
              <input
                type="text"
                placeholder="Mobile (Optional)"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                className="rounded-xl border bg-transparent px-3 py-2.5 text-xs"
                style={{ borderColor: "var(--border-subtle)" }}
              />
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="button"
              disabled={loading}
              onClick={() => void generateSheet()}
              className="btn-accent flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl px-6 text-sm uppercase tracking-wider"
            >
              {loading ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  Arranging Sheet...
                </>
              ) : (
                <>
                  <Grid2x2 className="h-5 w-5" />
                  Generate {activeCopies}-Copy {paperSize} Sheet
                </>
              )}
            </button>
          </div>
        </div>

        {/* Sheet Preview & Downloads */}
        <div className="xl:col-span-7">
          <div className="studio-card rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                3. Print Sheet Preview (300 DPI)
              </span>
              {sheet && (
                <span className="flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {sheet.cols}×{sheet.rows} {sheet.orientation} • {sheet.pagesCount} page(s)
                </span>
              )}
            </div>

            {!sheet ? (
              <div className="flex min-h-[420px] flex-col items-center justify-center gap-3 rounded-2xl border border-dashed p-8 text-center" style={{ borderColor: "var(--border-subtle)" }}>
                <Printer className="h-12 w-12 text-[var(--text-secondary)] opacity-60" />
                <div className="font-display text-lg font-bold">Print Sheet Ready</div>
                <p className="max-w-md text-xs text-[var(--text-secondary)]">
                  Select a processed passport photo, pick 4 / 8 / 16 / 32 or custom copies, choose{" "}
                  <strong>4×6</strong> or <strong>A4</strong>, and generate a crisp 300 DPI JPEG & PDF ready to print.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="space-y-4">
                  {(sheet.sheetDataUrls || sheet.sheetUrls).map((url, idx) => (
                    <div key={`${idx}-${url.slice(0, 48)}`} className="overflow-hidden rounded-2xl border bg-neutral-900 p-3" style={{ borderColor: "var(--border-subtle)" }}>
                      {sheet.pagesCount > 1 && (
                        <div className="mb-2 text-xs font-bold text-[var(--text-secondary)]">
                          Page {idx + 1} of {sheet.pagesCount}
                        </div>
                      )}
                      <img
                        src={url}
                        alt={`Print Sheet Page ${idx + 1}`}
                        className="mx-auto max-h-[480px] rounded-lg bg-white object-contain shadow-lg"
                      />
                    </div>
                  ))}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <a
                    href={(sheet.sheetDataUrls && sheet.sheetDataUrls[0]) || `${sheet.sheetUrls[0]}?download=1&name=sheet-${sheet.paperSize}-${sheet.copiesRequested}.jpg`}
                    download={`sheet-${sheet.paperSize}-${sheet.copiesRequested}.jpg`}
                    className="btn-accent flex min-h-[50px] items-center justify-center gap-2 rounded-xl px-5 text-xs uppercase tracking-wider"
                  >
                    <ImageIcon className="h-4 w-4" />
                    Download High-Res JPEG
                  </a>
                  <a
                    href={sheet.pdfDataUrl || `${sheet.pdfUrl}?download=1&name=sheet-${sheet.paperSize}-${sheet.copiesRequested}.pdf`}
                    download={`sheet-${sheet.paperSize}-${sheet.copiesRequested}.pdf`}
                    className="flex min-h-[50px] items-center justify-center gap-2 rounded-xl border px-5 text-xs font-bold uppercase tracking-wider hover:border-[var(--accent)]"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    <FileText className="h-4 w-4" style={{ color: "var(--accent)" }} />
                    Download Print-Ready PDF
                  </a>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function MultiplePrintsPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-[var(--text-secondary)]">Loading Multiple Prints...</div>}>
      <MultiplePrintsContent />
    </Suspense>
  );
}
