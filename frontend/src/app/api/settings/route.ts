import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  deletePrivateFile,
  fileToPrivateUrl,
  getStorageSummary,
  savePrivateBuffer,
} from "@/lib/storage";

const SettingsUpdateSchema = z.object({
  shopName: z.string().trim().min(1).max(100).optional(),
  shopTagline: z.string().trim().max(150).optional(),
  shopAddress: z.string().trim().max(300).optional(),
  contactNumber: z.string().trim().max(40).optional(),
  defaultWidthCm: z.coerce.number().min(1).max(20).optional(),
  defaultHeightCm: z.coerce.number().min(1).max(25).optional(),
  defaultDpi: z.coerce.number().int().min(100).max(600).optional(),
  defaultPaperSize: z.enum(["4x6", "A4"]).optional(),
  defaultBgColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
  imageQuality: z.coerce.number().int().min(60).max(100).optional(),
  autoSaveJobs: z.boolean().optional(),
  themePreference: z.enum(["dark", "light"]).optional(),
  languageMode: z.enum(["bilingual", "en"]).optional(),
  segmentationModel: z.enum(["u2net_human_seg", "birefnet-portrait", "u2net"]).optional(),
  maxStorageMb: z.coerce.number().int().min(256).max(50000).optional(),
});

async function getOrCreateSettings() {
  return prisma.studioSettings.upsert({
    where: { id: 1 },
    update: {},
    create: { id: 1 },
  });
}

export async function GET() {
  try {
    const settings = await getOrCreateSettings();
    const storage = getStorageSummary();
    return NextResponse.json({
      settings: {
        ...settings,
        logoUrl: fileToPrivateUrl(settings.logoPath),
      },
      storage,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load settings." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = SettingsUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid settings values." },
        { status: 400 }
      );
    }

    await getOrCreateSettings();
    const updated = await prisma.studioSettings.update({
      where: { id: 1 },
      data: parsed.data,
    });

    return NextResponse.json({
      settings: {
        ...updated,
        logoUrl: fileToPrivateUrl(updated.logoPath),
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save settings." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    // Upload studio logo cleanly into private storage/branding/
    const form = await req.formData();
    const logo = form.get("logo") as File | null;
    if (!logo) {
      return NextResponse.json({ error: "No logo file uploaded." }, { status: 400 });
    }
    const ext = logo.name.split(".").pop()?.toLowerCase() || "png";
    if (!["png", "jpg", "jpeg", "webp"].includes(ext)) {
      return NextResponse.json({ error: "Logo must be PNG, JPG, or WEBP." }, { status: 400 });
    }
    if (logo.size > 5 * 1024 * 1024) {
      return NextResponse.json({ error: "Logo must be under 5 MB." }, { status: 400 });
    }

    const current = await getOrCreateSettings();
    if (current.logoPath) {
      deletePrivateFile(current.logoPath);
    }
    const buf = Buffer.from(await logo.arrayBuffer());
    const saved = savePrivateBuffer("branding", ext, buf, `studio-logo-${Date.now()}`);

    const updated = await prisma.studioSettings.update({
      where: { id: 1 },
      data: { logoPath: saved.relPath },
    });

    return NextResponse.json({
      settings: {
        ...updated,
        logoUrl: fileToPrivateUrl(updated.logoPath),
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Logo upload failed." },
      { status: 500 }
    );
  }
}
