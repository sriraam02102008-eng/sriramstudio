from dataclasses import dataclass
import math
from typing import Optional, Tuple
import urllib.request

import cv2
import numpy as np

from app.config import (
    FACE_LANDMARKER_PATH,
    FACE_LANDMARKER_URL,
    MAX_SAFE_AUTO_TILT_DEG,
    MIN_ALIGN_TILT_DEG,
)

try:
    import mediapipe as mp
    MEDIAPIPE_AVAILABLE = True
except Exception:
    mp = None
    MEDIAPIPE_AVAILABLE = False


@dataclass
class FaceAnalysis:
    face_detected: bool
    face_count: int
    bbox: Optional[Tuple[int, int, int, int]]  # x, y, w, h
    left_eye: Optional[Tuple[float, float]]
    right_eye: Optional[Tuple[float, float]]
    eye_midpoint: Optional[Tuple[float, float]]
    tilt_degrees: float
    yaw_asymmetry: float
    retake_recommended: bool
    warning_message: Optional[str]
    engine: str


_LANDMARKER = None
_HAAR_FACE = None
_HAAR_EYE = None


def ensure_landmarker_model() -> bool:
    if FACE_LANDMARKER_PATH.exists() and FACE_LANDMARKER_PATH.stat().st_size > 100_000:
        return True
    try:
        urllib.request.urlretrieve(FACE_LANDMARKER_URL, str(FACE_LANDMARKER_PATH))
        return FACE_LANDMARKER_PATH.exists()
    except Exception:
        return False


def _get_landmarker():
    global _LANDMARKER
    if _LANDMARKER is not None:
        return _LANDMARKER
    if not MEDIAPIPE_AVAILABLE:
        return None
    if not ensure_landmarker_model():
        return None
    try:
        BaseOptions = mp.tasks.BaseOptions
        FaceLandmarker = mp.tasks.vision.FaceLandmarker
        FaceLandmarkerOptions = mp.tasks.vision.FaceLandmarkerOptions
        VisionRunningMode = mp.tasks.vision.RunningMode
        options = FaceLandmarkerOptions(
            base_options=BaseOptions(model_asset_path=str(FACE_LANDMARKER_PATH)),
            running_mode=VisionRunningMode.IMAGE,
            num_faces=3,
            min_face_detection_confidence=0.5,
            min_face_presence_confidence=0.5,
        )
        _LANDMARKER = FaceLandmarker.create_from_options(options)
        return _LANDMARKER
    except Exception:
        return None


def _get_haar():
    global _HAAR_FACE, _HAAR_EYE
    if _HAAR_FACE is None:
        _HAAR_FACE = cv2.CascadeClassifier(
            cv2.data.haarcascades + "haarcascade_frontalface_default.xml"
        )
    if _HAAR_EYE is None:
        _HAAR_EYE = cv2.CascadeClassifier(
            cv2.data.haarcascades + "haarcascade_eye.xml"
        )
    return _HAAR_FACE, _HAAR_EYE


