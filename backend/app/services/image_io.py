import base64
import io
import math
from typing import Tuple

import numpy as np
from PIL import Image, ImageOps

from app.config import MAX_UPLOAD_BYTES


class ImageValidationError(ValueError):
    """Raised when an uploaded image fails security or format checks."""


def validate_and_decode_image(raw_bytes: bytes, content_type: str | None = None) -> Image.Image:
    if not raw_bytes:
        raise ImageValidationError("Uploaded file is empty.")
    if len(raw_bytes) > MAX_UPLOAD_BYTES:
        raise ImageValidationError(
            f"Image exceeds maximum allowed size of {MAX_UPLOAD_BYTES // (1024 * 1024)} MB."
        )

    try:
        probe = Image.open(io.BytesIO(raw_bytes))
        probe.verify()
    except Exception as exc:
        raise ImageValidationError(
            "Invalid or corrupted image file. Please upload JPG, JPEG, PNG, or WEBP."
        ) from exc

    img = Image.open(io.BytesIO(raw_bytes))
    fmt = (img.format or "").upper()
    if fmt not in {"JPEG", "JPG", "PNG", "WEBP"}:
        raise ImageValidationError(
            f"Unsupported image format '{fmt}'. Allowed formats: JPG, JPEG, PNG, WEBP."
        )

    # Correct camera smartphone EXIF orientation cleanly without losing pixels
    img = ImageOps.exif_transpose(img)
    if img.mode not in ("RGB", "RGBA"):
        img = img.convert("RGB")
    elif img.mode == "RGBA":
        # Composite transparent input onto neutral white before processing
        bg = Image.new("RGB", img.size, (255, 255, 255))
        bg.paste(img, mask=img.split()[3])
        img = bg
    return img


def cm_to_pixels(width_cm: float, height_cm: float, dpi: int) -> Tuple[int, int]:
    px_w = max(16, round((width_cm / 2.54) * dpi))
    px_h = max(16, round((height_cm / 2.54) * dpi))
    return px_w, px_h


def pil_to_rgb_array(img: Image.Image) -> np.ndarray:
    return np.asarray(img.convert("RGB"), dtype=np.uint8)


def rgb_array_to_pil(arr: np.ndarray) -> Image.Image:
    clipped = np.clip(arr, 0, 255).astype(np.uint8)
    return Image.fromarray(clipped, mode="RGB")


def encode_jpeg_with_dpi(img: Image.Image, dpi: int, quality: int = 95) -> bytes:
    buf = io.BytesIO()
    rgb = img.convert("RGB")
    rgb.save(
        buf,
        format="JPEG",
        quality=max(60, min(100, quality)),
        subsampling=0,
        optimize=True,
        dpi=(dpi, dpi),
    )
    return buf.getvalue()


def encode_png_with_dpi(img: Image.Image, dpi: int) -> bytes:
    buf = io.BytesIO()
    rgb = img.convert("RGB")
    rgb.save(buf, format="PNG", dpi=(dpi, dpi), optimize=True)
    return buf.getvalue()


def to_base64(data: bytes) -> str:
    return base64.b64encode(data).decode("ascii")


def parse_hex_color(hex_color: str) -> Tuple[int, int, int]:
    cleaned = (hex_color or "#FFFFFF").strip().lstrip("#")
    if len(cleaned) == 3:
        cleaned = "".join(c * 2 for c in cleaned)
    if len(cleaned) != 6:
        return (255, 255, 255)
    try:
        return (int(cleaned[0:2], 16), int(cleaned[2:4], 16), int(cleaned[4:6], 16))
    except ValueError:
        return (255, 255, 255)
