FROM python:3.12-slim-bookworm

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    U2NET_HOME=/app/models/u2net

# System shared libraries needed by OpenCV, MediaPipe, and ONNX Runtime on headless Linux
RUN apt-get update && apt-get install -y --no-install-recommends \
    libgl1 \
    libglib2.0-0 \
    libsm6 \
    libxext6 \
    libxrender1 \
    libgomp1 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY requirements.txt .
RUN pip install --upgrade pip && pip install -r requirements.txt

COPY app ./app

# Pre-download and cache AI vision models inside the container image so cold starts stay fast
RUN mkdir -p /app/models/u2net && \
    python -c "from app.services.face_service import ensure_landmarker_model; from app.services.segmentation_service import get_rembg_session; assert ensure_landmarker_model(), 'face_landmarker download failed'; get_rembg_session('u2net_human_seg'); print('AI models cached cleanly')"

EXPOSE 8000

# Single worker keeps 176MB ONNX model once in RAM; Render injects $PORT automatically
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --workers 1"]
