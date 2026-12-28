import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const ALLOWED_FOLDERS = new Set([
  "originals",
  "processed",
  "cleanup",
  "sheets",
  "branding",
  "backups",
]);

export function getStorageRoot(): string {
  const configured = process.env.SRIRAAM_STORAGE_DIR;
  if (configured && configured.trim().length > 0) {
    return path.resolve(configured);
  }
  if (process.env.VERCEL) {
    return "/tmp/sriraam-storage";
  }
  return path.resolve(process.cwd(), "..", "storage");
}

export function getDataRoot(): string {
  const configured = process.env.SRIRAAM_DATA_DIR;
  if (configured && configured.trim().length > 0) {
    return path.resolve(configured);
  }
  if (process.env.VERCEL) {
    return "/tmp";
  }
  return path.resolve(process.cwd(), "..", "data");
}

export function ensurePrivateSubdir(folder: string): string {
  if (!ALLOWED_FOLDERS.has(folder)) {
    throw new Error(`Invalid storage subfolder: ${folder}`);
  }
  const dir = path.join(getStorageRoot(), folder);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function resolvePrivatePath(relPath: string): string {
  const root = getStorageRoot();
  const normalized = relPath.replace(/\\/g, "/").replace(/^\/+/, "");
  const parts = normalized.split("/").filter(Boolean);
  if (parts.length < 2 || !ALLOWED_FOLDERS.has(parts[0])) {
    throw new Error("Invalid private storage path.");
  }
  const full = path.resolve(root, ...parts);
  if (!full.startsWith(root + path.sep)) {
    throw new Error("Path traversal blocked.");
  }
  return full;
}

export function savePrivateBuffer(
  folder: "originals" | "processed" | "cleanup" | "sheets" | "branding" | "backups",
  ext: string,
  buffer: Buffer,
  customBasename?: string
): { filename: string; relPath: string; fullPath: string } {
  const dir = ensurePrivateSubdir(folder);
  const cleanExt = ext.startsWith(".") ? ext.toLowerCase() : `.${ext.toLowerCase()}`;
  const base = customBasename
    ? customBasename.replace(/[^a-zA-Z0-9_-]/g, "")
    : crypto.randomUUID();
  const filename = `${base}${cleanExt}`;
  const fullPath = path.join(dir, filename);
  fs.writeFileSync(fullPath, buffer);
  return {
    filename,
    relPath: `${folder}/${filename}`,
    fullPath,
  };
}

export function readPrivateBuffer(relPath: string): Buffer | null {
  try {
    const full = resolvePrivatePath(relPath);
    if (!fs.existsSync(full)) return null;
    return fs.readFileSync(full);
  } catch {
    return null;
  }
}

export function deletePrivateFile(relPath: string | null | undefined): boolean {
  if (!relPath) return false;
  try {
    const full = resolvePrivatePath(relPath);
    if (fs.existsSync(full)) {
      fs.unlinkSync(full);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function getStorageSummary(): {
  totalBytes: number;
  totalFiles: number;
  folders: Record<string, { files: number; bytes: number }>;
} {
  const root = getStorageRoot();
  const folders: Record<string, { files: number; bytes: number }> = {};
  let totalBytes = 0;
  let totalFiles = 0;

  for (const folder of ALLOWED_FOLDERS) {
    const dir = path.join(root, folder);
    let fCount = 0;
    let fBytes = 0;
    if (fs.existsSync(dir)) {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.isFile()) {
          const st = fs.statSync(path.join(dir, entry.name));
          fCount += 1;
          fBytes += st.size;
        }
      }
    }
    folders[folder] = { files: fCount, bytes: fBytes };
    totalFiles += fCount;
    totalBytes += fBytes;
  }
  return { totalBytes, totalFiles, folders };
}

export function fileToPrivateUrl(relPath: string | null | undefined): string | null {
  if (!relPath) return null;
  const normalized = relPath.replace(/\\/g, "/").replace(/^\/+/, "");
  return `/api/files/${normalized}`;
}
