from typing import Optional, Tuple
import cv2
import numpy as np
from PIL import Image

from app.config import DEFAULT_SEGMENTATION_MODEL, IS_VERCEL
from app.services.face_service import (
    FaceAnalysis,
    analyze_face,
    apply_rigid_rotation,
    should_auto_align,
)
from app.services.image_io import (
    cm_to_pixels,
    encode_jpeg_with_dpi,
    encode_png_with_dpi,
    parse_hex_color,
    pil_to_rgb_array,
    rgb_array_to_pil,
    to_base64,
)
from app.services.segmentation_service import (
    composite_on_background,
    segment_person_alpha,
)


def _estimate_hair_top_y(
    rgb: np.ndarray,
    face: FaceAnalysis,
    segmentation_model: str,
) -> Optional[float]:
    """
    Locates the true crown/top of hair above the face bbox using a fast downscaled
    person segmentation pass, scanning upward from the eyebrows to avoid clipping tall hair.
    """
    if not face.face_detected or face.bbox is None:
        return None
    fx, fy, fw, fh = face.bbox
    if fy <= 2:
        return float(fy)

    h, w = rgb.shape[:2]
    max_dim = max(w, h)
    scale = 512.0 / max_dim if max_dim > 512 else 1.0
    if scale < 1.0:
        sw, sh = max(32, int(round(w * scale))), max(32, int(round(h * scale)))
        small_rgb = cv2.resize(rgb, (sw, sh), interpolation=cv2.INTER_AREA)
        small_bbox = (
            int(round(fx * scale)),
            int(round(fy * scale)),
            max(8, int(round(fw * scale))),
            max(8, int(round(fh * scale))),
        )
    else:
        small_rgb = rgb
        small_bbox = face.bbox
        sw, sh = w, h

    try:
        alpha, _ = segment_person_alpha(
            small_rgb, model_name=segmentation_model, face_bbox=small_bbox
        )
    except Exception:
        return None

    sfx, sfy, sfw, sfh = small_bbox
    x_left = max(0, int(sfx - sfw * 0.1))
    x_right = min(sw, int(sfx + sfw * 1.1))
    if x_right <= x_left or sfy <= 1:
        return None

    # Scan UPWARD from forehead (sfy) so stray upper-background noise never tricks hair_top_y
    band = alpha[:sfy, x_left:x_right] > 0.50
    row_cov = np.mean(band, axis=1)
    top_row = sfy
    gap = 0
    for r in range(sfy - 1, -1, -1):
        if row_cov[r] >= 0.12:
            top_row = r
            gap = 0
        else:
            gap += 1
            if gap >= 4:
                break

    detected_y = top_row / scale
    hair_above = fy - detected_y
    if 0.15 * fh <= hair_above <= 1.35 * fh:
        return float(detected_y)
    return None


