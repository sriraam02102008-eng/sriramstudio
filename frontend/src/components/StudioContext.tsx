"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { LangMode } from "@/lib/i18n";

export interface StudioSettingsData {
  id: number;
  shopName: string;
  shopTagline: string;
  shopAddress: string;
  contactNumber: string;
  logoPath: string | null;
  logoUrl: string | null;
  defaultWidthCm: number;
  defaultHeightCm: number;
  defaultDpi: number;
  defaultPaperSize: "4x6" | "A4";
  defaultBgColor: string;
  imageQuality: number;
  autoSaveJobs: boolean;
  themePreference: "dark" | "light";
  languageMode: LangMode;
  segmentationModel: string;
  maxStorageMb: number;
}

export interface HealthData {
  ok: boolean;
  database: { online: boolean; provider?: string; error?: string };
  aiEngine: {
    online: boolean;
    mode?: "cloud" | "local";
    configured?: boolean;
    error?: string;
    data?: {
      status?: string;
      models?: Record<string, unknown>;
      notes?: string[];
    };
  };
}

interface StudioContextValue {
  settings: StudioSettingsData;
  health: HealthData | null;
  theme: "dark" | "light";
  lang: LangMode;
  setTheme: (theme: "dark" | "light") => void;
  setLang: (lang: LangMode) => void;
  refreshSettings: () => Promise<void>;
  refreshHealth: () => Promise<void>;
}

const DEFAULT_SETTINGS: StudioSettingsData = {
  id: 1,
  shopName: "SRIRAAM STUDIO",
  shopTagline: "Photography & Instant Print Studio",
  shopAddress: "",
  contactNumber: "",
  logoPath: null,
  logoUrl: null,
  defaultWidthCm: 3.05,
  defaultHeightCm: 4.05,
  defaultDpi: 200,
  defaultPaperSize: "4x6",
  defaultBgColor: "#FFFFFF",
  imageQuality: 95,
  autoSaveJobs: true,
  themePreference: "dark",
  languageMode: "bilingual",
  segmentationModel: "u2net_human_seg",
  maxStorageMb: 2048,
};

const StudioContext = createContext<StudioContextValue>({
  settings: DEFAULT_SETTINGS,
  health: null,
  theme: "dark",
  lang: "bilingual",
  setTheme: () => {},
  setLang: () => {},
  refreshSettings: async () => {},
  refreshHealth: async () => {},
});

export function StudioProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<StudioSettingsData>(DEFAULT_SETTINGS);
  const [health, setHealth] = useState<HealthData | null>(null);
  const [theme, setThemeState] = useState<"dark" | "light">("dark");
  const [lang, setLangState] = useState<LangMode>("bilingual");

  const applyThemeDom = (t: "dark" | "light") => {
    if (typeof document !== "undefined") {
      document.documentElement.setAttribute("data-theme", t);
    }
  };

  const refreshSettings = useCallback(async () => {
    try {
      const res = await fetch("/api/settings", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      if (data.settings) {
        setSettings(data.settings);
        const pref = data.settings.themePreference === "light" ? "light" : "dark";
        const lPref = data.settings.languageMode === "en" ? "en" : "bilingual";
        setThemeState(pref);
        setLangState(lPref);
        applyThemeDom(pref);
      }
    } catch {}
  }, []);

  const refreshHealth = useCallback(async () => {
    try {
      const res = await fetch("/api/health", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setHealth(data);
    } catch {}
  }, []);

  useEffect(() => {
    applyThemeDom("dark");
    void refreshSettings();
    void refreshHealth();
    const timer = setInterval(() => void refreshHealth(), 30_000);
    return () => clearInterval(timer);
  }, [refreshSettings, refreshHealth]);

  const setTheme = async (next: "dark" | "light") => {
    setThemeState(next);
    applyThemeDom(next);
    try {
      await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ themePreference: next }),
      });
    } catch {}
  };

  const setLang = async (next: LangMode) => {
    setLangState(next);
    try {
      await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ languageMode: next }),
      });
    } catch {}
  };

  return (
    <StudioContext.Provider
      value={{
        settings,
        health,
        theme,
        lang,
        setTheme,
        setLang,
        refreshSettings,
        refreshHealth,
      }}
    >
      {children}
    </StudioContext.Provider>
  );
}

export function useStudio() {
  return useContext(StudioContext);
}