def analyze_face(rgb: np.ndarray) -> FaceAnalysis:
    h, w = rgb.shape[:2]

    # 1. Preferred: MediaPipe FaceLandmarker (accurate 478 landmarks, zero geometry modification)
    landmarker = _get_landmarker()
    if landmarker is not None and MEDIAPIPE_AVAILABLE:
        try:
            mp_image = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)
            result = landmarker.detect(mp_image)
            faces = result.face_landmarks or []
            if faces:
                # Pick primary largest face by landmark span
                best_idx = 0
                best_area = -1.0
                for idx, lm in enumerate(faces):
                    xs = [p.x * w for p in lm]
                    ys = [p.y * h for p in lm]
                    area = (max(xs) - min(xs)) * (max(ys) - min(ys))
                    if area > best_area:
                        best_area = area
                        best_idx = idx
                lm = faces[best_idx]
                xs = [p.x * w for p in lm]
                ys = [p.y * h for p in lm]
                x0 = max(0, int(min(xs)))
                y0 = max(0, int(min(ys)))
                x1 = min(w, int(max(xs)))
                y1 = min(h, int(max(ys)))

                # Eye corner landmarks: right eye (33, 133), left eye (362, 263), nose tip (1)
                re_x = (lm[33].x + lm[133].x) * 0.5 * w
                re_y = (lm[33].y + lm[133].y) * 0.5 * h
                le_x = (lm[362].x + lm[263].x) * 0.5 * w
                le_y = (lm[362].y + lm[263].y) * 0.5 * h
                if le_x < re_x:
                    left_eye = (le_x, le_y)
                    right_eye = (re_x, re_y)
                else:
                    left_eye = (re_x, re_y)
                    right_eye = (le_x, le_y)

                dx = right_eye[0] - left_eye[0]
                dy = right_eye[1] - left_eye[1]
                tilt_deg = math.degrees(math.atan2(dy, max(1e-5, dx)))
                mid_x = (left_eye[0] + right_eye[0]) * 0.5
                mid_y = (left_eye[1] + right_eye[1]) * 0.5

                nose_x = lm[1].x * w
                eye_span = max(1.0, math.hypot(dx, dy))
                yaw_asym = abs(nose_x - mid_x) / eye_span

                retake = False
                warning = None
                if len(faces) > 1:
                    warning = (
                        f"Multiple faces detected ({len(faces)}). Framing centered on the primary subject; "
                        "verify crop or retake with single customer."
                    )
                if abs(tilt_deg) > MAX_SAFE_AUTO_TILT_DEG:
                    retake = True
                    warning = (
                        f"Head is tilted by {tilt_deg:.1f}°. To protect natural facial geometry without "
                        "distortion, please retake with a straight head or adjust rotation manually."
                    )
                elif yaw_asym > 0.38:
                    retake = True
                    warning = (
                        "Face is turned sideways. Passport photos require a front-facing pose — "
                        "please retake facing the camera directly."
                    )

                return FaceAnalysis(
                    face_detected=True,
                    face_count=len(faces),
                    bbox=(x0, y0, max(1, x1 - x0), max(1, y1 - y0)),
                    left_eye=left_eye,
                    right_eye=right_eye,
                    eye_midpoint=(mid_x, mid_y),
                    tilt_degrees=round(tilt_deg, 2),
                    yaw_asymmetry=round(yaw_asym, 3),
                    retake_recommended=retake,
                    warning_message=warning,
                    engine="mediapipe_face_landmarker",
                )
        except Exception:
            pass

    # 2. Secondary Fallback: OpenCV Haar Cascade Face + Eye Detection
    face_cascade, eye_cascade = _get_haar()
    gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
    gray = cv2.equalizeHist(gray)
    faces_cv = face_cascade.detectMultiScale(
        gray, scaleFactor=1.1, minNeighbors=5, minSize=(max(40, w // 12), max(40, h // 12))
    )
    if len(faces_cv) > 0:
        faces_sorted = sorted(faces_cv, key=lambda f: f[2] * f[3], reverse=True)
        fx, fy, fw, fh = [int(v) for v in faces_sorted[0]]
        roi_gray = gray[fy : fy + int(fh * 0.6), fx : fx + fw]
        eyes = eye_cascade.detectMultiScale(roi_gray, scaleFactor=1.1, minNeighbors=4)

        left_eye = None
        right_eye = None
        tilt_deg = 0.0
        mid = (fx + fw * 0.5, fy + fh * 0.38)
        if len(eyes) >= 2:
            eyes_sorted = sorted(eyes, key=lambda e: e[2] * e[3], reverse=True)[:2]
            e1 = (fx + eyes_sorted[0][0] + eyes_sorted[0][2] * 0.5, fy + eyes_sorted[0][1] + eyes_sorted[0][3] * 0.5)
            e2 = (fx + eyes_sorted[1][0] + eyes_sorted[1][2] * 0.5, fy + eyes_sorted[1][1] + eyes_sorted[1][3] * 0.5)
            left_eye, right_eye = (e1, e2) if e1[0] < e2[0] else (e2, e1)
            dx = right_eye[0] - left_eye[0]
            dy = right_eye[1] - left_eye[1]
            if dx > fw * 0.15:
                tilt_deg = math.degrees(math.atan2(dy, dx))
                mid = ((left_eye[0] + right_eye[0]) * 0.5, (left_eye[1] + right_eye[1]) * 0.5)

        retake = abs(tilt_deg) > MAX_SAFE_AUTO_TILT_DEG
        warning = None
        if retake:
            warning = (
                f"Head is tilted by {tilt_deg:.1f}°. Please retake facing straight or adjust rotation manually."
            )
        elif len(faces_sorted) > 1:
            warning = f"Multiple faces detected ({len(faces_sorted)}). Centered on the primary person."

        return FaceAnalysis(
            face_detected=True,
            face_count=len(faces_sorted),
            bbox=(fx, fy, fw, fh),
            left_eye=left_eye,
            right_eye=right_eye,
            eye_midpoint=mid,
            tilt_degrees=round(tilt_deg, 2),
            yaw_asymmetry=0.0,
            retake_recommended=retake,
            warning_message=warning,
            engine="opencv_haar_fallback",
        )

    return FaceAnalysis(
        face_detected=False,
        face_count=0,
        bbox=None,
        left_eye=None,
        right_eye=None,
        eye_midpoint=None,
        tilt_degrees=0.0,
        yaw_asymmetry=0.0,
        retake_recommended=True,
        warning_message=(
            "Could not clearly detect a front-facing face. Please retake in good lighting or use Manual Crop."
        ),
        engine="none",
    )


def apply_rigid_rotation(
    rgb: np.ndarray, angle_deg: float, center: Optional[Tuple[float, float]] = None
) -> np.ndarray:
    """Strictly rigid 2D affine rotation: zero facial geometry warping or reconstruction."""
    if abs(angle_deg) < 0.15:
        return rgb
    h, w = rgb.shape[:2]
    cx, cy = center if center is not None else (w * 0.5, h * 0.5)
    matrix = cv2.getRotationMatrix2D((cx, cy), angle_deg, 1.0)
    return cv2.warpAffine(
        rgb,
        matrix,
        (w, h),
        flags=cv2.INTER_LANCZOS4,
        borderMode=cv2.BORDER_REFLECT_101,
    )


def should_auto_align(analysis: FaceAnalysis) -> bool:
    return (
        analysis.face_detected
        and not analysis.retake_recommended
        and MIN_ALIGN_TILT_DEG <= abs(analysis.tilt_degrees) <= MAX_SAFE_AUTO_TILT_DEG
    )