def _compute_passport_crop(
    w: int,
    h: int,
    target_aspect: float,
    face: FaceAnalysis,
    manual_crop: Optional[dict[str, float]] = None,
    hair_top_y: Optional[float] = None,
) -> Tuple[int, int, int, int]:
    """
    Computes exact passport aspect-ratio crop box (x0, y0, crop_w, crop_h) showing
    full head with hair headroom, neck, collar, and both upper shoulders.
    If manual_crop {x, y, w, h} (normalized 0..1) is supplied, enforces exact aspect ratio safely.
    """
    if manual_crop is not None:
        mx = max(0.0, min(0.95, float(manual_crop.get("x", 0.0))))
        my = max(0.0, min(0.95, float(manual_crop.get("y", 0.0))))
        mw = max(0.1, min(1.0 - mx, float(manual_crop.get("w", 1.0))))
        mh = max(0.1, min(1.0 - my, float(manual_crop.get("h", 1.0))))
        cx = (mx + mw * 0.5) * w
        cy = (my + mh * 0.5) * h
        box_w = mw * w
        box_h = mh * h
        # Fit strictly inside operator's box while locking exact passport aspect ratio
        if box_w / max(1.0, box_h) > target_aspect:
            crop_h = box_h
            crop_w = crop_h * target_aspect
        else:
            crop_w = box_w
            crop_h = crop_w / target_aspect
        x0 = int(round(max(0.0, min(w - crop_w, cx - crop_w * 0.5))))
        y0 = int(round(max(0.0, min(h - crop_h, cy - crop_h * 0.5))))
        return x0, y0, max(16, int(round(crop_w))), max(16, int(round(crop_h)))

    if face.face_detected and face.bbox is not None:
        fx, fy, fw, fh = face.bbox
        chin_y = fy + fh
        crown_y = hair_top_y if hair_top_y is not None else max(0.0, fy - 0.60 * fh)
        head_total_h = max(fh * 1.45, chin_y - crown_y)

        eye_y = face.eye_midpoint[1] if face.eye_midpoint else (fy + fh * 0.34)
        face_cx = face.eye_midpoint[0] if face.eye_midpoint else (fx + fw * 0.5)
        eye_span = (
            abs(face.right_eye[0] - face.left_eye[0])
            if (face.left_eye and face.right_eye)
            else fw * 0.42
        )

        # Match studio passport framing: full head + hair headroom + neck + shoulders
        h_by_head = head_total_h / 0.54
        h_by_face = fh / 0.35
        h_by_eyes = (eye_span / 0.185) / target_aspect
        crop_h = max(h_by_head, h_by_face, h_by_eyes)
        crop_w = crop_h * target_aspect

        # Clamp if frame exceeds image boundaries while preserving exact aspect ratio
        if crop_w > w:
            crop_w = float(w)
            crop_h = crop_w / target_aspect
        if crop_h > h:
            crop_h = float(h)
            crop_w = crop_h * target_aspect

        # Leave ~7.5% breathing space above crown while placing eyes around ~40% down
        y0 = min(crown_y - crop_h * 0.075, eye_y - crop_h * 0.40)
        x0 = face_cx - crop_w * 0.5

        x0 = max(0.0, min(w - crop_w, x0))
        y0 = max(0.0, min(h - crop_h, y0))
        return int(round(x0)), int(round(y0)), max(16, int(round(crop_w))), max(16, int(round(crop_h)))

    # Fallback centered portrait crop if no face detected
    if w / max(1, h) > target_aspect:
        crop_h = float(h)
        crop_w = crop_h * target_aspect
    else:
        crop_w = float(w)
        crop_h = crop_w / target_aspect
    x0 = (w - crop_w) * 0.5
    y0 = (h - crop_h) * 0.35
    return int(round(x0)), int(round(y0)), max(16, int(round(crop_w))), max(16, int(round(crop_h)))


