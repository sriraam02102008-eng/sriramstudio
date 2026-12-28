"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Database,
  Download,
  HardDrive,
  Save,
  Trash2,
  Upload,
} from "lucide-react";
import { useStudio } from "@/components/StudioContext";

interface StorageSummary {
  totalBytes: number;
  totalFiles: number;
  folders: Record<string, { files: number; bytes: number }>;
}

export default function SettingsPage() {
  const { settings, theme, lang, refreshSettings, setTheme, setLang } = useStudio();
  const logoRef = useRef<HTMLInputElement | null>(null);

  const [form, setForm] = useState(settings);
  const [storage, setStorage] = useState<StorageSummary | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [backupUrl, setBackupUrl] = useState<string | null>(null);

  const loadFull = async () => {
    const res = await fetch("/api/settings", { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      if (d.settings) setForm(d.settings);
      if (d.storage) setStorage(d.storage);
    }
  };

  useEffect(() => {
    void loadFull();
  }, []);

  useEffect(() => {
    setForm((prev) => ({ ...prev, themePreference: theme, languageMode: lang }));
  }, [theme, lang]);

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shopName: form.shopName,
          shopTagline: form.shopTagline,
          shopAddress: form.shopAddress,
          contactNumber: form.contactNumber,
          defaultWidthCm: Number(form.defaultWidthCm),
          defaultHeightCm: Number(form.defaultHeightCm),
          defaultDpi: Number(form.defaultDpi),
          defaultPaperSize: form.defaultPaperSize,
          defaultBgColor: form.defaultBgColor,
          imageQuality: Number(form.imageQuality),
          autoSaveJobs: form.autoSaveJobs,
          themePreference: form.themePreference,
          languageMode: form.languageMode,
          segmentationModel: form.segmentationModel,
          maxStorageMb: Number(form.maxStorageMb),
        }),
      });
      if (!res.ok) throw new Error("Failed to save settings.");
      setTheme(form.themePreference);
      setLang(form.languageMode);
      await refreshSettings();
      setNotice("Settings saved successfully.");
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Error saving settings.");
    } finally {
      setSaving(false);
    }
  };

  const uploadLogo = async (file: File | null) => {
    if (!file) return;
    const fd = new FormData();
    fd.append("logo", file);
    const res = await fetch("/api/settings", { method: "POST", body: fd });
    if (res.ok) {
      await loadFull();
      await refreshSettings();
      setNotice("Studio logo updated.");
    }
  };

  const runBackup = async () => {
    const res = await fetch("/api/settings/backup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "backup" }),
    });
    const d = await res.json();
    if (res.ok) {
      setBackupUrl(d.downloadUrl);
      if (d.storage) setStorage(d.storage);
      setNotice(`SQLite backup created: ${d.backupFilename}`);
    }
  };

  const purgeOldSheets = async () => {
    const res = await fetch("/api/settings/backup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "purge-sheets" }),
    });
    const d = await res.json();
    if (res.ok) {
      if (d.storage) setStorage(d.storage);
      setNotice(`Cleaned ${d.deletedFiles} old sheet file(s).`);
    }
  };

  const formatMb = (bytes: number) => `${(bytes / (1024 * 1024)).toFixed(2)} MB`;

  return (
    <div className="space-y-6">
      <div>
        <div className="text-xs font-bold uppercase tracking-[0.2em]" style={{ color: "var(--accent)" }}>
          STUDIO CONFIGURATION & STORAGE
        </div>
        <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
          Studio Settings
        </h1>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-xs font-semibold text-emerald-300">
          <CheckCircle2 className="h-4 w-4" />
          <span>{notice}</span>
        </div>
      )}

      <form onSubmit={saveSettings} className="grid gap-6 xl:grid-cols-12">
        {/* Shop Identity & Branding */}
        <div className="studio-card rounded-2xl p-6 space-y-4 xl:col-span-6">
          <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
            Shop Identity & Logo
          </div>

          <div className="flex items-center gap-4">
            {form.logoUrl ? (
              <img src={form.logoUrl} alt="Logo" className="h-16 w-16 rounded-2xl object-cover ring-1 ring-white/20" />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl font-display text-xl font-black" style={{ backgroundColor: "var(--accent)", color: "var(--accent-ink)" }}>
                SR
              </div>
            )}
            <div>
              <button
                type="button"
                onClick={() => logoRef.current?.click()}
                className="flex h-10 items-center gap-2 rounded-xl border px-4 text-xs font-bold hover:border-[var(--accent)]"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <Upload className="h-4 w-4" /> Upload Studio Logo
              </button>
              <input
                ref={logoRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => void uploadLogo(e.target.files?.[0] || null)}
              />
            </div>
          </div>

          <div className="space-y-3 text-xs">
            <label className="block space-y-1">
              <span className="font-semibold">Shop Name</span>
              <input
                type="text"
                value={form.shopName}
                onChange={(e) => setForm({ ...form, shopName: e.target.value })}
                className="w-full rounded-xl border bg-transparent px-3 py-2.5"
                style={{ borderColor: "var(--border-subtle)" }}
              />
            </label>
            <label className="block space-y-1">
              <span className="font-semibold">Contact Number</span>
              <input
                type="text"
                value={form.contactNumber}
                onChange={(e) => setForm({ ...form, contactNumber: e.target.value })}
                className="w-full rounded-xl border bg-transparent px-3 py-2.5"
                style={{ borderColor: "var(--border-subtle)" }}
              />
            </label>
            <label className="block space-y-1">
              <span className="font-semibold">Shop Address</span>
              <textarea
                rows={2}
                value={form.shopAddress}
                onChange={(e) => setForm({ ...form, shopAddress: e.target.value })}
                className="w-full rounded-xl border bg-transparent px-3 py-2"
                style={{ borderColor: "var(--border-subtle)" }}
              />
            </label>
          </div>
        </div>

        {/* Default Dimensions, AI & UI */}
        <div className="studio-card rounded-2xl p-6 space-y-4 xl:col-span-6">
          <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
            Default Photo Dimensions & AI Settings
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="font-semibold">Passport Width (cm)</span>
              <input
                type="number"
                step="0.05"
                value={form.defaultWidthCm}
                onChange={(e) => setForm({ ...form, defaultWidthCm: Number(e.target.value) })}
                className="w-full rounded-xl border bg-transparent px-3 py-2.5"
                style={{ borderColor: "var(--border-subtle)" }}
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold">Passport Height (cm)</span>
              <input
                type="number"
                step="0.05"
                value={form.defaultHeightCm}
                onChange={(e) => setForm({ ...form, defaultHeightCm: Number(e.target.value) })}
                className="w-full rounded-xl border bg-transparent px-3 py-2.5"
                style={{ borderColor: "var(--border-subtle)" }}
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold">Default DPI</span>
              <input
                type="number"
                step="10"
                value={form.defaultDpi}
                onChange={(e) => setForm({ ...form, defaultDpi: Number(e.target.value) })}
                className="w-full rounded-xl border bg-transparent px-3 py-2.5"
                style={{ borderColor: "var(--border-subtle)" }}
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold">JPEG Quality (%)</span>
              <input
                type="number"
                min={60}
                max={100}
                value={form.imageQuality}
                onChange={(e) => setForm({ ...form, imageQuality: Number(e.target.value) })}
                className="w-full rounded-xl border bg-transparent px-3 py-2.5"
                style={{ borderColor: "var(--border-subtle)" }}
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold">Default Paper Size</span>
              <select
                value={form.defaultPaperSize}
                onChange={(e) => setForm({ ...form, defaultPaperSize: e.target.value as "4x6" | "A4" })}
                className="w-full rounded-xl border px-3 py-2.5"
                style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
              >
                <option value="4x6">4 × 6 inch</option>
                <option value="A4">A4 Sheet</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-semibold">Default Background Color</span>
              <input
                type="color"
                value={form.defaultBgColor}
                onChange={(e) => setForm({ ...form, defaultBgColor: e.target.value })}
                className="h-10 w-full rounded-xl border bg-transparent px-2"
                style={{ borderColor: "var(--border-subtle)" }}
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold">Theme Preference</span>
              <select
                value={form.themePreference}
                onChange={(e) => setForm({ ...form, themePreference: e.target.value as "dark" | "light" })}
                className="w-full rounded-xl border px-3 py-2.5"
                style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
              >
                <option value="dark">Luxury Dark + Neon Lime</option>
                <option value="light">Clean Light Studio</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-semibold">Label Language</span>
              <select
                value={form.languageMode}
                onChange={(e) => setForm({ ...form, languageMode: e.target.value as "bilingual" | "en" })}
                className="w-full rounded-xl border px-3 py-2.5"
                style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
              >
                <option value="bilingual">English + தமிழ் (Bilingual)</option>
                <option value="en">English Only</option>
              </select>
            </label>
          </div>

          <label className="flex items-center justify-between pt-2 text-xs">
            <span className="font-semibold">Auto-save completed photo jobs to history & statistics</span>
            <input
              type="checkbox"
              checked={form.autoSaveJobs}
              onChange={(e) => setForm({ ...form, autoSaveJobs: e.target.checked })}
              className="h-4 w-4 accent-[var(--accent)]"
            />
          </label>

          <button
            type="submit"
            disabled={saving}
            className="btn-accent flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl text-xs uppercase tracking-wider"
          >
            <Save className="h-4 w-4" />
            {saving ? "Saving..." : "Save All Settings"}
          </button>
        </div>
      </form>

      {/* Data Backup & Storage Management */}
      <div className="grid gap-6 md:grid-cols-2">
        <div className="studio-card rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2 font-display text-lg font-bold">
            <Database className="h-5 w-5" style={{ color: "var(--accent)" }} />
            SQLite Data Backup
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            Create an instant local backup copy of all customer records, print orders, statistics, and settings.
          </p>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => void runBackup()}
              className="btn-accent flex h-11 items-center gap-2 rounded-xl px-5 text-xs uppercase"
            >
              Create Backup Snapshot
            </button>
            {backupUrl && (
              <a
                href={backupUrl}
                className="flex h-11 items-center gap-2 rounded-xl border px-4 text-xs font-bold hover:border-[var(--accent)]"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <Download className="h-4 w-4" /> Download .db Backup
              </a>
            )}
          </div>
        </div>

        <div className="studio-card rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-display text-lg font-bold">
              <HardDrive className="h-5 w-5" style={{ color: "var(--accent)" }} />
              Private Storage Usage
            </div>
            {storage && (
              <span className="text-xs font-bold">
                {formatMb(storage.totalBytes)} ({storage.totalFiles} files)
              </span>
            )}
          </div>
          {storage && (
            <div className="grid grid-cols-3 gap-2 text-xs">
              {Object.entries(storage.folders).map(([folder, info]) => (
                <div key={folder} className="rounded-xl border p-2.5" style={{ borderColor: "var(--border-subtle)" }}>
                  <div className="font-bold uppercase text-[10px] text-[var(--text-secondary)]">{folder}</div>
                  <div className="mt-1 font-bold">{info.files} files</div>
                  <div className="text-[11px] text-[var(--text-secondary)]">{formatMb(info.bytes)}</div>
                </div>
              ))}
            </div>
          )}
          <button
            type="button"
            onClick={() => void purgeOldSheets()}
            className="flex h-10 items-center gap-2 rounded-xl border border-amber-500/40 px-4 text-xs font-bold text-amber-300 hover:bg-amber-500/10"
          >
            <Trash2 className="h-4 w-4" /> Purge Print Sheets Older Than 7 Days
          </button>
        </div>
      </div>
    </div>
  );
}
