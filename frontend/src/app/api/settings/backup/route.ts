import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  deletePrivateFile,
  fileToPrivateUrl,
  getDataRoot,
  getStorageSummary,
  savePrivateBuffer,
} from "@/lib/storage";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as { action?: string };
    const action = body.action || "backup";

    if (action === "backup") {
      const dbPath = path.join(getDataRoot(), "sriraam_studio.db");
      if (!fs.existsSync(dbPath)) {
        return NextResponse.json({ error: "Database file not found." }, { status: 404 });
      }
      const dbBytes = fs.readFileSync(dbPath);
      const stamp = new Date().toISOString().replace(/[:.]/g, "-");
      const saved = savePrivateBuffer("backups", "db", dbBytes, `sriraam-backup-${stamp}`);
      return NextResponse.json({
        success: true,
        backupFilename: saved.filename,
        downloadUrl: `${fileToPrivateUrl(saved.relPath)}?download=1&name=${saved.filename}`,
        storage: getStorageSummary(),
      });
    }

    if (action === "purge-sheets") {
      // Remove generated print sheets older than 7 days to free disk space safely
      const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      const oldSheets = await prisma.photoJob.findMany({
        where: { serviceType: "MULTIPLE_SHEET", createdAt: { lt: cutoff } },
      });
      let deletedCount = 0;
      for (const job of oldSheets) {
        if (deletePrivateFile(job.processedPath)) deletedCount += 1;
        if (deletePrivateFile(job.secondaryPath)) deletedCount += 1;
        await prisma.photoJob.delete({ where: { id: job.id } });
      }
      return NextResponse.json({
        success: true,
        deletedFiles: deletedCount,
        storage: getStorageSummary(),
      });
    }

    return NextResponse.json({ error: "Unknown backup action." }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Backup operation failed." },
      { status: 500 }
    );
  }
}
