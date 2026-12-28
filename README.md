# SRIRAAM STUDIO — AI Photo Editing & Printing Management System

Local, private, touchscreen-friendly AI photo studio management system built for **SRIRAAM STUDIO**.

## Key Capabilities

- **Passport Photo – Original Background** (`3.05 × 4.05 cm`, `200 DPI`, `240 × 319 px`) with strict **Face Identity Lock** (conservative affine head alignment, zero generative face reconstruction, zero beauty filters, natural skin & facial identity preserved).
- **Passport Photo – White Background** (`#FFFFFF`) using local `rembg` (`u2net_human_seg`) person segmentation + edge decontamination for natural hair edges without white patches.
- **Multiple Passport Photos on One Sheet** (`4`, `8`, `16`, `32`, or custom copies on **A4** or **4 × 6 inch** photo paper) exported as high-resolution JPEG & print-ready PDF.
- **Old Photo Cleanup & Restoration** (non-destructive blur reduction, color restoration, noise reduction, scratch/dust removal, brightness/contrast) keeping originals untouched.
- **Business Management & CRUD** backed by SQLite + Prisma:
  - Dynamic **Photo Statistics** (Today / This Week / This Month / This Year — counting only completed jobs)
  - **Print Orders** (payments, balances, delivery status, filters, summaries)
  - **Customer Management** (CRUD, order history, total spending)
  - **Photo History** (search, filters, before/after review, downloads, private file deletion)
  - **Settings** (studio branding, dimensions, DPI, paper size, theme, English/Tamil labels, DB backup & storage control)

## Project Structure

- `frontend/` — Next.js (App Router, TypeScript, Tailwind CSS, Prisma + SQLite, Lucide Icons)
- `backend/` — Python FastAPI AI & Image Processing Service (OpenCV, MediaPipe, rembg, ONNX Runtime, Pillow, ReportLab)
- `storage/` — Private local storage for originals, processed outputs, print sheets, restored photos, branding, and backups
- `data/` — Local SQLite database (`sriraam_studio.db`)

## Quick Start (Windows)

### 1. One-Click Launch
Double-click `start-studio.bat` (or run `.\start-studio.ps1` in PowerShell).

### 2. Manual Setup & Run

**Backend (Python FastAPI AI Engine):**
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

**Frontend (Next.js + Prisma SQLite):**
```powershell
cd frontend
Copy-Item .env.example .env
npm.cmd install
npx.cmd prisma generate
npx.cmd prisma db push
npx.cmd tsx prisma/seed.ts
npm.cmd run dev
```

Open **http://localhost:3000** in Chrome/Edge.

## Deploying Backend to Render (Python FastAPI AI Engine)

The `backend/` service includes [render.yaml](render.yaml) and [backend/Dockerfile](backend/Dockerfile) with OpenCV, MediaPipe, and `rembg` (`u2net_human_seg`) pre-cached:

1. Create a **New Blueprint** (or **Docker Web Service** with Root Directory `backend`) on Render pointing to this GitHub repository.
2. Select **Standard (2 GB RAM CPU)** plan so `u2net_human_seg.onnx` + `PyMatting` run without memory issues.
3. Set Render Environment Variables:
   - `ALLOWED_ORIGINS` = `https://sriramstudio.vercel.app`
   - `U2NET_HOME` = `/app/models/u2net`
4. Verify `GET https://<your-render-service>.onrender.com/api/health` returns `"status": "ok"`.

## Deploying Frontend to Vercel (with Neon PostgreSQL + Render AI)

Because this repository keeps `frontend/` (Next.js) and `backend/` (Python FastAPI AI Engine) separate:

1. Create a **Neon PostgreSQL** database and copy its pooled connection string (`DATABASE_URL`).
2. In your Vercel Project **Settings → Build and Deployment → Root Directory**, set **Root Directory** to `frontend` and **Framework Preset** to **Next.js**.
3. In Vercel Project **Settings → Environment Variables**, add:
   - `DATABASE_URL` = `postgresql://USER:PASSWORD@HOST/neondb?sslmode=require`
   - `PYTHON_AI_URL` = `https://<your-render-service>.onrender.com`
4. Click **Redeploy** — the build automatically generates the PostgreSQL Prisma client and runs `prisma db push` against your Neon database.
