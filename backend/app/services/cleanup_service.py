import cv2
import numpy as np
from PIL import Image

from app.config import IS_VERCEL
from app.services.image_io import (
    encode_jpeg_with_dpi,
    encode_png_with_dpi,
    pil_to_rgb_array,
    rgb_array_to_pil,
    to_base64,
)


def _remove_scratches_and_dust(rgb: np.ndarray, strength: float) -> np.ndarray:
    """
    Detects fine bright dust specks and thin dark scratches via morphological top-hat/black-hat
    and inpaints ONLY isolated impulse defects cleanly.
    """
    if strength <= 0.05:
        return rgb

    gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
    tophat = cv2.morphologyEx(gray, cv2.MORPH_TOPHAT, kernel)
    blackhat = cv2.morphologyEx(gray, cv2.MORPH_BLACKHAT, kernel)

    thresh = max(18, int(48 - strength * 24))
    mask = ((tophat > thresh) | (blackhat > thresh)).astype(np.uint8) * 255

    # Keep only small isolated dust/thin scratch components (never large photo textures or faces)
    num_labels, labels, stats, _ = cv2.connectedComponentsWithStats(mask, connectivity=8)
    clean_mask = np.zeros_like(mask)
    max_area = max(35, int(rgb.shape[0] * rgb.shape[1] * 0.0005))
    for i in range(1, num_labels):
        area = stats[i, cv2.CC_STAT_AREA]
        bw = stats[i, cv2.CC_STAT_WIDTH]
        bh = stats[i, cv2.CC_STAT_HEIGHT]
        # Thin scratches or tiny dust dots
        aspect = max(bw, bh) / max(1, min(bw, bh))
        if area <= max_area and (area <= 40 or aspect >= 3.0):
            clean_mask[labels == i] = 255

    if np.count_nonzero(clean_mask) == 0:
        return rgb

    bgr = cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR)
    restored = cv2.inpaint(bgr, clean_mask, inpaintRadius=2, flags=cv2.INPAINT_TELEA)
    return cv2.cvtColor(restored, cv2.COLOR_BGR2RGB)


def _restore_color_and_contrast(rgb: np.ndarray, strength: float) -> np.ndarray:
    """
    Fixes yellowing/fading in old prints using conservative percentile stretch + LAB tone balance.
    """
    if strength <= 0.05:
        return rgb

    out = rgb.astype(np.float32)
    balanced = np.zeros_like(out)
    for c in range(3):
        ch = out[:, :, c]
        lo = np.percentile(ch, 1.0)
        hi = np.percentile(ch, 99.0)
        if hi - lo > 12.0:
            stretched = (ch - lo) * (255.0 / (hi - lo))
            balanced[:, :, c] = np.clip(stretched, 0, 255)
        else:
            balanced[:, :, c] = ch

    blend = min(0.85, max(0.0, strength))
    mixed = (1.0 - blend) * out + blend * balanced
    return np.clip(mixed, 0, 255).astype(np.uint8)


def cleanup_old_photo(
    pil_img: Image.Image,
    scratch_removal: float = 0.65,
    denoise_strength: float = 0.45,
    color_correction: float = 0.60,
    deblur_strength: float = 0.50,
    brightness: float = 0.0,
    contrast: float = 0.0,
) -> dict:
    rgb = pil_to_rgb_array(pil_img)
    h, w = rgb.shape[:2]
    operations: list[str] = []

    work = rgb.copy()

    # 1. Scratch & dust removal
    if scratch_removal > 0.05:
        work = _remove_scratches_and_dust(work, scratch_removal)
        operations.append("scratch_and_dust_removal")

    # 2. Noise reduction (edge-preserving NLM)
    if denoise_strength > 0.05:
        h_val = max(2.0, min(11.0, denoise_strength * 9.0))
        bgr = cv2.cvtColor(work, cv2.COLOR_RGB2BGR)
        denoised = cv2.fastNlMeansDenoisingColored(
            bgr, None, h=h_val, hColor=h_val * 0.8, templateWindowSize=7, searchWindowSize=21
        )
        work = cv2.cvtColor(denoised, cv2.COLOR_BGR2RGB)
        operations.append("noise_reduction")

    # 3. Color correction & faded print restoration
    if color_correction > 0.05:
        work = _restore_color_and_contrast(work, color_correction)
        operations.append("color_restoration")

    # 4. Blur reduction & detail recovery
    if deblur_strength > 0.05:
        amount = min(1.2, deblur_strength * 1.1)
        blur1 = cv2.GaussianBlur(work, (0, 0), sigmaX=1.1)
        blur2 = cv2.GaussianBlur(work, (0, 0), sigmaX=2.4)
        detail = work.astype(np.float32) - blur1.astype(np.float32)
        local_contrast = blur1.astype(np.float32) - blur2.astype(np.float32)
        sharpened = work.astype(np.float32) + amount * detail + (amount * 0.35) * local_contrast
        work = np.clip(sharpened, 0, 255).astype(np.uint8)
        operations.append("blur_reduction_and_clarity")

    # 5. Manual brightness & contrast adjustments
    if abs(brightness) > 0.01 or abs(contrast) > 0.01:
        lab = cv2.cvtColor(work, cv2.COLOR_RGB2LAB).astype(np.float32)
        L = lab[:, :, 0]
        if abs(brightness) > 0.01:
            L = L + brightness * 1.1
        if abs(contrast) > 0.01:
            L = (L - 127.5) * (1.0 + contrast / 100.0) + 127.5
        lab[:, :, 0] = np.clip(L, 0, 255)
        work = cv2.cvtColor(lab.astype(np.uint8), cv2.COLOR_LAB2RGB)
        operations.append("manual_tone_adjustment")

    out_pil = rgb_array_to_pil(work)
    if IS_VERCEL and max(out_pil.width, out_pil.height) > 1350:
        scale = 1350 / max(out_pil.width, out_pil.height)
        out_pil = out_pil.resize(
            (max(1, round(out_pil.width * scale)), max(1, round(out_pil.height * scale))),
            Image.Resampling.LANCZOS,
        )
    jpeg_bytes = encode_jpeg_with_dpi(out_pil, dpi=300, quality=96)
    png_bytes = encode_png_with_dpi(out_pil, dpi=300)

    return {
        "success": True,
        "width": w,
        "height": h,
        "operations_applied": operations,
        "jpeg_base64": to_base64(jpeg_bytes),
        "png_base64": to_base64(png_bytes),
    }
