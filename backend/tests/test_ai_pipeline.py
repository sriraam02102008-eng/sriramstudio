import base64
import io
import numpy as np
from PIL import Image, ImageDraw
import pytest

from fastapi.testclient import TestClient

from app.main import app
from app.services.cleanup_service import cleanup_old_photo
from app.services.image_io import ImageValidationError, validate_and_decode_image
from app.services.passport_service import process_passport_photo
from app.services.sheet_service import generate_passport_sheet


def _make_synthetic_portrait(w: int = 800, h: int = 1000, bg=(120, 140, 165)) -> Image.Image:
    img = Image.new("RGB", (w, h), bg)
    draw = ImageDraw.Draw(img)
    # Draw shoulders (dark navy blazer)
    draw.pieslice([140, 560, 660, 1200], 180, 360, fill=(28, 36, 56))
    # Draw neck and head oval with realistic warm skin tone
    draw.rectangle([340, 480, 460, 620], fill=(198, 146, 114))
    draw.ellipse([265, 190, 535, 520], fill=(205, 152, 118))
    # Hair cap
    draw.pieslice([258, 165, 542, 360], 180, 360, fill=(32, 26, 22))
    # Eyes, eyebrows, nose, mouth
    draw.ellipse([325, 315, 365, 340], fill=(245, 245, 245))
    draw.ellipse([435, 315, 475, 340], fill=(245, 245, 245))
    draw.ellipse([338, 320, 354, 336], fill=(35, 25, 20))
    draw.ellipse([448, 320, 464, 336], fill=(35, 25, 20))
    draw.line([(400, 340), (394, 410), (412, 415)], fill=(155, 105, 80), width=4)
    draw.arc([358, 435, 442, 468], 10, 170, fill=(140, 72, 70), width=4)
    return img


def test_invalid_upload_rejected():
    with pytest.raises(ImageValidationError):
        validate_and_decode_image(b"not an image")
    with pytest.raises(ImageValidationError):
        validate_and_decode_image(b"")


def test_passport_original_exact_dimensions_and_dpi():
    img = _make_synthetic_portrait()
    res = process_passport_photo(
        pil_img=img,
        mode="original",
        width_cm=3.05,
        height_cm=4.05,
        dpi=200,
    )
    assert res["success"] is True
    assert res["pixel_width"] == 240
    assert res["pixel_height"] == 319
    assert res["dpi"] == 200

    jpg_pil = Image.open(io.BytesIO(base64.b64decode(res["jpeg_base64"])))
    assert jpg_pil.size == (240, 319)
    assert round(jpg_pil.info.get("dpi", (0, 0))[0]) == 200

    png_pil = Image.open(io.BytesIO(base64.b64decode(res["png_base64"])))
    assert png_pil.size == (240, 319)
    assert round(png_pil.info.get("dpi", (0, 0))[0]) == 200


def test_passport_white_bg_exact_dimensions():
    img = _make_synthetic_portrait(bg=(100, 130, 170))
    res = process_passport_photo(
        pil_img=img,
        mode="white",
        width_cm=3.05,
        height_cm=4.05,
        dpi=200,
        bg_color="#FFFFFF",
    )
    assert res["success"] is True
    assert res["pixel_width"] == 240
    assert res["pixel_height"] == 319
    out_pil = Image.open(io.BytesIO(base64.b64decode(res["png_base64"]))).convert("RGB")
    arr = np.asarray(out_pil)
    # Top-left background corner should be white / near-white after segmentation
    assert arr[4, 4, 0] >= 245 and arr[4, 4, 1] >= 245 and arr[4, 4, 2] >= 245


def test_multiple_sheet_4x6_and_a4_pdf_and_jpeg():
    tile = _make_synthetic_portrait(240, 319)
    res_4x6 = generate_passport_sheet(tile, copies=8, paper_size="4x6")
    assert res_4x6["copies_requested"] == 8
    assert res_4x6["pages_count"] == 1
    pdf_bytes = base64.b64decode(res_4x6["pdf_base64"])
    assert pdf_bytes.startswith(b"%PDF-")

    res_a4 = generate_passport_sheet(tile, copies=32, paper_size="A4")
    assert res_a4["copies_requested"] == 32
    assert res_a4["cols"] * res_a4["rows"] >= 32
    assert res_a4["pages_count"] == 1


def test_photo_cleanup_non_destructive():
    img = _make_synthetic_portrait(400, 500)
    res = cleanup_old_photo(img)
    assert res["success"] is True
    assert res["width"] == 400
    assert res["height"] == 500
    assert len(res["operations_applied"]) >= 3


def test_wide_portrait_preserves_full_head_and_shoulders():
    # Wide 1600x1066 studio portrait: crop should keep full hair headroom + neck + shoulders
    wide_img = Image.new("RGB", (1600, 1066), (40, 110, 200))
    draw = ImageDraw.Draw(wide_img)
    draw.pieslice([480, 590, 1120, 1300], 180, 360, fill=(45, 50, 62))
    draw.rectangle([710, 500, 890, 640], fill=(198, 146, 114))
    draw.ellipse([650, 240, 950, 560], fill=(205, 152, 118))
    draw.pieslice([640, 150, 960, 380], 180, 360, fill=(28, 22, 18))
    draw.ellipse([715, 360, 755, 385], fill=(245, 245, 245))
    draw.ellipse([845, 360, 885, 385], fill=(245, 245, 245))
    draw.ellipse([728, 365, 744, 381], fill=(30, 20, 15))
    draw.ellipse([858, 365, 874, 381], fill=(30, 20, 15))
    draw.line([(800, 385), (792, 455), (812, 460)], fill=(150, 100, 75), width=4)
    draw.arc([755, 480, 845, 515], 10, 170, fill=(140, 72, 70), width=4)

    res = process_passport_photo(wide_img, mode="original")
    crop = res["crop_box_norm"]
    # Hair crown starts around y=0.14; crop top y must remain comfortably above 0.14
    assert crop["y"] <= 0.12
    # Crop bottom must include generous shoulder region well past chin (y=0.53)
    assert crop["y"] + crop["h"] >= 0.78


def test_api_health_and_vercel_cors():
    client = TestClient(app)
    r_health = client.get("/api/health", headers={"Origin": "https://sriramstudio.vercel.app"})
    assert r_health.status_code == 200
    assert r_health.headers.get("access-control-allow-origin") == "https://sriramstudio.vercel.app"
    body = r_health.json()
    assert body["status"] == "ok"
    assert body["models"]["opencv"] is True
    assert body["models"]["rembg"] is True

    r_legacy = client.get("/health")
    assert r_legacy.status_code == 200
    assert r_legacy.json()["service"] == "SRIRAAM STUDIO AI Engine"

    r_preview = client.get(
        "/health",
        headers={"Origin": "https://sriramstudio-git-main-sri-9a19.vercel.app"},
    )
    assert r_preview.status_code == 200
    assert (
        r_preview.headers.get("access-control-allow-origin")
        == "https://sriramstudio-git-main-sri-9a19.vercel.app"
    )
