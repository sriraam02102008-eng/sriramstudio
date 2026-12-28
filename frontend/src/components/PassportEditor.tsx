"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Crop,
  Download,
  Grid2x2,
  Loader2,
  Redo2,
  RefreshCw,
  ShieldCheck,
  Sliders,
  Sparkles,
  Undo2,
  Upload,
} from "lucide-react";
import { BeforeAfterCompare } from "@/components/BeforeAfterCompare";
import { useStudio } from "@/components/StudioContext";
import { WebcamCaptureModal } from "@/components/WebcamCaptureModal";
import { prepareUploadForRuntime } from "@/lib/cloud-image";
import { LABELS } from "@/lib/i18n";

interface PassportEditorProps {
  mode: "original" | "white";
}

interface EditorSnapshot {
  manualRotationDeg: number;
  brightness: number;
  contrast: number;
  sharpness: number;
  autoAlign: boolean;
  bgColor: string;
  useManualCrop: boolean;
  cropBox: { x: number; y: number; w: number; h: number };
}

interface ProcessResult {
  jobId: string;
  mode: string;
  faceDetected: boolean;
  faceCount: number;
  tiltDegrees: number;
  alignmentApplied: boolean;
  retakeRecommended: boolean;
  warningMessage?: string | null;
  widthCm: number;
  heightCm: number;
  dpi: number;
  pixelWidth: number;
  pixelHeight: number;
  cropBoxNorm: { x: number; y: number; w: number; h: number };
  segmentationEngine: string;
  originalUrl: string;
  previewUrl: string;
  jpegUrl: string;
  pngUrl: string;
  fullResUrl: string;
  previewDataUrl?: string;
  jpegDataUrl?: string;
  pngDataUrl?: string;
  fullResDataUrl?: string;
}

