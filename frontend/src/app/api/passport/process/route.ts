import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { callPythonForm, PythonAiError } from "@/lib/python-client";
import {
  deletePrivateFile,
  fileToPrivateUrl,
  readPrivateBuffer,
  savePrivateBuffer,
} from "@/lib/storage";

const ALLOWED_EXTENSIONS = new Set(["jpg", "jpeg", "png", "webp"]);
const MAX_BYTES = 25 * 1024 * 1024;

interface PythonPassportResult {
  success: boolean;
  mode: string;
  face_detected: boolean;
  face_count: number;
  tilt_degrees: number;
  alignment_applied: boolean;
  retake_recommended: boolean;
  warning_message?: string | null;
  width_cm: number;
  height_cm: number;
  dpi: number;
  pixel_width: number;
  pixel_height: number;
  crop_box_norm: { x: number; y: number; w: number; h: number };
  segmentation_engine: string;
  jpeg_base64: string;
  png_base64: string;
  full_res_png_base64: string;
  preview_base64: string;
}

export async function POST(req: NextRequest) {
  try {
    const form = await req.formData();
    const file = form.get("file") as File | null;
    const reprocessJobId = (form.get("reprocessJobId") as string | null) || "";
    const mode = (form.get("mode") as string | null) || "original";

    if (mode !== "original" && mode !== "white") {
      return NextResponse.json({ error: "Invalid mode. Use 'original' or 'white'." }, { status: 400 });
    }

    const settings = await prisma.studioSettings.findUnique({ where: { id: 1 } });

    const widthCm = Number(form.get("widthCm") ?? settings?.defaultWidthCm ?? 3.05);
    const heightCm = Number(form.get("heightCm") ?? settings?.defaultHeightCm ?? 4.05);
    const dpi = Number(form.get("dpi") ?? settings?.defaultDpi ?? 200);
    const bgColor = (form.get("bgColor") as string | null) || settings?.defaultBgColor || "#FFFFFF";
    const autoAlign = (form.get("autoAlign") as string | null) !== "false";
    const manualRotationDeg = Number(form.get("manualRotationDeg") ?? 0);
    const manualCropJson = (form.get("manualCropJson") as string | null) || "";
    const brightness = Number(form.get("brightness") ?? 0);
    const contrast = Number(form.get("contrast") ?? 0);
    const sharpness = Number(form.get("sharpness") ?? 0.25);
    const quality = Number(form.get("quality") ?? settings?.imageQuality ?? 95);
    const customerName = ((form.get("customerName") as string | null) || "").trim();
    const customerPhone = ((form.get("customerPhone") as string | null) || "").trim();

    let sourceBuffer: Buffer;
    let origFilename: string;
    let ext: string;
    let existingJob = null;

    if (reprocessJobId && !file) {
      existingJob = await prisma.photoJob.findUnique({ where: { id: reprocessJobId } });
      if (!existingJob) {
        return NextResponse.json({ error: "Existing job not found for reprocessing." }, { status: 404 });
      }
      const buf = readPrivateBuffer(existingJob.originalPath);
      if (!buf) {
        return NextResponse.json({ error: "Original photo file missing from private storage." }, { status: 404 });
      }
      sourceBuffer = buf;
      origFilename = existingJob.originalFilename;
      ext = origFilename.split(".").pop()?.toLowerCase() || "jpg";
    } else {
      if (!file) {
        return NextResponse.json({ error: "Please upload or capture a photo first." }, { status: 400 });
      }
      if (file.size === 0 || file.size > MAX_BYTES) {
        return NextResponse.json(
          { error: "File must be non-empty and under 25 MB." },
          { status: 400 }
        );
      }
      origFilename = file.name || "camera-capture.jpg";
      ext = origFilename.split(".").pop()?.toLowerCase() || "jpg";
      if (!ALLOWED_EXTENSIONS.has(ext)) {
        return NextResponse.json(
          { error: "Unsupported format. Allowed: JPG, JPEG, PNG, WEBP." },
          { status: 400 }
        );
      }
      sourceBuffer = Buffer.from(await file.arrayBuffer());
    }

    // Call real Python AI engine first — never record job if AI fails!
    const pyForm = new FormData();
    const mime =
      ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg";
    pyForm.append("file", new Blob([new Uint8Array(sourceBuffer)], { type: mime }), origFilename);
    pyForm.append("mode", mode);
    pyForm.append("width_cm", String(widthCm));
    pyForm.append("height_cm", String(heightCm));
    pyForm.append("dpi", String(dpi));
    pyForm.append("bg_color", bgColor);
    pyForm.append("auto_align", String(autoAlign));
    pyForm.append("manual_rotation_deg", String(manualRotationDeg));
    if (manualCropJson) pyForm.append("manual_crop_json", manualCropJson);
    pyForm.append("brightness", String(brightness));
    pyForm.append("contrast", String(contrast));
    pyForm.append("sharpness", String(sharpness));
    pyForm.append("quality", String(quality));
    pyForm.append("segmentation_model", settings?.segmentationModel || "u2net_human_seg");

    const aiResult = await callPythonForm<PythonPassportResult>("/ai/passport-process", pyForm);

    const jpegBuf = Buffer.from(aiResult.jpeg_base64, "base64");
    const pngBuf = Buffer.from(aiResult.png_base64, "base64");
    const fullBuf = Buffer.from(aiResult.full_res_png_base64, "base64");
    const previewBuf = Buffer.from(aiResult.preview_base64, "base64");

    // Save processed outputs privately
    const savedJpg = savePrivateBuffer("processed", "jpg", jpegBuf);
    const savedPng = savePrivateBuffer("processed", "png", pngBuf);
    const savedFull = savePrivateBuffer("processed", "png", fullBuf);
    const savedPreview = savePrivateBuffer("processed", "jpg", previewBuf);

    // Optional customer link if phone provided
    let customerId: string | null = existingJob?.customerId ?? null;
    if (customerPhone) {
      const cust = await prisma.customer.upsert({
        where: { phone: customerPhone },
        update: customerName ? { name: customerName } : {},
        create: {
          name: customerName || "Walk-in Customer",
          phone: customerPhone,
        },
      });
      customerId = cust.id;
    }

    const serviceType = mode === "white" ? "PASSPORT_WHITE" : "PASSPORT_ORIGINAL";
    const metaPayload = JSON.stringify({
      cropBoxNorm: aiResult.crop_box_norm,
      segmentationEngine: aiResult.segmentation_engine,
      previewPath: savedPreview.relPath,
      manualRotationDeg,
      brightness,
      contrast,
      sharpness,
    });

    let job;
    if (existingJob) {
      // Remove superseded processed files cleanly (keep original safe!)
      deletePrivateFile(existingJob.processedPath);
      deletePrivateFile(existingJob.secondaryPath);
      deletePrivateFile(existingJob.fullResPath);
      if (existingJob.metadataJson) {
        try {
          const oldMeta = JSON.parse(existingJob.metadataJson) as { previewPath?: string };
          if (oldMeta.previewPath) deletePrivateFile(oldMeta.previewPath);
        } catch {}
      }

      job = await prisma.photoJob.update({
        where: { id: existingJob.id },
        data: {
          customerId,
          customerName: customerName || existingJob.customerName,
          customerPhone: customerPhone || existingJob.customerPhone,
          serviceType,
          status: "COMPLETED",
          processedFilename: savedJpg.filename,
          processedPath: savedJpg.relPath,
          secondaryPath: savedPng.relPath,
          fullResPath: savedFull.relPath,
          widthCm: aiResult.width_cm,
          heightCm: aiResult.height_cm,
          dpi: aiResult.dpi,
          pixelWidth: aiResult.pixel_width,
          pixelHeight: aiResult.pixel_height,
          backgroundColor: mode === "white" ? bgColor : "ORIGINAL",
          faceDetected: aiResult.face_detected,
          tiltDegrees: aiResult.tilt_degrees,
          alignmentApplied: aiResult.alignment_applied,
          warningMessage: aiResult.warning_message ?? null,
          metadataJson: metaPayload,
        },
      });
    } else {
      const savedOrig = savePrivateBuffer("originals", ext, sourceBuffer);
      job = await prisma.photoJob.create({
        data: {
          customerId,
          customerName: customerName || null,
          customerPhone: customerPhone || null,
          serviceType,
          status: "COMPLETED",
          originalFilename: origFilename,
          originalPath: savedOrig.relPath,
          processedFilename: savedJpg.filename,
          processedPath: savedJpg.relPath,
          secondaryPath: savedPng.relPath,
          fullResPath: savedFull.relPath,
          widthCm: aiResult.width_cm,
          heightCm: aiResult.height_cm,
          dpi: aiResult.dpi,
          pixelWidth: aiResult.pixel_width,
          pixelHeight: aiResult.pixel_height,
          outputFormat: "JPEG+PNG",
          copies: 1,
          backgroundColor: mode === "white" ? bgColor : "ORIGINAL",
          faceDetected: aiResult.face_detected,
          tiltDegrees: aiResult.tilt_degrees,
          alignmentApplied: aiResult.alignment_applied,
          warningMessage: aiResult.warning_message ?? null,
          metadataJson: metaPayload,
        },
      });
    }

    const includeInlineData = Boolean(process.env.VERCEL);

    return NextResponse.json({
      success: true,
      jobId: job.id,
      mode,
      faceDetected: aiResult.face_detected,
      faceCount: aiResult.face_count,
      tiltDegrees: aiResult.tilt_degrees,
      alignmentApplied: aiResult.alignment_applied,
      retakeRecommended: aiResult.retake_recommended,
      warningMessage: aiResult.warning_message,
      widthCm: aiResult.width_cm,
      heightCm: aiResult.height_cm,
      dpi: aiResult.dpi,
      pixelWidth: aiResult.pixel_width,
      pixelHeight: aiResult.pixel_height,
      cropBoxNorm: aiResult.crop_box_norm,
      segmentationEngine: aiResult.segmentation_engine,
      originalUrl: fileToPrivateUrl(job.originalPath),
      previewUrl: fileToPrivateUrl(savedPreview.relPath),
      jpegUrl: fileToPrivateUrl(job.processedPath),
      pngUrl: fileToPrivateUrl(job.secondaryPath),
      fullResUrl: fileToPrivateUrl(job.fullResPath),
      ...(includeInlineData
        ? {
            previewDataUrl: `data:image/jpeg;base64,${aiResult.preview_base64}`,
            jpegDataUrl: `data:image/jpeg;base64,${aiResult.jpeg_base64}`,
            pngDataUrl: `data:image/png;base64,${aiResult.png_base64}`,
            fullResDataUrl: `data:image/png;base64,${aiResult.full_res_png_base64}`,
          }
        : {}),
    });
  } catch (err) {
    if (err instanceof PythonAiError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    const msg = err instanceof Error ? err.message : "Failed to process passport photo.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
