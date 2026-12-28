"use client";

import React, { useEffect, useRef, useState } from "react";
import { Camera, RefreshCw, X } from "lucide-react";

interface WebcamCaptureModalProps {
  open: boolean;
  onCapture: (file: File) => void;
  onClose: () => void;
}

export function WebcamCaptureModal({ open, onCapture, onClose }: WebcamCaptureModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [snapshotUrl, setSnapshotUrl] = useState<string | null>(null);
  const [capturedBlob, setCapturedBlob] = useState<Blob | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  const startCamera = async () => {
    setError(null);
    setSnapshotUrl(null);
    setCapturedBlob(null);
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setError("Camera capture is not supported in this browser. Please upload a photo file instead.");
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1920 }, height: { ideal: 1080 }, facingMode: "user" },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? `Camera access denied or unavailable: ${err.message}`
          : "Unable to access studio camera."
      );
    }
  };

  useEffect(() => {
    if (open) {
      void startCamera();
    } else {
      stopCamera();
    }
    return () => stopCamera();
  }, [open]);

  if (!open) return null;

  const takeShot = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        setCapturedBlob(blob);
        setSnapshotUrl(URL.createObjectURL(blob));
      },
      "image/jpeg",
      0.95
    );
  };

  const confirmShot = () => {
    if (!capturedBlob) return;
    const file = new File([capturedBlob], `studio-cam-${Date.now()}.jpg`, {
      type: "image/jpeg",
    });
    stopCamera();
    onCapture(file);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm">
      <div
        className="w-full max-w-2xl rounded-2xl border p-6 shadow-2xl"
        style={{
          backgroundColor: "var(--bg-card)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div
              className="flex h-10 w-10 items-center justify-center rounded-xl"
              style={{ backgroundColor: "var(--accent)", color: "var(--accent-ink)" }}
            >
              <Camera className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display text-lg font-bold">Studio Camera Capture</h3>
              <p className="text-xs text-[var(--text-secondary)]">
                Ask customer to look straight at the camera with shoulders level
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="rounded-xl p-2 hover:bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {error ? (
          <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-6 text-center text-sm text-red-300">
            {error}
          </div>
        ) : (
          <div className="relative aspect-video overflow-hidden rounded-2xl bg-black">
            {snapshotUrl ? (
              <img src={snapshotUrl} alt="Captured shot" className="h-full w-full object-contain" />
            ) : (
              <>
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="h-full w-full object-cover"
                />
                {/* Passport alignment guide overlay */}
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div
                    className="h-[74%] aspect-[305/405] rounded-2xl border-2 border-dashed"
                    style={{ borderColor: "var(--accent)" }}
                  />
                </div>
              </>
            )}
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-end gap-3">
          {snapshotUrl ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setSnapshotUrl(null);
                  setCapturedBlob(null);
                }}
                className="flex min-h-[48px] items-center gap-2 rounded-xl border px-5 text-sm font-semibold"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <RefreshCw className="h-4 w-4" />
                Retake
              </button>
              <button
                type="button"
                onClick={confirmShot}
                className="btn-accent flex min-h-[48px] items-center gap-2 rounded-xl px-6 text-sm"
              >
                Use This Photo
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={Boolean(error)}
              onClick={takeShot}
              className="btn-accent flex min-h-[50px] items-center gap-2 rounded-xl px-8 text-sm"
            >
              <Camera className="h-5 w-5" />
              Capture Photo
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
