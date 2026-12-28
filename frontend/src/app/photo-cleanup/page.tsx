"use client";

import React, { useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Eraser,
  Loader2,
  Redo2,
  RefreshCw,
  ShieldCheck,
  Undo2,
  Upload,
} from "lucide-react";
import { BeforeAfterCompare } from "@/components/BeforeAfterCompare";
import { prepareUploadForRuntime } from "@/lib/cloud-image";

interface CleanupParams {
  scratchRemoval: number;
  denoiseStrength: number;
  colorCorrection: number;
  deblurStrength: number;
  brightness: number;
  contrast: number;
}

interface CleanupResult {
  jobId: string;
  width: number;
  height: number;
  operationsApplied: string[];
  originalUrl: string;
  jpegUrl: string;
  pngUrl: string;
  jpegDataUrl?: string;
  pngDataUrl?: string;
}

export default function PhotoCleanupPage() {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");

  const [params, setParams] = useState<CleanupParams>({
    scratchRemoval: 0.65,
    denoiseStrength: 0.45,
    colorCorrection: 0.6,
    deblurStrength: 0.5,
    brightness: 0,
    contrast: 0,
  });
  const [undoStack, setUndoStack] = useState<CleanupParams[]>([]);
  const [redoStack, setRedoStack] = useState<CleanupParams[]>([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CleanupResult | null>(null);

  const patchParams = (patch: Partial<CleanupParams>) => {
    setUndoStack((u) => [...u.slice(-19), params]);
    setRedoStack([]);
    setParams((p) => ({ ...p, ...patch }));
  };

  const runCleanup = async (isReprocess = false) => {
    if (!file && !(isReprocess && result?.jobId)) {
      setError("Please upload an old or damaged photograph first.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const fd = new FormData();
      if (isReprocess && result?.jobId && !file) {
        fd.append("reprocessJobId", result.jobId);
      } else if (file) {
        const uploadFile = await prepareUploadForRuntime(file);
        fd.append("file", uploadFile);
        if (isReprocess && result?.jobId) {
          fd.append("reprocessJobId", result.jobId);
        }
      }
      fd.append("scratchRemoval", String(params.scratchRemoval));
      fd.append("denoiseStrength", String(params.denoiseStrength));
      fd.append("colorCorrection", String(params.colorCorrection));
      fd.append("deblurStrength", String(params.deblurStrength));
      fd.append("brightness", String(params.brightness));
      fd.append("contrast", String(params.contrast));
      if (customerName.trim()) fd.append("customerName", customerName.trim());
      if (customerPhone.trim()) fd.append("customerPhone", customerPhone.trim());

      const res = await fetch("/api/cleanup/process", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Cleanup processing failed.");
      setResult(json as CleanupResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Cleanup processing failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="text-xs font-bold uppercase tracking-[0.2em]" style={{ color: "var(--accent)" }}>
            OLD PHOTO RESTORATION & ENHANCEMENT
          </div>
          <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
            Photo Cleanup & Restoration
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Blur reduction, faded color correction, noise cleanup, dust & scratch repair
          </p>
        </div>
        <div className="flex items-center gap-2.5 rounded-2xl border px-4 py-3 text-xs" style={{ backgroundColor: "var(--bg-card)", borderColor: "var(--border-subtle)" }}>
          <ShieldCheck className="h-5 w-5" style={{ color: "var(--accent)" }} />
          <span>Original photograph is safely preserved separately and never overwritten</span>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-12">
        {/* Controls */}
        <div className="space-y-5 xl:col-span-5">
          <div className="studio-card rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                1. Upload Old Photograph
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={undoStack.length === 0}
                  onClick={() => {
                    const prev = undoStack[undoStack.length - 1];
                    setUndoStack((u) => u.slice(0, -1));
                    setRedoStack((r) => [...r, params]);
                    setParams(prev);
                  }}
                  className="flex h-8 items-center gap-1 rounded-lg border px-2 text-xs disabled:opacity-40"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <Undo2 className="h-3.5 w-3.5" /> Undo
                </button>
                <button
                  type="button"
                  disabled={redoStack.length === 0}
                  onClick={() => {
                    const next = redoStack[redoStack.length - 1];
                    setRedoStack((r) => r.slice(0, -1));
                    setUndoStack((u) => [...u, params]);
                    setParams(next);
                  }}
                  className="flex h-8 items-center gap-1 rounded-lg border px-2 text-xs disabled:opacity-40"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <Redo2 className="h-3.5 w-3.5" /> Redo
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="flex min-h-[72px] w-full flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed p-4 hover:border-[var(--accent)]"
              style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-secondary)" }}
            >
              <Upload className="h-6 w-6" style={{ color: "var(--accent)" }} />
              <span className="text-xs font-bold">
                {file ? file.name : "Click to Upload Old / Scanned Photo (JPG, PNG, WEBP)"}
              </span>
            </button>
            <input
              ref={inputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0] || null;
                if (f) {
                  setFile(f);
                  setPreview(URL.createObjectURL(f));
                  setResult(null);
                  setError(null);
                }
              }}
            />

            {preview && !result && (
              <div className="overflow-hidden rounded-xl border bg-black p-2" style={{ borderColor: "var(--border-subtle)" }}>
                <img src={preview} alt="Old original" className="mx-auto max-h-48 object-contain" />
              </div>
            )}

            <div className="space-y-3 text-xs pt-2">
              {[
                { key: "scratchRemoval" as const, label: "Scratch & Dust Removal", max: 1, step: 0.05 },
                { key: "denoiseStrength" as const, label: "Noise Reduction", max: 1, step: 0.05 },
                { key: "colorCorrection" as const, label: "Color & Fade Restoration", max: 1, step: 0.05 },
                { key: "deblurStrength" as const, label: "Blur Reduction & Sharpness", max: 1, step: 0.05 },
              ].map((s) => (
                <div key={s.key}>
                  <div className="mb-1 flex justify-between">
                    <span className="font-semibold">{s.label}</span>
                    <span className="font-bold">{Math.round(params[s.key] * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={s.max}
                    step={s.step}
                    value={params[s.key]}
                    onChange={(e) => patchParams({ [s.key]: Number(e.target.value) })}
                    className="w-full"
                  />
                </div>
              ))}

              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <div className="mb-1 flex justify-between">
                    <span>Brightness</span>
                    <span>{params.brightness}</span>
                  </div>
                  <input
                    type="range"
                    min={-40}
                    max={40}
                    step={2}
                    value={params.brightness}
                    onChange={(e) => patchParams({ brightness: Number(e.target.value) })}
                    className="w-full"
                  />
                </div>
                <div>
                  <div className="mb-1 flex justify-between">
                    <span>Contrast</span>
                    <span>{params.contrast}</span>
                  </div>
                  <input
                    type="range"
                    min={-40}
                    max={40}
                    step={2}
                    value={params.contrast}
                    onChange={(e) => patchParams({ contrast: Number(e.target.value) })}
                    className="w-full"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-2">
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
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex gap-3">
              <button
                type="button"
                disabled={loading || !file}
                onClick={() => void runCleanup(false)}
                className="btn-accent flex min-h-[54px] flex-1 items-center justify-center gap-2 rounded-2xl px-6 text-sm uppercase tracking-wider"
              >
                {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Eraser className="h-5 w-5" />}
                {loading ? "Restoring..." : "RESTORE & CLEANUP"}
              </button>
              {result && (
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void runCleanup(true)}
                  className="flex min-h-[54px] items-center gap-2 rounded-2xl border px-4 text-xs font-bold hover:border-[var(--accent)]"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <RefreshCw className="h-4 w-4" />
                  Reapply
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Result Preview */}
        <div className="xl:col-span-7">
          <div className="studio-card rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                2. Restored Photo Comparison
              </span>
              {result && (
                <span className="flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Saved Separately ({result.width} × {result.height} px)
                </span>
              )}
            </div>

            {!result ? (
              <div className="flex min-h-[420px] flex-col items-center justify-center gap-3 rounded-2xl border border-dashed p-8 text-center" style={{ borderColor: "var(--border-subtle)" }}>
                <Eraser className="h-12 w-12 text-[var(--text-secondary)] opacity-60" />
                <div className="font-display text-lg font-bold">Ready for Photo Restoration</div>
                <p className="max-w-md text-xs text-[var(--text-secondary)]">
                  Upload a faded, blurry, noisy, or scratched photo to restore color balance, reduce blur, clean dust specks, and compare side-by-side.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <BeforeAfterCompare
                  beforeUrl={preview || result.originalUrl}
                  afterUrl={result.jpegDataUrl || result.jpegUrl}
                  beforeLabel="Original Damaged Photo"
                  afterLabel="Restored Clean Photo"
                />

                <div className="flex flex-wrap gap-2">
                  {result.operationsApplied.map((op) => (
                    <span
                      key={op}
                      className="rounded-lg border px-2.5 py-1 text-[11px] font-semibold uppercase"
                      style={{ borderColor: "var(--border-subtle)" }}
                    >
                      {op.replaceAll("_", " ")}
                    </span>
                  ))}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <a
                    href={result.jpegDataUrl || `${result.jpegUrl}?download=1&name=restored-${result.jobId}.jpg`}
                    download={`restored-${result.jobId}.jpg`}
                    className="btn-accent flex min-h-[50px] items-center justify-center gap-2 rounded-xl px-5 text-xs uppercase tracking-wider"
                  >
                    <Download className="h-4 w-4" />
                    Download High-Quality JPEG
                  </a>
                  <a
                    href={result.pngDataUrl || `${result.pngUrl}?download=1&name=restored-${result.jobId}.png`}
                    download={`restored-${result.jobId}.png`}
                    className="flex min-h-[50px] items-center justify-center gap-2 rounded-xl border px-5 text-xs font-bold uppercase tracking-wider hover:border-[var(--accent)]"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    <Download className="h-4 w-4" />
                    Download Lossless PNG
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
