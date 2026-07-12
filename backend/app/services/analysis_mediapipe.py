from __future__ import annotations

import threading
from typing import Any

import numpy as np
from mediapipe.tasks.python import vision
from mediapipe.tasks.python.core import base_options as base_options_module
from mediapipe.tasks.python.vision.core import image as image_module
from mediapipe.tasks.python.vision.core import vision_task_running_mode as running_mode_module
from mediapipe.tasks.python.vision import pose_landmarker as pose_landmarker_module
from skimage.color import rgb2lab

from app.services.model_assets import ensure_task_model

_ImageFormat = image_module.ImageFormat
_BaseOptions = base_options_module.BaseOptions
_RunningMode = running_mode_module.VisionTaskRunningMode

_pose_detector: vision.PoseLandmarker | None = None
_face_detector: vision.FaceDetector | None = None
_lock = threading.Lock()


def _get_pose_landmarker() -> vision.PoseLandmarker:
    global _pose_detector
    with _lock:
        if _pose_detector is None:
            path = str(ensure_task_model("pose_landmarker_lite.task"))
            opts = vision.PoseLandmarkerOptions(
                base_options=_BaseOptions(model_asset_path=path),
                running_mode=_RunningMode.IMAGE,
            )
            _pose_detector = vision.PoseLandmarker.create_from_options(opts)
        return _pose_detector


def _get_face_detector() -> vision.FaceDetector:
    global _face_detector
    with _lock:
        if _face_detector is None:
            path = str(ensure_task_model("blaze_face_short_range.tflite"))
            opts = vision.FaceDetectorOptions(
                base_options=_BaseOptions(model_asset_path=path),
                running_mode=_RunningMode.IMAGE,
            )
            _face_detector = vision.FaceDetector.create_from_options(opts)
        return _face_detector


def _to_mp_image(rgb: np.ndarray) -> image_module.Image:
    if rgb.dtype != np.uint8:
        rgb = np.clip(rgb, 0, 255).astype(np.uint8)
    if not rgb.flags["C_CONTIGUOUS"]:
        rgb = np.ascontiguousarray(rgb)
    return image_module.Image(image_format=_ImageFormat.SRGB, data=rgb)


def _landmark_xy(
    landmarks: list, idx: int, w: int, h: int
) -> tuple[float, float, float] | None:
    lm = landmarks[idx]
    vis = lm.visibility
    if vis is not None and vis < 0.5:
        return None
    return lm.x * w, lm.y * h, vis or 1.0


def _dist(a: tuple[float, float], b: tuple[float, float]) -> float:
    return float(np.hypot(a[0] - b[0], a[1] - b[1]))


# ── Body-type helpers ─────────────────────────────────────────────────────────


def _normalize_ratio(raw_ratio: float) -> float:
    """Map the raw MediaPipe shoulder/lower-body ratio to a 0-1 scale.

    MediaPipe hip-joint landmarks sit on the greater trochanter of the femur,
    which is far narrower than actual visual hip width.  Typical raw ratios
    from MediaPipe range roughly 1.2 - 2.8:
      - ~1.3  = very hip-dominant (pear)
      - ~1.8  = anatomically average
      - ~2.5  = very shoulder-dominant (inverted triangle)

    We map this range to 0..1 with a simple linear transform so that
    classification thresholds can be set intuitively.
    """
    LOW = 1.20   # raw ratio at "most hip-dominant we expect"
    HIGH = 2.60  # raw ratio at "most shoulder-dominant we expect"
    clamped = max(LOW, min(HIGH, raw_ratio))
    return (clamped - LOW) / (HIGH - LOW)


def _classify_female_body(norm_score: float) -> tuple[str, str]:
    """Classify female body type from a normalised shoulder-dominance score.

    norm_score: 0 = extremely hip-dominant, 0.5 = average, 1 = extremely
    shoulder-dominant.

    Female body types:
      - Pear: hips notably wider than shoulders
      - Hourglass: balanced and proportional
      - Rectangle: shoulders and hips similar, straight silhouette
      - Inverted Triangle: shoulders much broader than hips
    """
    if norm_score >= 0.72:
        return "inverted_triangle", "Shoulders are noticeably wider than hips."
    elif norm_score >= 0.55:
        return "rectangle", "Shoulders and hips are similar width -- straight silhouette."
    elif norm_score >= 0.35:
        return "hourglass", "Shoulders and hips are well-balanced and proportional."
    else:
        return "pear", "Hips are wider than shoulders -- classic pear shape."


def _classify_male_body(norm_score: float) -> tuple[str, str]:
    """Classify male body type from a normalised shoulder-dominance score.

    norm_score: 0 = extremely hip-dominant, 0.5 = average, 1 = extremely
    shoulder-dominant.

    Male body types:
      - Trapezoid: broad shoulders tapering to narrower hips (V-shape)
      - Rectangle: shoulders and hips roughly equal -- straight build
      - Triangle: lower body wider than shoulders
    """
    if norm_score >= 0.65:
        return "trapezoid", "Broad shoulders tapering to narrower hips -- classic V-shape."
    elif norm_score >= 0.38:
        return "rectangle", "Shoulders and hips are similar width -- straight, athletic build."
    else:
        return "triangle", "Lower body is wider than shoulders."


# ── Body analysis ─────────────────────────────────────────────────────────────


