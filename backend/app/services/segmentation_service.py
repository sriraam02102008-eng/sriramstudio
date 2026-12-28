from typing import Optional, Tuple
import cv2
import numpy as np
from PIL import Image

from app.config import DEFAULT_SEGMENTATION_MODEL, U2NET_DIR

try:
    from rembg import new_session, remove
    REMBG_AVAILABLE = True
except Exception:
    new_session = None
    remove = None
    REMBG_AVAILABLE = False

_SESSIONS: dict[str, object] = {}


def is_model_cached(model_name: str = DEFAULT_SEGMENTATION_MODEL) -> bool:
    candidates = [
        U2NET_DIR / f"{model_name}.onnx",
        U2NET_DIR / "models" / model_name / f"{model_name}.onnx",
    ]
    return any(p.exists() and p.stat().st_size > 1_000_000 for p in candidates)


def get_rembg_session(model_name: str = DEFAULT_SEGMENTATION_MODEL):
    if not REMBG_AVAILABLE or new_session is None:
        raise RuntimeError(
            "rembg is not installed. Run `pip install rembg onnxruntime` in backend/.venv."
        )
    if model_name not in _SESSIONS:
        sess_opts = None
        try:
            import onnxruntime as ort

            sess_opts = ort.SessionOptions()
            sess_opts.enable_cpu_mem_arena = False
            sess_opts.intra_op_num_threads = 1
        except Exception:
            sess_opts = None
        _SESSIONS[model_name] = (
            new_session(model_name, sess_opts=sess_opts)
            if sess_opts is not None
            else new_session(model_name)
        )
    return _SESSIONS[model_name]