export function PassportEditor({ mode }: PassportEditorProps) {
  const { settings, lang } = useStudio();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);

  const [widthCm, setWidthCm] = useState(settings.defaultWidthCm || 3.05);
  const [heightCm, setHeightCm] = useState(settings.defaultHeightCm || 4.05);
  const [dpi, setDpi] = useState(settings.defaultDpi || 200);
  const [quality, setQuality] = useState(settings.imageQuality || 95);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");

  const [params, setParams] = useState<EditorSnapshot>({
    manualRotationDeg: 0,
    brightness: 0,
    contrast: 0,
    sharpness: 0.25,
    autoAlign: true,
    bgColor: mode === "white" ? "#FFFFFF" : "ORIGINAL",
    useManualCrop: false,
    cropBox: { x: 0.2, y: 0.08, w: 0.6, h: 0.8 },
  });

  const [undoStack, setUndoStack] = useState<EditorSnapshot[]>([]);
  const [redoStack, setRedoStack] = useState<EditorSnapshot[]>([]);

  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ProcessResult | null>(null);

  useEffect(() => {
    setWidthCm(settings.defaultWidthCm || 3.05);
    setHeightCm(settings.defaultHeightCm || 4.05);
    setDpi(settings.defaultDpi || 200);
    setQuality(settings.imageQuality || 95);
  }, [settings.defaultWidthCm, settings.defaultHeightCm, settings.defaultDpi, settings.imageQuality]);

  const updateParams = (patch: Partial<EditorSnapshot>) => {
    setUndoStack((prev) => [...prev.slice(-19), params]);
    setRedoStack([]);
    setParams((prev) => ({ ...prev, ...patch }));
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((r) => [...r, params]);
    setParams(prev);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((u) => [...u, params]);
    setParams(next);
  };

  const onFileChosen = useCallback((file: File | null) => {
    if (!file) return;
    const ext = file.name.split(".").pop()?.toLowerCase() || "";
    if (!["jpg", "jpeg", "png", "webp"].includes(ext)) {
      setError("Unsupported file type. Please choose JPG, JPEG, PNG, or WEBP.");
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      setError("Image is larger than 25 MB. Please select a smaller photo.");
      return;
    }
    setError(null);
    setSelectedFile(file);
    setLocalPreviewUrl(URL.createObjectURL(file));
    setResult(null);
  }, []);

  const runProcess = async (isReprocess = false) => {
    if (!selectedFile && !(isReprocess && result?.jobId)) {
      setError("Please upload or capture a customer photo first.");
      return;
    }
    setProcessing(true);
    setError(null);
    try {
      const fd = new FormData();
      if (isReprocess && result?.jobId && !selectedFile) {
        fd.append("reprocessJobId", result.jobId);
      } else if (selectedFile) {
        const uploadFile = await prepareUploadForRuntime(selectedFile);
        fd.append("file", uploadFile);
        if (isReprocess && result?.jobId) {
          fd.append("reprocessJobId", result.jobId);
        }
      }
      fd.append("mode", mode);
      fd.append("widthCm", String(widthCm));
      fd.append("heightCm", String(heightCm));
      fd.append("dpi", String(dpi));
      fd.append("bgColor", mode === "white" ? params.bgColor || "#FFFFFF" : "#FFFFFF");
      fd.append("autoAlign", String(params.autoAlign));
      fd.append("manualRotationDeg", String(params.manualRotationDeg));
      if (params.useManualCrop) {
        fd.append("manualCropJson", JSON.stringify(params.cropBox));
      }
      fd.append("brightness", String(params.brightness));
      fd.append("contrast", String(params.contrast));
      fd.append("sharpness", String(params.sharpness));
      fd.append("quality", String(quality));
      if (customerName.trim()) fd.append("customerName", customerName.trim());
      if (customerPhone.trim()) fd.append("customerPhone", customerPhone.trim());

      const res = await fetch("/api/passport/process", {
        method: "POST",
        body: fd,
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Photo processing failed.");
      }
      const typed = json as ProcessResult;
      setResult(typed);
      if (typed.fullResDataUrl && typeof window !== "undefined") {
        try {
          sessionStorage.setItem(
            `sriraam_job_${typed.jobId}`,
            typed.fullResDataUrl
          );
        } catch {}
      }
      if (!params.useManualCrop && typed.cropBoxNorm) {
        setParams((prev) => ({ ...prev, cropBox: typed.cropBoxNorm }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to process passport photo.");
    } finally {
      setProcessing(false);
    }
  };

  const title = mode === "white" ? LABELS.whiteBg : LABELS.passport;
  const expectedPxW = Math.round((widthCm / 2.54) * dpi);
  const expectedPxH = Math.round((heightCm / 2.54) * dpi);

  return (
    <div className="space-y-6">
      {/* Header + Face Identity Lock Banner */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="text-xs font-bold uppercase tracking-[0.2em]" style={{ color: "var(--accent)" }}>
            {mode === "white" ? "SERVICE 02 • PURE WHITE (#FFFFFF)" : "SERVICE 01 • ORIGINAL BACKGROUND"}
          </div>
          <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
            {title.en}
            {lang === "bilingual" && (
              <span className="ml-3 text-xl font-semibold text-[var(--text-secondary)]">
                ({title.ta})
              </span>
            )}
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Exact print output: <strong className="text-[var(--text-primary)]">{widthCm} × {heightCm} cm</strong> at{" "}
            <strong className="text-[var(--text-primary)]">{dpi} DPI</strong> ({expectedPxW} × {expectedPxH} px)
          </p>
        </div>

        <div
          className="flex items-center gap-3 rounded-2xl border px-4 py-3 text-xs"
          style={{
            backgroundColor: "var(--bg-card)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <ShieldCheck className="h-6 w-6 shrink-0" style={{ color: "var(--accent)" }} />
          <div>
            <div className="font-bold uppercase tracking-wider">Face Identity Lock Active</div>
            <div className="text-[var(--text-secondary)]">
              Real face features, eyes, nose, lips & skin tone 100% preserved — zero beauty filters
            </div>
          </div>
        </div>
      </div>

      {/* Main Split Workspace: Left Upload & Controls | Right Preview & Downloads */}
      <div className="grid gap-6 xl:grid-cols-12">
        {/* LEFT PANEL */}
        <div className="space-y-5 xl:col-span-5">
          {/* Upload + Camera Card */}
          <div className="studio-card rounded-2xl p-5">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                1. Photo Input
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={undoStack.length === 0}
                  className="flex h-9 items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold disabled:opacity-40"
                  style={{ borderColor: "var(--border-subtle)" }}
                  title="Undo adjustment"
                >
                  <Undo2 className="h-3.5 w-3.5" /> Undo
                </button>
                <button
                  type="button"
                  onClick={handleRedo}
                  disabled={redoStack.length === 0}
                  className="flex h-9 items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold disabled:opacity-40"
                  style={{ borderColor: "var(--border-subtle)" }}
                  title="Redo adjustment"
                >
                  <Redo2 className="h-3.5 w-3.5" /> Redo
                </button>
              </div>
            </div>

            {/* Big Touchscreen Action Buttons */}
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex min-h-[64px] flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed p-3 text-center transition hover:border-[var(--accent)]"
                style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-secondary)" }}
              >
                <Upload className="h-6 w-6" style={{ color: "var(--accent)" }} />
                <span className="text-xs font-bold">{LABELS.uploadPhoto.en}</span>
                {lang === "bilingual" && (
                  <span className="text-[10px] text-[var(--text-secondary)]">{LABELS.uploadPhoto.ta}</span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setCameraOpen(true)}
                className="flex min-h-[64px] flex-col items-center justify-center gap-1.5 rounded-2xl border p-3 text-center transition hover:border-[var(--accent)]"
                style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-secondary)" }}
              >
                <Camera className="h-6 w-6" style={{ color: "var(--accent)" }} />
                <span className="text-xs font-bold">{LABELS.takeCamera.en}</span>
                {lang === "bilingual" && (
                  <span className="text-[10px] text-[var(--text-secondary)]">{LABELS.takeCamera.ta}</span>
                )}
              </button>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
              className="hidden"
              onChange={(e) => onFileChosen(e.target.files?.[0] || null)}
            />

            {/* Uploaded Original Preview + Manual Crop Guide */}
            {localPreviewUrl && (
              <div className="mt-4 space-y-3">
                <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-xl border bg-black" style={{ borderColor: "var(--border-subtle)" }}>
                  <img
                    src={localPreviewUrl}
                    alt="Uploaded customer photo"
                    className="max-h-full max-w-full object-contain"
                  />
                  {params.useManualCrop && (
                    <div
                      className="pointer-events-none absolute border-2 shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]"
                      style={{
                        borderColor: "var(--accent)",
                        left: `${params.cropBox.x * 100}%`,
                        top: `${params.cropBox.y * 100}%`,
                        width: `${params.cropBox.w * 100}%`,
                        height: `${params.cropBox.h * 100}%`,
                      }}
                    />
                  )}
                </div>

                {/* Toggle Manual Crop Box */}
                <div className="flex items-center justify-between rounded-xl border px-3 py-2.5 text-xs" style={{ borderColor: "var(--border-subtle)" }}>
                  <div className="flex items-center gap-2 font-semibold">
                    <Crop className="h-4 w-4" style={{ color: "var(--accent)" }} />
                    Manual Crop Adjustment
                  </div>
                  <input
                    type="checkbox"
                    checked={params.useManualCrop}
                    onChange={(e) => updateParams({ useManualCrop: e.target.checked })}
                    className="h-4 w-4 accent-[var(--accent)]"
                  />
                </div>

                {params.useManualCrop && (
                  <div className="grid grid-cols-2 gap-3 rounded-xl border p-3 text-xs" style={{ borderColor: "var(--border-subtle)" }}>
                    <label className="space-y-1">
                      <span>Horizontal ({Math.round(params.cropBox.x * 100)}%)</span>
                      <input
                        type="range"
                        min={0}
                        max={70}
                        value={Math.round(params.cropBox.x * 100)}
                        onChange={(e) =>
                          updateParams({
                            cropBox: { ...params.cropBox, x: Number(e.target.value) / 100 },
                          })
                        }
                        className="w-full"
                      />
                    </label>
                    <label className="space-y-1">
                      <span>Vertical ({Math.round(params.cropBox.y * 100)}%)</span>
                      <input
                        type="range"
                        min={0}
                        max={65}
                        value={Math.round(params.cropBox.y * 100)}
                        onChange={(e) =>
                          updateParams({
                            cropBox: { ...params.cropBox, y: Number(e.target.value) / 100 },
                          })
                        }
                        className="w-full"
                      />
                    </label>
                    <label className="col-span-2 space-y-1">
                      <span>Crop Size ({Math.round(params.cropBox.w * 100)}%)</span>
                      <input
                        type="range"
                        min={20}
                        max={95}
                        value={Math.round(params.cropBox.w * 100)}
                        onChange={(e) => {
                          const wVal = Number(e.target.value) / 100;
                          const hVal = Math.min(0.95, wVal * (heightCm / widthCm));
                          updateParams({
                            cropBox: { ...params.cropBox, w: wVal, h: hVal },
                          });
                        }}
                        className="w-full"
                      />
                    </label>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Lighting, Alignment & Customer Tagging */}
          <div className="studio-card rounded-2xl p-5 space-y-4">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              <Sliders className="h-4 w-4" style={{ color: "var(--accent)" }} />
              2. Lighting, Alignment & Print Spec
            </div>

            <div className="space-y-3 text-xs">
              <label className="flex items-center justify-between">
                <span className="font-semibold">Auto Head Straighten (Conservative ±10°)</span>
                <input
                  type="checkbox"
                  checked={params.autoAlign}
                  onChange={(e) => updateParams({ autoAlign: e.target.checked })}
                  className="h-4 w-4 accent-[var(--accent)]"
                />
              </label>

              <div>
                <div className="mb-1 flex justify-between">
                  <span>Manual Rotation</span>
                  <span className="font-bold">{params.manualRotationDeg.toFixed(1)}°</span>
                </div>
                <input
                  type="range"
                  min={-15}
                  max={15}
                  step={0.5}
                  value={params.manualRotationDeg}
                  onChange={(e) => updateParams({ manualRotationDeg: Number(e.target.value) })}
                  className="w-full"
                />
              </div>

              <div>
                <div className="mb-1 flex justify-between">
                  <span>Brightness</span>
                  <span className="font-bold">{params.brightness > 0 ? `+${params.brightness}` : params.brightness}</span>
                </div>
                <input
                  type="range"
                  min={-40}
                  max={40}
                  step={2}
                  value={params.brightness}
                  onChange={(e) => updateParams({ brightness: Number(e.target.value) })}
                  className="w-full"
                />
              </div>

              <div>
                <div className="mb-1 flex justify-between">
                  <span>Contrast</span>
                  <span className="font-bold">{params.contrast > 0 ? `+${params.contrast}` : params.contrast}</span>
                </div>
                <input
                  type="range"
                  min={-40}
                  max={40}
                  step={2}
                  value={params.contrast}
                  onChange={(e) => updateParams({ contrast: Number(e.target.value) })}
                  className="w-full"
                />
              </div>

              {mode === "white" && (
                <div className="flex items-center justify-between pt-1">
                  <span>Background Color</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={params.bgColor.startsWith("#") ? params.bgColor : "#FFFFFF"}
                      onChange={(e) => updateParams({ bgColor: e.target.value })}
                      className="h-8 w-10 cursor-pointer rounded border bg-transparent"
                    />
                    <button
                      type="button"
                      onClick={() => updateParams({ bgColor: "#FFFFFF" })}
                      className="rounded-lg border px-2.5 py-1 text-[11px] font-bold"
                      style={{ borderColor: "var(--border-subtle)" }}
                    >
                      Pure #FFFFFF
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-3 gap-2 pt-2">
                <label className="space-y-1">
                  <span className="text-[11px] text-[var(--text-secondary)]">Width (cm)</span>
                  <input
                    type="number"
                    step="0.05"
                    value={widthCm}
                    onChange={(e) => setWidthCm(Number(e.target.value) || 3.05)}
                    className="w-full rounded-xl border bg-transparent px-2.5 py-2 text-xs font-semibold"
                    style={{ borderColor: "var(--border-subtle)" }}
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-[var(--text-secondary)]">Height (cm)</span>
                  <input
                    type="number"
                    step="0.05"
                    value={heightCm}
                    onChange={(e) => setHeightCm(Number(e.target.value) || 4.05)}
                    className="w-full rounded-xl border bg-transparent px-2.5 py-2 text-xs font-semibold"
                    style={{ borderColor: "var(--border-subtle)" }}
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-[var(--text-secondary)]">DPI</span>
                  <input
                    type="number"
                    step="10"
                    value={dpi}
                    onChange={(e) => setDpi(Number(e.target.value) || 200)}
                    className="w-full rounded-xl border bg-transparent px-2.5 py-2 text-xs font-semibold"
                    style={{ borderColor: "var(--border-subtle)" }}
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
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
                  placeholder="Mobile Number (Optional)"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  className="rounded-xl border bg-transparent px-3 py-2.5 text-xs"
                  style={{ borderColor: "var(--border-subtle)" }}
                />
              </div>
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300">
                <AlertTriangle className="h-4 w-4 shrink-0 text-red-400" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex flex-wrap gap-3 pt-1">
              <button
                type="button"
                disabled={processing || !selectedFile}
                onClick={() => void runProcess(false)}
                className="btn-accent flex min-h-[54px] flex-1 items-center justify-center gap-2 rounded-2xl px-6 text-sm uppercase tracking-wider"
              >
                {processing ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" />
                    Processing AI...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-5 w-5" />
                    {LABELS.processPhoto.en}
                  </>
                )}
              </button>

              {result && (
                <button
                  type="button"
                  disabled={processing}
                  onClick={() => void runProcess(true)}
                  className="flex min-h-[54px] items-center justify-center gap-2 rounded-2xl border px-4 text-xs font-bold hover:border-[var(--accent)] disabled:opacity-50"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <RefreshCw className="h-4 w-4" />
                  {LABELS.reprocess.en}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* RIGHT PANEL: Output Preview, Comparison & Downloads */}
        <div className="space-y-5 xl:col-span-7">
          <div className="studio-card rounded-2xl p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                3. Processed Passport Preview & Before / After
              </span>
              {result && (
                <span className="flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Saved & Recorded ({result.pixelWidth}×{result.pixelHeight} px • {result.dpi} DPI)
                </span>
              )}
            </div>

            {processing && (
              <div className="flex min-h-[380px] flex-col items-center justify-center gap-3 rounded-2xl border border-dashed" style={{ borderColor: "var(--border-subtle)" }}>
                <Loader2 className="h-10 w-10 animate-spin" style={{ color: "var(--accent)" }} />
                <div className="text-sm font-bold">
                  Running Face Landmarks, Background Cleanup & 200 DPI Export...
                </div>
                <p className="text-xs text-[var(--text-secondary)]">
                  Face Identity Lock enabled — keeping real skin texture & features unchanged
                </p>
              </div>
            )}

            {!processing && !result && (
              <div className="flex min-h-[380px] flex-col items-center justify-center gap-3 rounded-2xl border border-dashed p-8 text-center" style={{ borderColor: "var(--border-subtle)" }}>
                <Camera className="h-12 w-12 text-[var(--text-secondary)] opacity-60" />
                <div className="font-display text-lg font-bold">Ready for Passport Processing</div>
                <p className="max-w-md text-xs leading-relaxed text-[var(--text-secondary)]">
                  Upload a customer camera photo or capture via webcam on the left, then click{" "}
                  <strong>PROCESS PHOTO</strong>. The AI will align the face safely, remove shadows
                  {mode === "white" ? ", replace background with pure #FFFFFF," : ","} and output exact{" "}
                  {widthCm} × {heightCm} cm at {dpi} DPI.
                </p>
              </div>
            )}

            {!processing && result && (
              <div className="space-y-4">
                {result.warningMessage && (
                  <div
                    className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-xs ${
                      result.retakeRecommended
                        ? "border-amber-500/50 bg-amber-500/15 text-amber-200"
                        : "border-blue-500/40 bg-blue-500/10 text-blue-200"
                    }`}
                  >
                    <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
                    <div>
                      <div className="font-bold">
                        {result.retakeRecommended ? "Retake or Manual Adjustment Advised" : "AI Framing Notice"}
                      </div>
                      <p className="mt-0.5">{result.warningMessage}</p>
                    </div>
                  </div>
                )}

                <BeforeAfterCompare
                  beforeUrl={localPreviewUrl || result.originalUrl}
                  afterUrl={result.previewDataUrl || result.previewUrl}
                  beforeLabel="Original Camera Photo"
                  afterLabel={mode === "white" ? "White BG Passport" : "Processed Passport"}
                />

                {/* Technical Audit Chips */}
                <div className="grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-4">
                  <div className="rounded-xl border p-2.5" style={{ borderColor: "var(--border-subtle)" }}>
                    <div className="text-[10px] uppercase text-[var(--text-secondary)]">Face Lock</div>
                    <div className="mt-0.5 font-bold">
                      {result.faceDetected ? `Detected (${result.faceCount})` : "Manual Framing"}
                    </div>
                  </div>
                  <div className="rounded-xl border p-2.5" style={{ borderColor: "var(--border-subtle)" }}>
                    <div className="text-[10px] uppercase text-[var(--text-secondary)]">Head Tilt</div>
                    <div className="mt-0.5 font-bold">
                      {result.tiltDegrees.toFixed(1)}° {result.alignmentApplied ? "(Aligned)" : ""}
                    </div>
                  </div>
                  <div className="rounded-xl border p-2.5" style={{ borderColor: "var(--border-subtle)" }}>
                    <div className="text-[10px] uppercase text-[var(--text-secondary)]">Print Size</div>
                    <div className="mt-0.5 font-bold">
                      {result.widthCm} × {result.heightCm} cm
                    </div>
                  </div>
                  <div className="rounded-xl border p-2.5" style={{ borderColor: "var(--border-subtle)" }}>
                    <div className="text-[10px] uppercase text-[var(--text-secondary)]">Pixels & DPI</div>
                    <div className="mt-0.5 font-bold">
                      {result.pixelWidth}×{result.pixelHeight} @ {result.dpi}
                    </div>
                  </div>
                </div>

                {/* Download & Multiple Sheet Actions */}
                <div className="grid gap-2.5 pt-2 sm:grid-cols-2 lg:grid-cols-4">
                  <a
                    href={result.jpegDataUrl || `${result.jpegUrl}?download=1&name=passport-${result.jobId}.jpg`}
                    download={`passport-${result.jobId}.jpg`}
                    className="btn-accent flex min-h-[48px] items-center justify-center gap-2 rounded-xl px-4 text-xs"
                  >
                    <Download className="h-4 w-4" />
                    {LABELS.downloadJpeg.en}
                  </a>
                  <a
                    href={result.pngDataUrl || `${result.pngUrl}?download=1&name=passport-${result.jobId}.png`}
                    download={`passport-${result.jobId}.png`}
                    className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl border px-4 text-xs font-bold hover:border-[var(--accent)]"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    <Download className="h-4 w-4" />
                    {LABELS.downloadPng.en}
                  </a>
                  <a
                    href={result.fullResDataUrl || `${result.fullResUrl}?download=1&name=passport-full-${result.jobId}.png`}
                    download={`passport-full-${result.jobId}.png`}
                    className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl border px-4 text-xs font-bold hover:border-[var(--accent)]"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    <Download className="h-4 w-4" />
                    {LABELS.downloadFull.en}
                  </a>
                  <Link
                    href={`/multiple-prints?jobId=${encodeURIComponent(result.jobId)}`}
                    className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl border px-4 text-xs font-bold hover:border-[var(--accent)]"
                    style={{
                      backgroundColor: "var(--bg-elevated)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <Grid2x2 className="h-4 w-4" style={{ color: "var(--accent)" }} />
                    4 / 8 / 16 Sheet
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <WebcamCaptureModal
        open={cameraOpen}
        onCapture={(file) => onFileChosen(file)}
        onClose={() => setCameraOpen(false)}
      />
    </div>
  );
}
