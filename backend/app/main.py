from contextlib import asynccontextmanager
import importlib.metadata
import importlib.util
import json
import logging
import os
import threading
from typing import Optional

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from app.config import (
    DEFAULT_PASSPORT_DPI,
    DEFAULT_PASSPORT_HEIGHT_CM,
    DEFAULT_PASSPORT_WIDTH_CM,
    DEFAULT_SEGMENTATION_MODEL,
    FACE_LANDMARKER_PATH,
    U2NET_DIR,
    VERCEL_PREVIEW_ORIGIN_REGEX,
    get_allowed_origins,
    is_u2net_model_cached,
)
from app.schemas import (
    CleanupProcessResponse,
    HealthResponse,
    ModelStatus,
    PassportProcessResponse,
    SheetGenerateResponse,
)

logging.basicConfig(
    level=os.getenv("LOG_LEVEL", "INFO").upper(),
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("sriraam.ai")

_LOAD_LOCK = threading.Lock()
_SERVICES: dict[str, object] = {}
_WARMUP_ERROR: Optional[str] = None


def _load_services() -> dict[str, object]:
    """Lazily load heavy OpenCV, MediaPipe, rembg, and ReportLab modules cleanly after TCP listen."""
    global _WARMUP_ERROR
    if _SERVICES:
        return _SERVICES
    with _LOAD_LOCK:
        if _SERVICES:
            return _SERVICES
        try:
            from app.services.cleanup_service import cleanup_old_photo
            from app.services.face_service import ensure_landmarker_model
            from app.services.image_io import ImageValidationError, validate_and_decode_image
            from app.services.passport_service import process_passport_photo
            from app.services.segmentation_service import get_rembg_session
            from app.services.sheet_service import generate_passport_sheet

            ensure_landmarker_model()
            try:
                get_rembg_session(DEFAULT_SEGMENTATION_MODEL)
            except Exception as exc:
                logger.warning("Preloading %s deferred: %s", DEFAULT_SEGMENTATION_MODEL, exc)

            _SERVICES.update(
                {
                    "cleanup_old_photo": cleanup_old_photo,
                    "ImageValidationError": ImageValidationError,
                    "validate_and_decode_image": validate_and_decode_image,
                    "process_passport_photo": process_passport_photo,
                    "generate_passport_sheet": generate_passport_sheet,
                }
            )
            _WARMUP_ERROR = None
            logger.info("AI pipeline modules warmed successfully")
        except Exception as exc:
            _WARMUP_ERROR = f"AI module initialization failed: {exc}"
            logger.exception("AI pipeline warmup failed")
            raise
    return _SERVICES


def _background_warmup() -> None:
    try:
        _load_services()
    except Exception:
        pass


@asynccontextmanager
async def lifespan(_app: FastAPI):
    logger.info(
        "Starting SRIRAAM STUDIO AI Engine (u2net_dir=%s, u2net_cached=%s, face_landmarker=%s, cors_origins=%s)",
        U2NET_DIR,
        is_u2net_model_cached(DEFAULT_SEGMENTATION_MODEL),
        FACE_LANDMARKER_PATH.exists(),
        get_allowed_origins(),
    )
    threading.Thread(target=_background_warmup, daemon=True).start()
    yield
    logger.info("Shutting down SRIRAAM STUDIO AI Engine")


app = FastAPI(title="SRIRAAM STUDIO AI Engine", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=get_allowed_origins(),
    allow_origin_regex=VERCEL_PREVIEW_ORIGIN_REGEX,
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


def _pkg_version(*dist_names: str) -> Optional[str]:
    for name in dist_names:
        try:
            return importlib.metadata.version(name)
        except importlib.metadata.PackageNotFoundError:
            continue
    return None


@app.get("/")
def root_info():
    return {
        "service": "SRIRAAM STUDIO AI Engine",
        "status": "online",
        "health": "/api/health",
    }


@app.get("/health", response_model=HealthResponse)
@app.get("/api/health", response_model=HealthResponse)
def health_check():
    notes: list[str] = []

    cv_ok = importlib.util.find_spec("cv2") is not None
    cv_ver = (
        _pkg_version("opencv-contrib-python", "opencv-contrib-python-headless", "opencv-python-headless")
        if cv_ok
        else None
    )
    if not cv_ok:
        notes.append("OpenCV (cv2) is missing.")

    mp_ok = importlib.util.find_spec("mediapipe") is not None
    mp_ver = _pkg_version("mediapipe") if mp_ok else None
    if not mp_ok:
        notes.append("MediaPipe is not installed; falling back to OpenCV Haar detection.")

    rembg_ok = importlib.util.find_spec("rembg") is not None
    if not rembg_ok:
        notes.append("rembg is missing.")

    ort_ok = importlib.util.find_spec("onnxruntime") is not None
    if not ort_ok:
        notes.append("ONNX Runtime is not installed.")

    pil_ok = importlib.util.find_spec("PIL") is not None
    if not pil_ok:
        notes.append("Pillow is missing.")

    rl_ok = importlib.util.find_spec("reportlab") is not None
    if not rl_ok:
        notes.append("ReportLab is missing; PDF export requires reportlab.")

    fl_ok = FACE_LANDMARKER_PATH.exists()
    if mp_ok and not fl_ok:
        notes.append("MediaPipe face_landmarker.task not yet downloaded (downloads automatically on first face pass).")

    seg_cached = is_u2net_model_cached(DEFAULT_SEGMENTATION_MODEL)
    if rembg_ok and not seg_cached:
        notes.append(f"Segmentation model {DEFAULT_SEGMENTATION_MODEL}.onnx not yet cached.")

    if _WARMUP_ERROR:
        notes.append(_WARMUP_ERROR)

    status = "ok" if (cv_ok and pil_ok and rembg_ok and ort_ok and not _WARMUP_ERROR) else "degraded"

    return HealthResponse(
        status=status,
        service="SRIRAAM STUDIO AI Engine",
        models=ModelStatus(
            opencv=cv_ok,
            opencv_version=cv_ver,
            mediapipe=mp_ok,
            mediapipe_version=mp_ver,
            face_landmarker_model=fl_ok,
            rembg=rembg_ok,
            onnxruntime=ort_ok,
            u2net_human_seg_cached=seg_cached,
            pillow=pil_ok,
            reportlab=rl_ok,
        ),
        notes=notes,
    )


@app.post("/ai/passport-process", response_model=PassportProcessResponse)
async def ai_passport_process(
    file: UploadFile = File(...),
    mode: str = Form("original"),
    width_cm: float = Form(DEFAULT_PASSPORT_WIDTH_CM),
    height_cm: float = Form(DEFAULT_PASSPORT_HEIGHT_CM),
    dpi: int = Form(DEFAULT_PASSPORT_DPI),
    bg_color: str = Form("#FFFFFF"),
    auto_align: bool = Form(True),
    manual_rotation_deg: float = Form(0.0),
    manual_crop_json: Optional[str] = Form(None),
    brightness: float = Form(0.0),
    contrast: float = Form(0.0),
    sharpness: float = Form(0.25),
    quality: int = Form(95),
    segmentation_model: str = Form(DEFAULT_SEGMENTATION_MODEL),
):
    if mode not in ("original", "white"):
        raise HTTPException(status_code=400, detail="mode must be 'original' or 'white'.")
    if not (1.0 <= width_cm <= 15.0 and 1.0 <= height_cm <= 20.0):
        raise HTTPException(status_code=400, detail="Invalid passport physical dimensions.")
    if not (100 <= dpi <= 600):
        raise HTTPException(status_code=400, detail="DPI must be between 100 and 600.")

    manual_crop = None
    if manual_crop_json:
        try:
            parsed = json.loads(manual_crop_json)
            if isinstance(parsed, dict):
                manual_crop = parsed
        except json.JSONDecodeError as exc:
            raise HTTPException(status_code=400, detail="Invalid manual_crop_json format.") from exc

    raw = await file.read()
    services = _load_services()
    ImageValidationError = services["ImageValidationError"]
    validate_and_decode_image = services["validate_and_decode_image"]
    process_passport_photo = services["process_passport_photo"]

    try:
        pil_img = validate_and_decode_image(raw, file.content_type)
        result = process_passport_photo(
            pil_img=pil_img,
            mode=mode,
            width_cm=width_cm,
            height_cm=height_cm,
            dpi=dpi,
            bg_color=bg_color,
            auto_align=auto_align,
            manual_rotation_deg=manual_rotation_deg,
            manual_crop=manual_crop,
            brightness=brightness,
            contrast=contrast,
            sharpness=sharpness,
            quality=quality,
            segmentation_model=segmentation_model,
        )
        logger.info(
            "Processed passport photo mode=%s size=%sx%s dpi=%s face_detected=%s",
            mode,
            result.get("pixel_width"),
            result.get("pixel_height"),
            dpi,
            result.get("face_detected"),
        )
        return PassportProcessResponse(**result)
    except ImageValidationError as exc:
        logger.warning("Passport validation error: %s", exc)
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Passport processing failed")
        raise HTTPException(status_code=500, detail=f"AI processing failed: {exc}") from exc


@app.post("/ai/multiple-sheet", response_model=SheetGenerateResponse)
async def ai_multiple_sheet(
    file: UploadFile = File(...),
    copies: int = Form(8),
    paper_size: str = Form("4x6"),
    photo_w_cm: float = Form(DEFAULT_PASSPORT_WIDTH_CM),
    photo_h_cm: float = Form(DEFAULT_PASSPORT_HEIGHT_CM),
    spacing_mm: float = Form(3.0),
    margin_mm: float = Form(4.0),
    sheet_dpi: int = Form(300),
    cut_guides: bool = Form(True),
):
    raw = await file.read()
    services = _load_services()
    ImageValidationError = services["ImageValidationError"]
    validate_and_decode_image = services["validate_and_decode_image"]
    generate_passport_sheet = services["generate_passport_sheet"]

    try:
        pil_img = validate_and_decode_image(raw, file.content_type)
        result = generate_passport_sheet(
            photo_img=pil_img,
            copies=copies,
            paper_size=paper_size,
            photo_w_cm=photo_w_cm,
            photo_h_cm=photo_h_cm,
            spacing_mm=spacing_mm,
            margin_mm=margin_mm,
            sheet_dpi=sheet_dpi,
            cut_guides=cut_guides,
        )
        logger.info(
            "Generated passport print sheet paper=%s copies=%s pages=%s",
            paper_size,
            copies,
            result.get("pages_count"),
        )
        return SheetGenerateResponse(**result)
    except (ImageValidationError, ValueError) as exc:
        logger.warning("Sheet generation validation error: %s", exc)
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Sheet generation failed")
        raise HTTPException(status_code=500, detail=f"Sheet generation failed: {exc}") from exc


@app.post("/ai/photo-cleanup", response_model=CleanupProcessResponse)
async def ai_photo_cleanup(
    file: UploadFile = File(...),
    scratch_removal: float = Form(0.65),
    denoise_strength: float = Form(0.45),
    color_correction: float = Form(0.60),
    deblur_strength: float = Form(0.50),
    brightness: float = Form(0.0),
    contrast: float = Form(0.0),
):
    raw = await file.read()
    services = _load_services()
    ImageValidationError = services["ImageValidationError"]
    validate_and_decode_image = services["validate_and_decode_image"]
    cleanup_old_photo = services["cleanup_old_photo"]

    try:
        pil_img = validate_and_decode_image(raw, file.content_type)
        result = cleanup_old_photo(
            pil_img=pil_img,
            scratch_removal=scratch_removal,
            denoise_strength=denoise_strength,
            color_correction=color_correction,
            deblur_strength=deblur_strength,
            brightness=brightness,
            contrast=contrast,
        )
        logger.info("Completed photo cleanup size=%sx%s", result.get("width"), result.get("height"))
        return CleanupProcessResponse(**result)
    except ImageValidationError as exc:
        logger.warning("Photo cleanup validation error: %s", exc)
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Photo cleanup failed")
        raise HTTPException(status_code=500, detail=f"Photo cleanup failed: {exc}") from exc
