function resolveRawAiUrl(): string {
  const candidates = [
    process.env.PYTHON_AI_URL,
    process.env.PYTHONAI_URL,
    process.env.BACKEND_AI_URL,
  ];
  for (const candidate of candidates) {
    let val = typeof candidate === "string" ? candidate.trim() : "";
    if (!val) continue;
    if (
      (val.startsWith('"') && val.endsWith('"') && val.length >= 2) ||
      (val.startsWith("'") && val.endsWith("'") && val.length >= 2)
    ) {
      val = val.slice(1, -1).trim();
    }
    if (!val) continue;
    if (!/^https?:\/\//i.test(val)) {
      val = `https://${val}`;
    }
    return val.replace(/\/+$/, "");
  }
  return "";
}

export function isCloudRuntime(): boolean {
  const url = resolveRawAiUrl();
  const pointsToLocal =
    !url || url.includes("127.0.0.1") || url.includes("localhost");
  return Boolean(process.env.VERCEL) || !pointsToLocal;
}

export function isAiUrlConfigured(): boolean {
  if (resolveRawAiUrl()) return true;
  return !process.env.VERCEL;
}

export function getPythonAiUrl(): string {
  const configured = resolveRawAiUrl();
  if (configured) {
    return configured;
  }
  return "http://127.0.0.1:8000";
}

export class PythonAiError extends Error {
  status: number;
  constructor(message: string, status = 502) {
    super(message);
    this.status = status;
  }
}

export async function callPythonForm<T>(
  endpoint: string,
  formData: FormData,
  timeoutMs = 120_000
): Promise<T> {
  if (process.env.VERCEL && !resolveRawAiUrl()) {
    throw new PythonAiError(
      "AI Engine URL (PYTHON_AI_URL / PYTHONAI_URL) is not configured in Vercel Environment Variables yet.",
      503
    );
  }

  const url = `${getPythonAiUrl()}${endpoint}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      method: "POST",
      body: formData,
      signal: controller.signal,
    });
    const text = await res.text();
    let payload: Record<string, unknown> = {};
    try {
      payload = text ? (JSON.parse(text) as Record<string, unknown>) : {};
    } catch {
      payload = { detail: text };
    }
    if (!res.ok) {
      const detail =
        typeof payload.detail === "string"
          ? payload.detail
          : `AI Engine returned error (${res.status})`;
      throw new PythonAiError(detail, res.status);
    }
    return payload as T;
  } catch (err) {
    if (err instanceof PythonAiError) {
      throw err;
    }
    if (err instanceof Error && err.name === "AbortError") {
      throw new PythonAiError(
        "AI photo processing timed out. Please try again with a smaller photo.",
        504
      );
    }
    if (isCloudRuntime()) {
      throw new PythonAiError(
        "AI Engine is waking up or unreachable at PYTHON_AI_URL. Please wait a few seconds and try again.",
        503
      );
    }
    throw new PythonAiError(
      "Python AI Engine is offline. Please start the backend server (port 8000) via start-studio.bat.",
      503
    );
  } finally {
    clearTimeout(timer);
  }
}

export async function checkPythonHealth(): Promise<{
  online: boolean;
  mode: "cloud" | "local";
  configured: boolean;
  data?: Record<string, unknown>;
  error?: string;
}> {
  const mode: "cloud" | "local" = isCloudRuntime() ? "cloud" : "local";

  if (process.env.VERCEL && !resolveRawAiUrl()) {
    return {
      online: false,
      mode: "cloud",
      configured: false,
      error: "PYTHON_AI_URL (or PYTHONAI_URL) is not set in Vercel Environment Variables.",
    };
  }

  const base = getPythonAiUrl();
  const candidates = [`${base}/api/health`, `${base}/health`];
  let lastError =
    mode === "cloud"
      ? "Cloud Python AI service is unreachable or waking up."
      : "Python AI service is not running on http://127.0.0.1:8000";

  for (const url of candidates) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15_000);
    try {
      const res = await fetch(url, { signal: controller.signal, cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as Record<string, unknown>;
        return { online: true, mode, configured: true, data };
      }
      lastError = `AI health check returned status ${res.status}`;
    } catch {
      // Try fallback endpoint
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    online: false,
    mode,
    configured: true,
    error: lastError,
  };
}
