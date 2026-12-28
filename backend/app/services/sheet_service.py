import io
import math
from typing import Tuple

from PIL import Image, ImageDraw
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas

from app.services.image_io import encode_jpeg_with_dpi, to_base64

PAPER_SPECS_CM = {
    "4x6": (10.16, 15.24),
    "A4": (21.0, 29.7),
}

CM_TO_PT = 72.0 / 2.54


def _compute_best_grid(
    paper_w_cm: float,
    paper_h_cm: float,
    photo_w_cm: float,
    photo_h_cm: float,
    spacing_mm: float,
    margin_mm: float,
) -> Tuple[str, float, float, int, int]:
    spacing_cm = spacing_mm / 10.0
    margin_cm = margin_mm / 10.0

    best = None
    for orientation, (sw, sh) in [
        ("portrait", (paper_w_cm, paper_h_cm)),
        ("landscape", (paper_h_cm, paper_w_cm)),
    ]:
        usable_w = sw - 2 * margin_cm
        usable_h = sh - 2 * margin_cm
        if usable_w < photo_w_cm or usable_h < photo_h_cm:
            continue
        cols = int(math.floor((usable_w + spacing_cm) / (photo_w_cm + spacing_cm)))
        rows = int(math.floor((usable_h + spacing_cm) / (photo_h_cm + spacing_cm)))
        cap = cols * rows
        if best is None or cap > best[0]:
            best = (cap, orientation, sw, sh, cols, rows)

    if best is None or best[0] <= 0:
        raise ValueError(
            f"Photo size ({photo_w_cm}×{photo_h_cm} cm) does not fit on {paper_w_cm}×{paper_h_cm} cm paper."
        )
    return best[1], best[2], best[3], best[4], best[5]


def generate_passport_sheet(
    photo_img: Image.Image,
    copies: int = 8,
    paper_size: str = "4x6",
    photo_w_cm: float = 3.05,
    photo_h_cm: float = 4.05,
    spacing_mm: float = 3.0,
    margin_mm: float = 4.0,
    sheet_dpi: int = 300,
    cut_guides: bool = True,
) -> dict:
    if paper_size not in PAPER_SPECS_CM:
        raise ValueError("Supported paper sizes are '4x6' and 'A4'.")
    copies = max(1, min(100, int(copies)))

    pw_cm, ph_cm = PAPER_SPECS_CM[paper_size]
    orientation, sw_cm, sh_cm, cols, rows = _compute_best_grid(
        pw_cm, ph_cm, photo_w_cm, photo_h_cm, spacing_mm, margin_mm
    )

    per_page = cols * rows
    pages_count = math.ceil(copies / per_page)

    sheet_px_w = round((sw_cm / 2.54) * sheet_dpi)
    sheet_px_h = round((sh_cm / 2.54) * sheet_dpi)
    tile_px_w = round((photo_w_cm / 2.54) * sheet_dpi)
    tile_px_h = round((photo_h_cm / 2.54) * sheet_dpi)
    spacing_px = round((spacing_mm / 25.4) * sheet_dpi)

    # Maintain exact physical aspect ratio without stretching or distorting
    tile_img = photo_img.convert("RGB").resize((tile_px_w, tile_px_h), Image.Resampling.LANCZOS)

    sheet_jpegs_b64: list[str] = []
    pdf_buf = io.BytesIO()
    pdf_canvas = canvas.Canvas(pdf_buf, pagesize=(sw_cm * CM_TO_PT, sh_cm * CM_TO_PT))

    # Prepare high-res tile image reader for PDF
    tile_buf = io.BytesIO()
    tile_img.save(tile_buf, format="PNG")
    tile_buf.seek(0)
    pdf_img_reader = ImageReader(tile_buf)

    remaining = copies
    for page_idx in range(pages_count):
        count_on_page = min(remaining, per_page)
        remaining -= count_on_page

        # Calculate how many rows/cols used on this page for balanced centering
        used_rows = math.ceil(count_on_page / cols)
        used_cols = cols if count_on_page >= cols else count_on_page

        grid_px_w = used_cols * tile_px_w + max(0, used_cols - 1) * spacing_px
        grid_px_h = used_rows * tile_px_h + max(0, used_rows - 1) * spacing_px
        start_x = max(0, (sheet_px_w - grid_px_w) // 2)
        start_y = max(0, (sheet_px_h - grid_px_h) // 2)

        sheet = Image.new("RGB", (sheet_px_w, sheet_px_h), (255, 255, 255))
        draw = ImageDraw.Draw(sheet)

        grid_cm_w = used_cols * photo_w_cm + max(0, used_cols - 1) * (spacing_mm / 10.0)
        grid_cm_h = used_rows * photo_h_cm + max(0, used_rows - 1) * (spacing_mm / 10.0)
        start_cm_x = max(0.0, (sw_cm - grid_cm_w) * 0.5)
        start_cm_y = max(0.0, (sh_cm - grid_cm_h) * 0.5)

        for idx in range(count_on_page):
            r = idx // cols
            c = idx % cols

            px = start_x + c * (tile_px_w + spacing_px)
            py = start_y + r * (tile_px_h + spacing_px)
            sheet.paste(tile_img, (px, py))

            if cut_guides:
                draw.rectangle(
                    [px - 1, py - 1, px + tile_px_w, py + tile_px_h],
                    outline=(205, 205, 205),
                    width=1,
                )

            # ReportLab origin is bottom-left!
            cm_x = start_cm_x + c * (photo_w_cm + spacing_mm / 10.0)
            cm_y_top = start_cm_y + r * (photo_h_cm + spacing_mm / 10.0)
            pt_x = cm_x * CM_TO_PT
            pt_y = (sh_cm - cm_y_top - photo_h_cm) * CM_TO_PT
            pt_w = photo_w_cm * CM_TO_PT
            pt_h = photo_h_cm * CM_TO_PT

            pdf_canvas.drawImage(pdf_img_reader, pt_x, pt_y, width=pt_w, height=pt_h)
            if cut_guides:
                pdf_canvas.setStrokeColorRGB(0.8, 0.8, 0.8)
                pdf_canvas.setLineWidth(0.35)
                pdf_canvas.rect(pt_x, pt_y, pt_w, pt_h, stroke=1, fill=0)

        sheet_bytes = encode_jpeg_with_dpi(sheet, dpi=sheet_dpi, quality=96)
        sheet_jpegs_b64.append(to_base64(sheet_bytes))
        pdf_canvas.showPage()

    pdf_canvas.save()
    pdf_bytes = pdf_buf.getvalue()

    return {
        "success": True,
        "paper_size": paper_size,
        "orientation": orientation,
        "copies_requested": copies,
        "copies_per_page": per_page,
        "pages_count": pages_count,
        "cols": cols,
        "rows": rows,
        "photo_width_cm": photo_w_cm,
        "photo_height_cm": photo_h_cm,
        "sheet_dpi": sheet_dpi,
        "sheet_width_px": sheet_px_w,
        "sheet_height_px": sheet_px_h,
        "preview_jpeg_base64": sheet_jpegs_b64[0],
        "sheet_jpegs_base64": sheet_jpegs_b64,
        "pdf_base64": to_base64(pdf_bytes),
    }
