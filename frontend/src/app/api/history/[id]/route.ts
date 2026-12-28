import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { deletePrivateFile } from "@/lib/storage";

const HistoryPatchSchema = z.object({
  customerName: z.string().trim().max(120).optional().nullable(),
  customerPhone: z.string().trim().max(24).optional().nullable(),
  copies: z.coerce.number().int().min(1).max(200).optional(),
  status: z.enum(["COMPLETED", "FAILED", "CANCELLED"]).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = HistoryPatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid update payload." }, { status: 400 });
    }

    const updated = await prisma.photoJob.update({
      where: { id },
      data: parsed.data,
    });
    return NextResponse.json({ job: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update job record." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const deleteFiles = req.nextUrl.searchParams.get("deleteFiles") !== "false";

    const job = await prisma.photoJob.findUnique({ where: { id } });
    if (!job) {
      return NextResponse.json({ error: "Photo job not found." }, { status: 404 });
    }

    if (deleteFiles) {
      // Only delete originalPath if no other job references the exact same file
      const sharedOrig = await prisma.photoJob.count({
        where: { originalPath: job.originalPath, id: { not: job.id } },
      });
      if (sharedOrig === 0) {
        deletePrivateFile(job.originalPath);
      }
      deletePrivateFile(job.processedPath);
      deletePrivateFile(job.secondaryPath);
      deletePrivateFile(job.fullResPath);
      if (job.metadataJson) {
        try {
          const meta = JSON.parse(job.metadataJson) as {
            previewPath?: string;
            allSheetJpegs?: string[];
          };
          if (meta.previewPath) deletePrivateFile(meta.previewPath);
          if (Array.isArray(meta.allSheetJpegs)) {
            meta.allSheetJpegs.forEach((p) => deletePrivateFile(p));
          }
        } catch {}
      }
    }

    await prisma.photoJob.delete({ where: { id } });
    return NextResponse.json({ success: true, filesDeleted: deleteFiles });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete photo job." },
      { status: 500 }
    );
  }
}
