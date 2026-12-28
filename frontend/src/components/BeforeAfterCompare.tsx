"use client";

import React, { useState } from "react";
import { Columns2, Maximize2, SlidersHorizontal, X, ZoomIn, ZoomOut } from "lucide-react";

interface BeforeAfterCompareProps {
  beforeUrl: string;
  afterUrl: string;
  beforeLabel?: string;
  afterLabel?: string;
}

export function BeforeAfterCompare({
  beforeUrl,
  afterUrl,
  beforeLabel = "Original",
  afterLabel = "Processed",
}: BeforeAfterCompareProps) {
  const [viewMode, setViewMode] = useState<"slider" | "split">("slider");
  const [splitPct, setSplitPct] = useState(50);
  const [zoom, setZoom] = useState(1);
  const [fullscreen, setFullscreen] = useState(false);

  const renderViewport = (inModal = false) => (
    <div
      className={`relative overflow-hidden rounded-2xl border select-none ${
        inModal ? "h-[72vh] w-full" : "aspect-[3/4] max-h-[460px] w-full"
      }`}
      style={{
        backgroundColor: "#0e0e0e",
        borderColor: "var(--border-subtle)",
      }}
    >
      {viewMode === "split" ? (
        <div className="grid h-full w-full grid-cols-2 gap-1 bg-black p-1">
          <div className="relative flex items-center justify-center overflow-hidden rounded-xl bg-[#111]">
            <img
              src={beforeUrl}
              alt={beforeLabel}
              className="max-h-full max-w-full object-contain transition-transform duration-150"
              style={{ transform: `scale(${zoom})` }}
            />
            <span className="absolute left-3 top-3 rounded-lg bg-black/75 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-white">
              {beforeLabel}
            </span>
          </div>
          <div className="relative flex items-center justify-center overflow-hidden rounded-xl bg-[#111]">
            <img
              src={afterUrl}
              alt={afterLabel}
              className="max-h-full max-w-full object-contain transition-transform duration-150"
              style={{ transform: `scale(${zoom})` }}
            />
            <span
              className="absolute right-3 top-3 rounded-lg px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider"
              style={{ backgroundColor: "var(--accent)", color: "var(--accent-ink)" }}
            >
              {afterLabel}
            </span>
          </div>
        </div>
      ) : (
        <div className="relative flex h-full w-full items-center justify-center overflow-hidden">
          {/* Processed (Base layer) */}
          <img
            src={afterUrl}
            alt={afterLabel}
            className="max-h-full max-w-full object-contain transition-transform duration-150"
            style={{ transform: `scale(${zoom})` }}
          />
          {/* Original (Clipped left side) */}
          <div
            className="absolute inset-0 flex items-center justify-center overflow-hidden"
            style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
          >
            <img
              src={beforeUrl}
              alt={beforeLabel}
              className="max-h-full max-w-full object-contain transition-transform duration-150"
              style={{ transform: `scale(${zoom})` }}
            />
          </div>

          {/* Divider line */}
          <div
            className="pointer-events-none absolute inset-y-0 z-10 w-0.5 shadow-[0_0_12px_rgba(198,255,0,0.8)]"
            style={{ left: `${splitPct}%`, backgroundColor: "var(--accent)" }}
          >
            <div
              className="absolute left-1/2 top-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full text-xs font-black shadow-lg"
              style={{ backgroundColor: "var(--accent)", color: "var(--accent-ink)" }}
            >
              ↔
            </div>
          </div>

          {/* Interactive range input overlay */}
          <input
            type="range"
            min={0}
            max={100}
            value={splitPct}
            onChange={(e) => setSplitPct(Number(e.target.value))}
            aria-label="Before and after comparison slider"
            className="absolute inset-0 z-20 h-full w-full cursor-ew-resize opacity-0"
          />

          <span className="pointer-events-none absolute left-3 top-3 z-10 rounded-lg bg-black/75 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-white">
            {beforeLabel}
          </span>
          <span
            className="pointer-events-none absolute right-3 top-3 z-10 rounded-lg px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider"
            style={{ backgroundColor: "var(--accent)", color: "var(--accent-ink)" }}
          >
            {afterLabel}
          </span>
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setViewMode("slider")}
            className={`flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition ${
              viewMode === "slider" ? "border-[var(--accent)]" : ""
            }`}
            style={{
              backgroundColor: viewMode === "slider" ? "var(--accent)" : "var(--bg-elevated)",
              color: viewMode === "slider" ? "var(--accent-ink)" : "var(--text-primary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Slider
          </button>
          <button
            type="button"
            onClick={() => setViewMode("split")}
            className={`flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition ${
              viewMode === "split" ? "border-[var(--accent)]" : ""
            }`}
            style={{
              backgroundColor: viewMode === "split" ? "var(--accent)" : "var(--bg-elevated)",
              color: viewMode === "split" ? "var(--accent-ink)" : "var(--text-primary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <Columns2 className="h-3.5 w-3.5" />
            Side by Side
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(1, Number((z - 0.5).toFixed(1))))}
            className="flex h-9 w-9 items-center justify-center rounded-xl border hover:border-[var(--accent)]"
            style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}
            title="Zoom Out"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <span className="min-w-[44px] text-center text-xs font-bold">{zoom.toFixed(1)}x</span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(3, Number((z + 0.5).toFixed(1))))}
            className="flex h-9 w-9 items-center justify-center rounded-xl border hover:border-[var(--accent)]"
            style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}
            title="Zoom In"
          >
            <ZoomIn className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setFullscreen(true)}
            className="flex h-9 w-9 items-center justify-center rounded-xl border hover:border-[var(--accent)]"
            style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}
            title="Fullscreen Zoom"
          >
            <Maximize2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {renderViewport(false)}

      {fullscreen && (
        <div className="fixed inset-0 z-50 flex flex-col bg-black/90 p-6 backdrop-blur-md">
          <div className="mb-4 flex items-center justify-between">
            <span className="font-display text-lg font-bold text-white">
              Before & After Inspection ({zoom.toFixed(1)}x)
            </span>
            <button
              type="button"
              onClick={() => setFullscreen(false)}
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-white hover:bg-white/20"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="flex-1">{renderViewport(true)}</div>
        </div>
      )}
    </div>
  );
}
