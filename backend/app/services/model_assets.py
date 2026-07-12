from __future__ import annotations

import logging
import urllib.request
from pathlib import Path

logger = logging.getLogger(__name__)

_CACHE_DIR = Path(__file__).resolve().parent.parent.parent / ".cache" / "mediapipe"

_MODELS: dict[str, str] = {
    "pose_landmarker_lite.task": (
        "https://storage.googleapis.com/mediapipe-models/pose_landmarker/"
        "pose_landmarker_lite/float16/latest/pose_landmarker_lite.task"
    ),
    # The .task bundle 404s on Google Storage; the .tflite is identical in
    # practice and works fine with mediapipe.tasks FaceDetectorOptions.
    "blaze_face_short_range.tflite": (
        "https://storage.googleapis.com/mediapipe-models/face_detector/"
        "blaze_face_short_range/float16/latest/blaze_face_short_range.tflite"
    ),
}


def ensure_task_model(filename: str) -> Path:
    if filename not in _MODELS:
        raise ValueError(f"Unknown model: {filename}")
    _CACHE_DIR.mkdir(parents=True, exist_ok=True)
    dest = _CACHE_DIR / filename
    if dest.is_file() and dest.stat().st_size > 0:
        return dest
    url = _MODELS[filename]
    logger.info("Downloading MediaPipe model %s …", filename)
    urllib.request.urlretrieve(url, dest)  # noqa: S310 — fixed Google Storage URLs
    return dest
