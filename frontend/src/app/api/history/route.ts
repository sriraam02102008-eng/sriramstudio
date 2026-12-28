import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { fileToPrivateUrl } from "@/lib/storage";

export async function GET(req: NextRequest) {
  try {
    const q = (req.nextUrl.searchParams.get("q") || "").trim();
    const serviceType = (req.nextUrl.searchParams.get("serviceType") || "").trim();
    const from = req.nextUrl.searchParams.get("from");
    const to = req.nextUrl.searchParams.get("to");
    const limit = Math.min(200, Math.max(1, Number(req.nextUrl.searchParams.get("limit") || 100)));

    const where: Record<string, unknown> = {};
    if (q) {
      where.OR = [
        { originalFilename: { contains: q } },
        { processedFilename: { contains: q } },
        { customerName: { contains: q } },
        { customerPhone: { contains: q } },
      ];
    }
    if (serviceType && serviceType !== "ALL") {
      where.serviceType = serviceType;
    }
    if (from || to) {
      const range: Record<string, Date> = {};
      if (from) range.gte = new Date(from + "T00:00:00");
      if (to) range.lte = new Date(to + "T23:59:59.999");
      where.createdAt = range;
    }

    const jobs = await prisma.photoJob.findMany({
      where,
      include: {
        customer: { select: { id: true, name: true, phone: true } },
      },
      orderBy: { createdAt: "desc" },
      take: limit,
    });

    const mapped = jobs.map((j) => {
      let previewUrl = fileToPrivateUrl(j.processedPath);
      if (j.metadataJson) {
        try {
          const parsed = JSON.parse(j.metadataJson) as { previewPath?: string };
          if (parsed.previewPath) previewUrl = fileToPrivateUrl(parsed.previewPath);
        } catch {}
      }
      return {
        ...j,
        originalUrl: fileToPrivateUrl(j.originalPath),
        processedUrl: fileToPrivateUrl(j.processedPath),
        secondaryUrl: fileToPrivateUrl(j.secondaryPath),
        fullResUrl: fileToPrivateUrl(j.fullResPath),
        previewUrl,
      };
    });

    return NextResponse.json({ jobs: mapped });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load photo history." },
      { status: 500 }
    );
  }
}
