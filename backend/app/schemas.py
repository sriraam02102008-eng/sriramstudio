from typing import Optional
from pydantic import BaseModel


class ModelStatus(BaseModel):
    opencv: bool
    opencv_version: Optional[str] = None
    mediapipe: bool
    mediapipe_version: Optional[str] = None
    face_landmarker_model: bool
    rembg: bool
    onnxruntime: bool
    u2net_human_seg_cached: bool
    pillow: bool
    reportlab: bool


class HealthResponse(BaseModel):
    status: str
    service: str
    models: ModelStatus
    notes: list[str]


class PassportProcessResponse(BaseModel):
    success: bool
    mode: str
    face_detected: bool
    face_count: int
    tilt_degrees: float
    alignment_applied: bool
    retake_recommended: bool
    warning_message: Optional[str] = None
    width_cm: float
    height_cm: float
    dpi: int
    pixel_width: int
    pixel_height: int
    crop_box_norm: dict[str, float]
    segmentation_engine: str
    jpeg_base64: str
    png_base64: str
    full_res_png_base64: str
    preview_base64: str


class SheetGenerateResponse(BaseModel):
    success: bool
    paper_size: str
    orientation: str
    copies_requested: int
    copies_per_page: int
    pages_count: int
    cols: int
    rows: int
    photo_width_cm: float
    photo_height_cm: float
    sheet_dpi: int
    sheet_width_px: int
    sheet_height_px: int
    preview_jpeg_base64: str
    sheet_jpegs_base64: list[str]
    pdf_base64: str


class CleanupProcessResponse(BaseModel):
    success: bool
    width: int
    height: int
    operations_applied: list[str]
    jpeg_base64: str
    png_base64: str
