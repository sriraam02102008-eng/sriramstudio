import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { callPythonForm, PythonAiError } from "@/lib/python-client";
import {
  deletePrivateFile,
  fileToPrivateUrl,
  readPrivateBuffer,
  savePrivateBuffer,
} from "@/lib/storage";

interface PythonCleanupResult {
  success: boolean;
  width: number;
  height: number;
  operations_applied: string[];
  jpeg_base64: string;
  png_base64: string;
}

export async function POST(req: NextRequest) {
  try {
    const form = await req.formData();
    const file = form.get("file") as File | null;
    const reprocessJobId = ((form.get("reprocessJobId") as string | null) || "").trim();
    const scratchRemoval = Number(form.get("scratchRemoval") ?? 0.65);
    const denoiseStrength = Number(form.get("denoiseStrength") ?? 0.45);
    const colorCorrection = Number(form.get("colorCorrection") ?? 0.6);
    const deblurStrength = Number(form.get("deblurStrength") ?? 0.5);
    const brightness = Number(form.get("brightness") ?? 0);
    const contrast = Number(form.get("contrast") ?? 0);
    const customerName = ((form.get("customerName") as string | null) || "").trim();
    const customerPhone = ((form.get("customerPhone") as string | null) || "").trim();

    let sourceBuffer: Buffer;
    let origFilename: string;
    let ext: string;
    let existingJob = null;

    if (reprocessJobId && !file) {
      existingJob = await prisma.photoJob.findUnique({ where: { id: reprocessJobId } });
      if (!existingJob) {
        return NextResponse.json({ error: "Original cleanup job not found." }, { status: 404 });
      }
      const buf = readPrivateBuffer(existingJob.originalPath);
      if (!buf) {
        return NextResponse.json({ error: "Original image missing." }, { status: 404 });
      }
      sourceBuffer = buf;
      origFilename = existingJob.originalFilename;
      ext = origFilename.split(".").pop()?.toLowerCase() || "jpg";
    } else {
      if (!file) {
        return NextResponse.json({ error: "Please upload an old photograph." }, { status: 400 });
      }
      if (file.size === 0 || file.size > 25 * 1024 * 1024) {
        return NextResponse.json({ error: "Image must be under 25 MB." }, { status: 400 });
      }
      origFilename = file.name || "old-photo.jpg";
      ext = origFilename.split(".").pop()?.toLowerCase() || "jpg";
      if (!["jpg", "jpeg", "png", "webp"].includes(ext)) {
        return NextResponse.json({ error: "Allowed formats: JPG, JPEG, PNG, WEBP." }, { status: 400 });
      }
      sourceBuffer = Buffer.from(await file.arrayBuffer());
    }

    const pyForm = new FormData();
    pyForm.append("file", new Blob([new Uint8Array(sourceBuffer)], { type: "image/jpeg" }), origFilename);
    pyForm.append("scratch_removal", String(scratchRemoval));
    pyForm.append("denoise_strength", String(denoiseStrength));
    pyForm.append("color_correction", String(colorCorrection));
    pyForm.append("deblur_strength", String(deblurStrength));
    pyForm.append("brightness", String(brightness));
    pyForm.append("contrast", String(contrast));

    const aiRes = await callPythonForm<PythonCleanupResult>("/ai/photo-cleanup", pyForm);

    // Original stays completely untouched in storage/originals/; restored saved separately in storage/cleanup/
    const savedJpg = savePrivateBuffer("cleanup", "jpg", Buffer.from(aiRes.jpeg_base64, "base64"));
    const savedPng = savePrivateBuffer("cleanup", "png", Buffer.from(aiRes.png_base64, "base64"));

    let customerId: string | null = existingJob?.customerId ?? null;
    if (customerPhone) {
      const cust = await prisma.customer.upsert({
        where: { phone: customerPhone },
        update: customerName ? { name: customerName } : {},
        create: { name: customerName || "Walk-in Customer", phone: customerPhone },
      });
      customerId = cust.id;
    }

    let job;
    if (existingJob) {
      deletePrivateFile(existingJob.processedPath);
      deletePrivateFile(existingJob.secondaryPath);
      job = await prisma.photoJob.update({
        where: { id: existingJob.id },
        data: {
          customerId,
          customerName: customerName || existingJob.customerName,
          customerPhone: customerPhone || existingJob.customerPhone,
          processedFilename: savedJpg.filename,
          processedPath: savedJpg.relPath,
          secondaryPath: savedPng.relPath,
          pixelWidth: aiRes.width,
          pixelHeight: aiRes.height,
          metadataJson: JSON.stringify({
            operations: aiRes.operations_applied,
            scratchRemoval,
            denoiseStrength,
            colorCorrection,
            deblurStrength,
            brightness,
            contrast,
          }),
        },
      });
    } else {
      const savedOrig = savePrivateBuffer("originals", ext, sourceBuffer);
      job = await prisma.photoJob.create({
        data: {
          customerId,
          customerName: customerName || null,
          customerPhone: customerPhone || null,
          serviceType: "PHOTO_CLEANUP",
          status: "COMPLETED",
          originalFilename: origFilename,
          originalPath: savedOrig.relPath,
          processedFilename: savedJpg.filename,
          processedPath: savedJpg.relPath,
          secondaryPath: savedPng.relPath,
          widthCm: 0,
          heightCm: 0,
          dpi: 300,
          pixelWidth: aiRes.width,
          pixelHeight: aiRes.height,
          outputFormat: "JPEG+PNG",
          copies: 1,
          metadataJson: JSON.stringify({
            operations: aiRes.operations_applied,
            scratchRemoval,
            denoiseStrength,
            colorCorrection,
            deblurStrength,
            brightness,
            contrast,
          }),
        },
      });
    }

    const includeInlineData = Boolean(process.env.VERCEL);

    return NextResponse.json({
      success: true,
      jobId: job.id,
      width: aiRes.width,
      height: aiRes.height,
      operationsApplied: aiRes.operations_applied,
      originalUrl: fileToPrivateUrl(job.originalPath),
      jpegUrl: fileToPrivateUrl(job.processedPath),
      pngUrl: fileToPrivateUrl(job.secondaryPath),
      ...(includeInlineData
        ? {
            jpegDataUrl: `data:image/jpeg;base64,${aiRes.jpeg_base64}`,
            pngDataUrl: `data:image/png;base64,${aiRes.png_base64}`,
          }
        : {}),
    });
  } catch (err) {
    if (err instanceof PythonAiError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Photo cleanup failed." },
      { status: 500 }
    );
  }
}