def _remove_background_shadows_original(rgb: np.ndarray, alpha: np.ndarray) -> np.ndarray:
    """
    Evens out unwanted studio wall shadows strictly in the background (1 - alpha),
    keeping the person's face, skin, and clothing 100% untouched.
    """
    bg_mask = alpha < 0.25
    if np.sum(bg_mask) < 50:
        return rgb

    lab = cv2.cvtColor(rgb, cv2.COLOR_RGB2LAB).astype(np.float32)
    L = lab[:, :, 0]
    bg_vals = L[bg_mask]
    # Target uniform background luminance at 78th percentile (lit studio wall, removing dark shadow dip)
    target_L = float(np.percentile(bg_vals, 78))

    # Estimate smooth low-frequency illumination field across image using dilated/blurred background
    bg_filled = np.where(bg_mask, L, target_L)
    k = max(31, (min(rgb.shape[:2]) // 8) | 1)
    illum = cv2.GaussianBlur(bg_filled, (k, k), 0)
    illum = np.maximum(illum, 25.0)

    # Gently lift shadowed regions toward target_L (conservative 65% strength so studio backdrop looks real)
    corrected_L = L + 0.65 * (target_L - illum)
    corrected_L = np.clip(corrected_L, 0, 255)

    bg_weight = (1.0 - alpha)
    lab[:, :, 0] = bg_weight * corrected_L + (1.0 - bg_weight) * L
    out = cv2.cvtColor(lab.astype(np.uint8), cv2.COLOR_LAB2RGB)
    return out


def _identity_preserving_enhance(
    rgb: np.ndarray,
    face_bbox: Optional[Tuple[int, int, int, int]],
    brightness: float = 0.0,
    contrast: float = 0.0,
    sharpness: float = 0.25,
) -> np.ndarray:
    """
    Enhances exposure, clarity, and sharpness WITHOUT changing skin hue/tone,
    WITHOUT beauty smoothing, and WITHOUT altering facial identity.
    """
    lab = cv2.cvtColor(rgb, cv2.COLOR_RGB2LAB).astype(np.float32)
    L = lab[:, :, 0]

    # Auto-exposure check strictly on luminance channel
    if face_bbox is not None:
        fx, fy, fw, fh = face_bbox
        fx0, fy0 = max(0, fx), max(0, fy)
        fx1, fy1 = min(rgb.shape[1], fx + fw), min(rgb.shape[0], fy + fh)
        sample = L[fy0:fy1, fx0:fx1] if (fx1 > fx0 and fy1 > fy0) else L
    else:
        sample = L

    median_l = float(np.median(sample))
    # Very conservative exposure nudge only if severely dark (<105) or hot (>195)
    if median_l < 108:
        gamma = max(0.78, median_l / 120.0)
        L = 255.0 * np.power(np.clip(L / 255.0, 0.0, 1.0), gamma)
    elif median_l > 196:
        gamma = min(1.22, median_l / 172.0)
        L = 255.0 * np.power(np.clip(L / 255.0, 0.0, 1.0), gamma)

    # Gentle local tonal clarity via CLAHE blended conservatively (only 18% on L, zero hue/skin-tone change)
    clahe = cv2.createCLAHE(clipLimit=1.4, tileGridSize=(8, 8))
    L_clahe = clahe.apply(np.clip(L, 0, 255).astype(np.uint8)).astype(np.float32)
    L = 0.84 * L + 0.16 * L_clahe

    # Apply manual brightness (-50..+50) and contrast (-50..+50) cleanly on L channel
    if abs(brightness) > 0.01:
        L = L + (brightness * 1.1)
    if abs(contrast) > 0.01:
        factor = 1.0 + (contrast / 100.0)
        L = (L - 127.5) * factor + 127.5

    lab[:, :, 0] = np.clip(L, 0, 255)
    enhanced = cv2.cvtColor(lab.astype(np.uint8), cv2.COLOR_LAB2RGB)

    # Natural crisp sharpness via subtle Unsharp Mask (preserves pores & real skin texture!)
    if sharpness > 0.01:
        amount = min(0.75, max(0.0, sharpness))
        blurred = cv2.GaussianBlur(enhanced, (0, 0), sigmaX=1.0)
        sharpened = cv2.addWeighted(enhanced, 1.0 + amount, blurred, -amount, 0)
        return sharpened

    return enhanced


def process_passport_photo(
    pil_img: Image.Image,
    mode: str = "original",
    width_cm: float = 3.05,
    height_cm: float = 4.05,
    dpi: int = 200,
    bg_color: str = "#FFFFFF",
    auto_align: bool = True,
    manual_rotation_deg: float = 0.0,
    manual_crop: Optional[dict[str, float]] = None,
    brightness: float = 0.0,
    contrast: float = 0.0,
    sharpness: float = 0.25,
    quality: int = 95,
    segmentation_model: str = DEFAULT_SEGMENTATION_MODEL,
) -> dict:
    rgb = pil_to_rgb_array(pil_img)

    # Step 1: Detect face & landmarks on original frame
    face = analyze_face(rgb)
    alignment_applied = False

    # Step 2: Conservative rigid alignment (ONLY rigid rotation, zero geometry warping)
    total_rot = float(manual_rotation_deg)
    if auto_align and should_auto_align(face) and abs(manual_rotation_deg) < 0.1:
        total_rot = face.tilt_degrees
        alignment_applied = True
    elif abs(manual_rotation_deg) >= 0.1:
        alignment_applied = True

    if abs(total_rot) >= 0.15:
        rgb = apply_rigid_rotation(rgb, total_rot, center=face.eye_midpoint)
        # Re-analyze face after rigid rotation for accurate rotated bbox
        face_after = analyze_face(rgb)
        if face_after.face_detected:
            face = face_after

    # Step 3: Crop to exact passport aspect ratio (or operator manual crop)
    h, w = rgb.shape[:2]
    target_aspect = width_cm / height_cm
    hair_top_y = None if manual_crop is not None else _estimate_hair_top_y(rgb, face, segmentation_model)
    x0, y0, cw, ch = _compute_passport_crop(
        w, h, target_aspect, face, manual_crop, hair_top_y=hair_top_y
    )
    cropped_rgb = rgb[y0 : y0 + ch, x0 : x0 + cw]

    # Translate face bbox into cropped coordinate space
    cropped_face_bbox = None
    if face.bbox is not None:
        fx, fy, fw, fh = face.bbox
        cropped_face_bbox = (fx - x0, fy - y0, fw, fh)

    # Step 4: Background segmentation & shadow removal
    seg_engine = "none"
    if mode == "white":
        alpha, seg_engine = segment_person_alpha(
            cropped_rgb, model_name=segmentation_model, face_bbox=cropped_face_bbox
        )
        # Lighting enhancement BEFORE final white composite keeps #FFFFFF pure!
        enhanced_person = _identity_preserving_enhance(
            cropped_rgb, cropped_face_bbox, brightness=brightness, contrast=contrast, sharpness=sharpness
        )
        # Keep original cropped_rgb backdrop color estimate via raw cropped_rgb when composite runs:
        target_bg = parse_hex_color(bg_color or "#FFFFFF")
        processed_full = composite_on_background(enhanced_person, alpha, target_bg)
    else:
        # Original background mode: remove background shadows gently + identity-preserving enhancement
        alpha, seg_engine = segment_person_alpha(
            cropped_rgb, model_name=segmentation_model, face_bbox=cropped_face_bbox
        )
        shadow_cleaned = _remove_background_shadows_original(cropped_rgb, alpha)
        processed_full = _identity_preserving_enhance(
            shadow_cleaned, cropped_face_bbox, brightness=brightness, contrast=contrast, sharpness=sharpness
        )

    # Step 5: Exact passport output sizing & DPI metadata
    px_w, px_h = cm_to_pixels(width_cm, height_cm, dpi)
    full_pil = rgb_array_to_pil(processed_full)

    # High-res master (at least 600 DPI or original crop size) for crystal-clear print sheets / preview zoom
    preview_h = max(px_h, min(957, full_pil.height))
    preview_w = max(px_w, round(preview_h * target_aspect))
    preview_pil = full_pil.resize((preview_w, preview_h), Image.Resampling.LANCZOS)

    print_pil = full_pil.resize((px_w, px_h), Image.Resampling.LANCZOS)

    full_res_pil = full_pil
    if IS_VERCEL and full_pil.height > 1500:
        scale_w = max(px_w, round(1500 * target_aspect))
        full_res_pil = full_pil.resize((scale_w, 1500), Image.Resampling.LANCZOS)

    jpeg_bytes = encode_jpeg_with_dpi(print_pil, dpi=dpi, quality=quality)
    png_bytes = encode_png_with_dpi(print_pil, dpi=dpi)
    full_res_bytes = encode_png_with_dpi(full_res_pil, dpi=max(300, dpi))
    preview_bytes = encode_jpeg_with_dpi(preview_pil, dpi=dpi, quality=95)

    return {
        "success": True,
        "mode": mode,
        "face_detected": face.face_detected,
        "face_count": face.face_count,
        "tilt_degrees": face.tilt_degrees,
        "alignment_applied": alignment_applied,
        "retake_recommended": face.retake_recommended,
        "warning_message": face.warning_message,
        "width_cm": width_cm,
        "height_cm": height_cm,
        "dpi": dpi,
        "pixel_width": px_w,
        "pixel_height": px_h,
        "crop_box_norm": {
            "x": round(x0 / max(1, w), 4),
            "y": round(y0 / max(1, h), 4),
            "w": round(cw / max(1, w), 4),
            "h": round(ch / max(1, h), 4),
        },
        "segmentation_engine": f"{face.engine} + {seg_engine}",
        "jpeg_base64": to_base64(jpeg_bytes),
        "png_base64": to_base64(png_bytes),
        "full_res_png_base64": to_base64(full_res_bytes),
        "preview_base64": to_base64(preview_bytes),
    }
