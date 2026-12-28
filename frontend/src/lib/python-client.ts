export function getPythonAiUrl(): string {
  return (process.env.PYTHON_AI_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");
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
      throw new PythonAiError("AI photo processing timed out. Please try again with a smaller photo.", 504);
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
  data?: Record<string, unknown>;
  error?: string;
}> {
  const url = `${getPythonAiUrl()}/health`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch(url, { signal: controller.signal, cache: "no-store" });
    if (!res.ok) {
      return { online: false, error: `Status ${res.status}` };
    }
    const data = (await res.json()) as Record<string, unknown>;
    return { online: true, data };
  } catch {
    return {
      online: false,
      error: "Python AI service is not running on http://127.0.0.1:8000",
    };
  } finally {
    clearTimeout(timer);
  }
}