def _estimate_border_bg_color(rgb: np.ndarray, alpha: np.ndarray) -> Optional[np.ndarray]:
    """Estimate dominant studio backdrop RGB from confident background border pixels."""
    h, w = alpha.shape
    border = np.zeros((h, w), dtype=bool)
    border[: max(4, h // 8), :] = True
    border[:, : max(4, w // 10)] = True
    border[:, -max(4, w // 10) :] = True
    bg_mask = border & (alpha < 0.12)
    if np.sum(bg_mask) < 40:
        bg_mask = alpha < 0.10
    if np.sum(bg_mask) < 20:
        return None
    return np.median(rgb[bg_mask], axis=0).astype(np.float32)


def _protect_person_interior(
    alpha: np.ndarray,
    rgb: np.ndarray,
    face_bbox: Optional[Tuple[int, int, int, int]],
    bg_color_est: Optional[np.ndarray],
) -> np.ndarray:
    """
    Prevent white patches on face/skin/light-colored clothing while keeping enclosed
    background gaps (e.g., between neck and braided hair) cleanly cut out.
    """
    h, w = alpha.shape
    refined = alpha.copy()

    # Fill ONLY tiny enclosed speckles inside clothing/face, NOT true background pockets between neck & hair
    solid = (refined > 0.62).astype(np.uint8)
    kernel_close = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
    closed = cv2.morphologyEx(solid, cv2.MORPH_CLOSE, kernel_close)

    flood = closed.copy()
    mask = np.zeros((h + 2, w + 2), np.uint8)
    cv2.floodFill(flood, mask, (0, 0), 2)
    cv2.floodFill(flood, mask, (w - 1, 0), 2)
    interior_holes = (flood == 0)

    if np.any(interior_holes):
        num_labels, labels, stats, _ = cv2.connectedComponentsWithStats(
            interior_holes.astype(np.uint8), connectivity=8
        )
        max_hole_area = max(32, int(h * w * 0.0025))
        for i in range(1, num_labels):
            comp_mask = labels == i
            area = int(stats[i, cv2.CC_STAT_AREA])
            if area <= max_hole_area:
                if bg_color_est is not None:
                    comp_rgb = np.median(rgb[comp_mask], axis=0).astype(np.float32)
                    # If enclosed gap matches studio backdrop color, leave it transparent!
                    if float(np.linalg.norm(comp_rgb - bg_color_est)) < 55.0:
                        continue
                refined[comp_mask] = np.maximum(refined[comp_mask], 0.98)

    # Guarantee face interior is 100% protected (never semi-transparent skin!)
    face_protect = np.zeros((h, w), dtype=np.uint8)
    if face_bbox is not None:
        fx, fy, fw, fh = face_bbox
        cx = int(fx + fw * 0.5)
        cy = int(fy + fh * 0.52)
        axes = (max(4, int(fw * 0.38)), max(4, int(fh * 0.45)))
        cv2.ellipse(face_protect, (cx, cy), axes, 0, 0, 360, 1, -1)
        refined[face_protect == 1] = 1.0

        # Clean enclosed studio-backdrop pockets caught between neck/ears and long hair/braids
        # strictly above collar level so shirts matching backdrop color are never eroded
        if bg_color_est is not None:
            collar_y = min(h, int(fy + fh * 1.38))
            if collar_y > 0:
                upper_rgb = rgb[:collar_y].astype(np.float32)
                dist_bg = np.linalg.norm(upper_rgb - bg_color_est.reshape(1, 1, 3), axis=2)
                pocket_mask = (dist_bg < 82.0) & (face_protect[:collar_y] == 0)
                pocket_f = cv2.GaussianBlur(pocket_mask.astype(np.float32), (5, 5), 0.9)
                refined[:collar_y] = refined[:collar_y] * (1.0 - np.clip(pocket_f * 1.35, 0.0, 1.0))

            # Protect lower-frame clothing sleeves (including light-colored cuffs) from matting erosion
            shirt_y = min(h - 1, int(fy + fh * 1.38))
            if shirt_y < h:
                lower_rgb = rgb[shirt_y:].astype(np.float32)
                dist_bg_lower = np.linalg.norm(lower_rgb - bg_color_est.reshape(1, 1, 3), axis=2)
                # Clothing pixels inside shoulder span that clearly differ from studio backdrop stay opaque
                x_s0 = max(0, int(fx - fw * 0.95))
                x_s1 = min(w, int(fx + fw * 1.95))
                shoulder_band = np.zeros_like(dist_bg_lower, dtype=bool)
                shoulder_band[:, x_s0:x_s1] = True
                clothing_keep = shoulder_band & (dist_bg_lower > 62.0) & (refined[shirt_y:] > 0.08)
                refined[shirt_y:] = np.where(clothing_keep, 1.0, refined[shirt_y:])

    # Lock solid high-confidence core to 1.0 and clean low-alpha haze
    refined = np.where(refined >= 0.92, 1.0, refined)
    refined = np.where(refined <= 0.08, 0.0, refined)
    return np.clip(refined, 0.0, 1.0).astype(np.float32)


def _decontaminate_hair_edges(
    rgb: np.ndarray,
    alpha: np.ndarray,
    bg_rgb: Tuple[int, int, int],
    src_bg_est: Optional[np.ndarray] = None,
) -> np.ndarray:
    """
    Remove residual studio backdrop color spill (e.g., blue/green fringe) along hair/shoulder edges.
    """
    edge_band = (alpha > 0.04) & (alpha < 0.94)
    if not np.any(edge_band):
        out = rgb.copy()
        out[alpha <= 0.04] = np.array(bg_rgb, dtype=np.uint8)
        return out

    # Suppress outer fringe pixels whose color closely matches original studio backdrop
    work_alpha = alpha.copy()
    if src_bg_est is not None:
        dist_bg = np.linalg.norm(rgb.astype(np.float32) - src_bg_est.reshape(1, 1, 3), axis=2)
        bg_spill = (work_alpha < 0.78) & (dist_bg < 58.0)
        work_alpha = np.where(bg_spill, np.clip((work_alpha - 0.35) * 0.5, 0.0, 1.0), work_alpha)

    solid_mask = (work_alpha >= 0.90).astype(np.uint8)
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9))
    # Dilate solid person pixels to gather nearest clean hair/clothing color
    fg_sum = cv2.dilate(rgb * solid_mask[:, :, None], kernel)
    fg_blur = cv2.GaussianBlur(fg_sum.astype(np.float32), (5, 5), 0)

    out = rgb.astype(np.float32).copy()
    alpha_3 = work_alpha[:, :, None]
    bg_arr = np.array(bg_rgb, dtype=np.float32).reshape(1, 1, 3)

    valid_fg = np.sum(fg_blur, axis=2) > 10.0
    use_decontam = (work_alpha > 0.02) & (work_alpha < 0.92) & valid_fg
    fg_est = np.where(use_decontam[:, :, None], fg_blur, out)
    # Replace backdrop-contaminated outer fringe color strongly with clean hair/fabric estimate
    clean_fg = np.where(use_decontam[:, :, None], 0.15 * out + 0.85 * fg_est, out)
    composited = alpha_3 * clean_fg + (1.0 - alpha_3) * bg_arr
    solid_3 = (work_alpha >= 0.92)[:, :, None]
    final = np.where(solid_3, out, composited)
    return np.clip(final, 0, 255).astype(np.uint8)


def segment_person_alpha(
    rgb: np.ndarray,
    model_name: str = DEFAULT_SEGMENTATION_MODEL,
    face_bbox: Optional[Tuple[int, int, int, int]] = None,
) -> Tuple[np.ndarray, str]:
    """
    Returns (alpha_float32_HxW, engine_used).
    """
    if REMBG_AVAILABLE and remove is not None:
        session = get_rembg_session(model_name)
        pil_in = Image.fromarray(rgb, mode="RGB")
        try:
            rgba_out = remove(
                pil_in,
                session=session,
                alpha_matting=True,
                alpha_matting_foreground_threshold=245,
                alpha_matting_background_threshold=18,
                alpha_matting_erode_size=7,
            )
        except Exception:
            rgba_out = remove(pil_in, session=session)
        rgba_np = np.asarray(rgba_out, dtype=np.uint8)
        raw_alpha = rgba_np[:, :, 3].astype(np.float32) / 255.0
        # Gentle 3px Gaussian feather only on boundary band to avoid jagged pixels
        blurred = cv2.GaussianBlur(raw_alpha, (3, 3), 0.6)
        boundary = (raw_alpha > 0.05) & (raw_alpha < 0.92)
        smooth_alpha = np.where(boundary, blurred, raw_alpha)
        bg_est = _estimate_border_bg_color(rgb, smooth_alpha)
        protected = _protect_person_interior(smooth_alpha, rgb, face_bbox, bg_est)
        return protected, f"rembg:{model_name}"

    # Fallback OpenCV GrabCut if rembg is missing (only when explicitly needed)
    h, w = rgb.shape[:2]
    mask = np.zeros((h, w), np.uint8)
    if face_bbox is not None:
        fx, fy, fw, fh = face_bbox
        rect = (
            max(1, int(fx - fw * 0.9)),
            max(1, int(fy - fh * 0.6)),
            min(w - 2, int(fw * 2.8)),
            min(h - 2, int(fh * 3.2)),
        )
    else:
        rect = (int(w * 0.15), int(h * 0.08), int(w * 0.7), int(h * 0.9))
    bgd_model = np.zeros((1, 65), np.float64)
    fgd_model = np.zeros((1, 65), np.float64)
    cv2.grabCut(cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR), mask, rect, bgd_model, fgd_model, 4, cv2.GC_INIT_WITH_RECT)
    alpha = np.where((mask == 2) | (mask == 0), 0.0, 1.0).astype(np.float32)
    alpha = cv2.GaussianBlur(alpha, (5, 5), 1.0)
    bg_est = _estimate_border_bg_color(rgb, alpha)
    return _protect_person_interior(alpha, rgb, face_bbox, bg_est), "opencv_grabcut_fallback"


def composite_on_background(
    rgb: np.ndarray,
    alpha: np.ndarray,
    bg_rgb: Tuple[int, int, int] = (255, 255, 255),
) -> np.ndarray:
    src_bg_est = _estimate_border_bg_color(rgb, alpha)
    return _decontaminate_hair_edges(rgb, alpha, bg_rgb, src_bg_est=src_bg_est)
