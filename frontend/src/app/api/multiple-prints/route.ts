import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { callPythonForm, PythonAiError } from "@/lib/python-client";
import { fileToPrivateUrl, readPrivateBuffer, savePrivateBuffer } from "@/lib/storage";

interface PythonSheetResult {
  success: boolean;
  paper_size: string;
  orientation: string;
  copies_requested: number;
  copies_per_page: number;
  pages_count: number;
  cols: number;
  rows: number;
  photo_width_cm: number;
  photo_height_cm: number;
  sheet_dpi: number;
  sheet_width_px: number;
  sheet_height_px: number;
  preview_jpeg_base64: string;
  sheet_jpegs_base64: string[];
  pdf_base64: string;
}

export async function POST(req: NextRequest) {
  try {
    const form = await req.formData();
    const file = form.get("file") as File | null;
    const sourceJobId = ((form.get("sourceJobId") as string | null) || "").trim();
    const copies = Math.max(1, Math.min(100, Number(form.get("copies") ?? 8)));
    const paperSize = (form.get("paperSize") as string | null) || "4x6";
    const photoWCm = Number(form.get("photoWCm") ?? 3.05);
    const photoHCm = Number(form.get("photoHCm") ?? 4.05);
    const spacingMm = Number(form.get("spacingMm") ?? 3.0);
    const cutGuides = (form.get("cutGuides") as string | null) !== "false";
    const customerName = ((form.get("customerName") as string | null) || "").trim();
    const customerPhone = ((form.get("customerPhone") as string | null) || "").trim();

    let sourceBuffer: Buffer;
    let sourceFilename = "passport-photo.png";
    let sourceRelPath = "";

    if (sourceJobId && !file) {
      const srcJob = await prisma.photoJob.findUnique({ where: { id: sourceJobId } });
      if (!srcJob) {
        return NextResponse.json({ error: "Selected source photo job not found." }, { status: 404 });
      }
      const targetRel = srcJob.fullResPath || srcJob.processedPath || srcJob.originalPath;
      const buf = readPrivateBuffer(targetRel);
      if (!buf) {
        return NextResponse.json({ error: "Source photo missing from storage." }, { status: 404 });
      }
      sourceBuffer = buf;
      sourceFilename = srcJob.processedFilename || srcJob.originalFilename;
      sourceRelPath = targetRel;
    } else {
      if (!file) {
        return NextResponse.json(
          { error: "Upload a passport photo or select one from recent processed photos." },
          { status: 400 }
        );
      }
      if (file.size === 0 || file.size > 25 * 1024 * 1024) {
        return NextResponse.json({ error: "File must be under 25 MB." }, { status: 400 });
      }
      sourceFilename = file.name || "passport-input.jpg";
      sourceBuffer = Buffer.from(await file.arrayBuffer());
      const ext = sourceFilename.split(".").pop()?.toLowerCase() || "jpg";
      const savedInput = savePrivateBuffer("originals", ext, sourceBuffer);
      sourceRelPath = savedInput.relPath;
    }

    const pyForm = new FormData();
    pyForm.append("file", new Blob([new Uint8Array(sourceBuffer)], { type: "image/png" }), sourceFilename);
    pyForm.append("copies", String(copies));
    pyForm.append("paper_size", paperSize);
    pyForm.append("photo_w_cm", String(photoWCm));
    pyForm.append("photo_h_cm", String(photoHCm));
    pyForm.append("spacing_mm", String(spacingMm));
    pyForm.append("cut_guides", String(cutGuides));

    const sheet = await callPythonForm<PythonSheetResult>("/ai/multiple-sheet", pyForm);

    const sheetJpgPaths: string[] = [];
    for (const b64 of sheet.sheet_jpegs_base64) {
      const saved = savePrivateBuffer("sheets", "jpg", Buffer.from(b64, "base64"));
      sheetJpgPaths.push(saved.relPath);
    }
    const savedPdf = savePrivateBuffer("sheets", "pdf", Buffer.from(sheet.pdf_base64, "base64"));

    let customerId: string | null = null;
    if (customerPhone) {
      const cust = await prisma.customer.upsert({
        where: { phone: customerPhone },
        update: customerName ? { name: customerName } : {},
        create: { name: customerName || "Walk-in Customer", phone: customerPhone },
      });
      customerId = cust.id;
    }

    const job = await prisma.photoJob.create({
      data: {
        customerId,
        customerName: customerName || null,
        customerPhone: customerPhone || null,
        serviceType: "MULTIPLE_SHEET",
        status: "COMPLETED",
        originalFilename: sourceFilename,
        originalPath: sourceRelPath,
        processedFilename: sheetJpgPaths[0].split("/").pop() || "sheet.jpg",
        processedPath: sheetJpgPaths[0],
        secondaryPath: savedPdf.relPath,
        widthCm: photoWCm,
        heightCm: photoHCm,
        dpi: sheet.sheet_dpi,
        pixelWidth: sheet.sheet_width_px,
        pixelHeight: sheet.sheet_height_px,
        outputFormat: "JPEG+PDF",
        copies,
        paperSize,
        faceDetected: true,
        metadataJson: JSON.stringify({
          orientation: sheet.orientation,
          cols: sheet.cols,
          rows: sheet.rows,
          pagesCount: sheet.pages_count,
          copiesPerPage: sheet.copies_per_page,
          allSheetJpegs: sheetJpgPaths,
        }),
      },
    });

    const includeInlineData = Boolean(process.env.VERCEL);

    return NextResponse.json({
      success: true,
      jobId: job.id,
      paperSize: sheet.paper_size,
      orientation: sheet.orientation,
      copiesRequested: sheet.copies_requested,
      copiesPerPage: sheet.copies_per_page,
      pagesCount: sheet.pages_count,
      cols: sheet.cols,
      rows: sheet.rows,
      sheetDpi: sheet.sheet_dpi,
      sheetWidthPx: sheet.sheet_width_px,
      sheetHeightPx: sheet.sheet_height_px,
      previewUrl: fileToPrivateUrl(sheetJpgPaths[0]),
      sheetUrls: sheetJpgPaths.map((p) => fileToPrivateUrl(p)),
      pdfUrl: fileToPrivateUrl(savedPdf.relPath),
      ...(includeInlineData
        ? {
            sheetDataUrls: sheet.sheet_jpegs_base64.map(
              (b64) => `data:image/jpeg;base64,${b64}`
            ),
            pdfDataUrl: `data:application/pdf;base64,${sheet.pdf_base64}`,
          }
        : {}),
    });
  } catch (err) {
    if (err instanceof PythonAiError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Sheet generation failed." },
      { status: 500 }
    );
  }
}
