import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const ServiceToggleSchema = z.object({
  id: z.string().min(1),
  isActive: z.boolean().optional(),
  titleEn: z.string().trim().min(1).max(80).optional(),
  titleTa: z.string().trim().max(100).optional(),
  subtitleEn: z.string().trim().max(240).optional(),
});

export async function GET() {
  try {
    const services = await prisma.serviceRecord.findMany({
      orderBy: { sortOrder: "asc" },
    });
    return NextResponse.json({ services });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load services." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = ServiceToggleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid service update." }, { status: 400 });
    }
    const { id, ...rest } = parsed.data;
    const service = await prisma.serviceRecord.update({
      where: { id },
      data: rest,
    });
    return NextResponse.json({ service });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update service." },
      { status: 500 }
    );
  }
}