def analyze_body_proportions(rgb: np.ndarray, gender: str = "female") -> dict[str, Any]:
    h, w = rgb.shape[:2]
    if h < 64 or w < 64:
        raise ValueError("Image too small for pose analysis")

    mp_image = _to_mp_image(rgb)
    result = _get_pose_landmarker().detect(mp_image)

    if not result.pose_landmarks:
        return {
            "detected": False,
            "message": "No full-body pose detected. Use a clear standing photo.",
        }

    lm = result.pose_landmarks[0]
    pl = pose_landmarker_module.PoseLandmark

    ls = _landmark_xy(lm, pl.LEFT_SHOULDER, w, h)
    rs = _landmark_xy(lm, pl.RIGHT_SHOULDER, w, h)
    lh = _landmark_xy(lm, pl.LEFT_HIP, w, h)
    rh = _landmark_xy(lm, pl.RIGHT_HIP, w, h)

    # Additional lower-body landmarks for better width estimation
    lk = _landmark_xy(lm, pl.LEFT_KNEE, w, h)
    rk = _landmark_xy(lm, pl.RIGHT_KNEE, w, h)
    la = _landmark_xy(lm, pl.LEFT_ANKLE, w, h)
    ra = _landmark_xy(lm, pl.RIGHT_ANKLE, w, h)

    if not all([ls, rs, lh, rh]):
        return {
            "detected": False,
            "message": "Shoulders or hips not visible enough. Step back and face the camera.",
        }

    shoulder_w = _dist((ls[0], ls[1]), (rs[0], rs[1]))
    hip_w      = _dist((lh[0], lh[1]), (rh[0], rh[1]))
    knee_w     = _dist((lk[0], lk[1]), (rk[0], rk[1])) if lk and rk else 0.0
    ankle_w    = _dist((la[0], la[1]), (ra[0], ra[1])) if la and ra else 0.0

    # Use the widest lower-body span as effective width.
    # Each landmark pair may under- or over-estimate depending on stance.
    effective_lower_w = max(hip_w, knee_w, ankle_w)

    if effective_lower_w < 1e-6:
        raise ValueError("Invalid lower-body landmark span")

    raw_ratio = shoulder_w / effective_lower_w
    norm_score = _normalize_ratio(raw_ratio)

    import logging as _logging
    _logging.getLogger(__name__).warning(
        "BODY RATIO DEBUG -- gender=%s  shoulder_w=%.1f  hip_w=%.1f  "
        "knee_w=%.1f  ankle_w=%.1f  effective_lower_w=%.1f  "
        "raw_ratio=%.4f  norm_score=%.4f",
        gender, shoulder_w, hip_w, knee_w, ankle_w,
        effective_lower_w, raw_ratio, norm_score,
    )

    # Gender-specific body type classification
    gender_norm = gender.lower().strip()
    if gender_norm == "male":
        label, hint = _classify_male_body(norm_score)
    else:
        label, hint = _classify_female_body(norm_score)

    return {
        "detected": True,
        "gender_used": gender_norm,
        "metrics": {
            "shoulder_width_norm":   round(shoulder_w       / max(w, h), 4),
            "hip_width_norm":        round(hip_w            / max(w, h), 4),
            "knee_width_norm":       round(knee_w           / max(w, h), 4),
            "ankle_width_norm":      round(ankle_w          / max(w, h), 4),
            "effective_lower_norm":  round(effective_lower_w / max(w, h), 4),
            "raw_ratio":             round(raw_ratio, 4),
            "norm_score":            round(norm_score, 4),
        },
        "body_silhouette_hint": label,
        "notes": hint,
        "disclaimer": "Heuristic only -- not medical advice. Lighting, pose, and clothing affect results.",
    }


# ── Skin-tone analysis ───────────────────────────────────────────────────────


def _face_roi_for_skin(
    rgb: np.ndarray, origin_x: int, origin_y: int, fw: int, fh: int
) -> np.ndarray:
    x0 = int(origin_x + 0.25 * fw)
    x1 = int(origin_x + 0.75 * fw)
    y0 = int(origin_y + 0.38 * fh)
    y1 = int(origin_y + 0.72 * fh)
    x0, x1 = max(0, x0), min(rgb.shape[1], x1)
    y0, y1 = max(0, y0), min(rgb.shape[0], y1)
    if x1 <= x0 or y1 <= y0:
        raise ValueError("Face region too small")
    return rgb[y0:y1, x0:x1]


def analyze_skin_tone_heuristic(rgb: np.ndarray) -> dict[str, Any]:
    h, w = rgb.shape[:2]
    if h < 48 or w < 48:
        raise ValueError("Image too small for face analysis")

    mp_image = _to_mp_image(rgb)
    result = _get_face_detector().detect(mp_image)

    if not result.detections:
        return {
            "detected": False,
            "message": "No face detected. Use a front-facing photo with even lighting.",
        }

    box = result.detections[0].bounding_box
    roi = _face_roi_for_skin(rgb, box.origin_x, box.origin_y, box.width, box.height)
    if roi.size < 300:
        return {
            "detected": False,
            "message": "Face found but sampling region is too small.",
        }

    patch = roi.astype(np.float64) / 255.0
    lab = rgb2lab(patch)
    L = float(np.median(lab[:, :, 0]))
    a = float(np.median(lab[:, :, 1]))
    b = float(np.median(lab[:, :, 2]))

    if L >= 68:
        depth = "light"
    elif L >= 53:
        depth = "medium_light"
    elif L >= 40:
        depth = "medium"
    elif L >= 28:
        depth = "medium_deep"
    else:
        depth = "deep"

    if b > 12 and b > a + 2:
        undertone_hint = "warm"
    elif b < 4 or b < a - 2:
        undertone_hint = "cool"
    else:
        undertone_hint = "neutral"

    return {
        "detected": True,
        "lab_medians": {"L": round(L, 2), "a": round(a, 2), "b": round(b, 2)},
        "lightness_category": depth,
        "undertone_hint": undertone_hint,
        "disclaimer": "Heuristic from a single photo -- lighting, camera, and makeup strongly affect Lab values. Not a substitute for professional color analysis.",
    }
