import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { resolvePrivatePath } from "@/lib/storage";

const MIME_MAP: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".pdf": "application/pdf",
  ".json": "application/json",
  ".db": "application/octet-stream",
};

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ slug: string[] }> }
) {
  try {
    const { slug } = await context.params;
    if (!slug || slug.length < 2) {
      return NextResponse.json({ error: "Invalid file path." }, { status: 400 });
    }
    const relPath = slug.join("/");
    const fullPath = resolvePrivatePath(relPath);
    if (!fs.existsSync(fullPath)) {
      return NextResponse.json({ error: "File not found." }, { status: 404 });
    }

    const ext = path.extname(fullPath).toLowerCase();
    const contentType = MIME_MAP[ext] || "application/octet-stream";
    const buffer = fs.readFileSync(fullPath);

    const download = req.nextUrl.searchParams.get("download") === "1";
    const customName = req.nextUrl.searchParams.get("name");
    const safeFilename = (customName || path.basename(fullPath)).replace(/[^a-zA-Z0-9._-]/g, "_");

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "private, max-age=300",
        "X-Content-Type-Options": "nosniff",
        ...(download
          ? { "Content-Disposition": `attachment; filename="${safeFilename}"` }
          : { "Content-Disposition": `inline; filename="${safeFilename}"` }),
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Access denied";
    return NextResponse.json({ error: message }, { status: 403 });
  }
}
