from pathlib import Path
import os

BACKEND_ROOT = Path(__file__).resolve().parent.parent
PROJECT_ROOT = BACKEND_ROOT.parent
IS_VERCEL = bool(os.getenv("VERCEL") or os.getenv("VERCEL_ENV"))

_env_models = os.getenv("MODELS_DIR", "").strip()
MODELS_DIR = (
    Path(_env_models)
    if _env_models
    else (Path("/tmp/sriraam-models") if IS_VERCEL else (BACKEND_ROOT / "models"))
)
MODELS_DIR.mkdir(parents=True, exist_ok=True)

_env_u2net = os.getenv("U2NET_HOME", "").strip()
U2NET_DIR = Path(_env_u2net) if _env_u2net else (MODELS_DIR / "u2net")
U2NET_DIR.mkdir(parents=True, exist_ok=True)
os.environ.setdefault("U2NET_HOME", str(U2NET_DIR))

FACE_LANDMARKER_PATH = MODELS_DIR / "face_landmarker.task"
FACE_LANDMARKER_URL = (
    "https://storage.googleapis.com/mediapipe-models/face_landmarker/"
    "face_landmarker/float16/1/face_landmarker.task"
)


def is_u2net_model_cached(model_name: str = "u2net_human_seg") -> bool:
    candidates = [
        U2NET_DIR / f"{model_name}.onnx",
        U2NET_DIR / "models" / model_name / f"{model_name}.onnx",
    ]
    return any(p.exists() and p.stat().st_size > 1_000_000 for p in candidates)


VERCEL_PREVIEW_ORIGIN_REGEX = r"^https://sriramstudio(?:-[a-z0-9-]+)?\.vercel\.app$"


def get_allowed_origins() -> list[str]:
    defaults = [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "https://sriramstudio.vercel.app",
        "https://sriramstudio-sri-9a19.vercel.app",
    ]
    raw = os.getenv("ALLOWED_ORIGINS", "") or os.getenv("FRONTEND_URL", "")
    extra = [item.strip().rstrip("/") for item in raw.split(",") if item.strip()]
    merged: list[str] = []
    for origin in defaults + extra:
        if origin not in merged:
            merged.append(origin)
    return merged


MAX_UPLOAD_BYTES = 25 * 1024 * 1024  # 25 MB
ALLOWED_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
ALLOWED_MIME_TYPES = {"image/jpeg", "image/png", "image/webp"}

DEFAULT_PASSPORT_WIDTH_CM = 3.05
DEFAULT_PASSPORT_HEIGHT_CM = 4.05
DEFAULT_PASSPORT_DPI = 200
DEFAULT_SEGMENTATION_MODEL = "u2net_human_seg"
MAX_SAFE_AUTO_TILT_DEG = 10.0
MIN_ALIGN_TILT_DEG = 1.2
