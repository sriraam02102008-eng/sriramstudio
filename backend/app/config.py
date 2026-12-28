from pathlib import Path
import os

BACKEND_ROOT = Path(__file__).resolve().parent.parent
PROJECT_ROOT = BACKEND_ROOT.parent
MODELS_DIR = BACKEND_ROOT / "models"
MODELS_DIR.mkdir(parents=True, exist_ok=True)

U2NET_DIR = MODELS_DIR / "u2net"
U2NET_DIR.mkdir(parents=True, exist_ok=True)
os.environ.setdefault("U2NET_HOME", str(U2NET_DIR))

FACE_LANDMARKER_PATH = MODELS_DIR / "face_landmarker.task"
FACE_LANDMARKER_URL = (
    "https://storage.googleapis.com/mediapipe-models/face_landmarker/"
    "face_landmarker/float16/1/face_landmarker.task"
)

MAX_UPLOAD_BYTES = 25 * 1024 * 1024  # 25 MB
ALLOWED_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
ALLOWED_MIME_TYPES = {"image/jpeg", "image/png", "image/webp"}

DEFAULT_PASSPORT_WIDTH_CM = 3.05
DEFAULT_PASSPORT_HEIGHT_CM = 4.05
DEFAULT_PASSPORT_DPI = 200
DEFAULT_SEGMENTATION_MODEL = "u2net_human_seg"
MAX_SAFE_AUTO_TILT_DEG = 10.0
MIN_ALIGN_TILT_DEG = 1.2
