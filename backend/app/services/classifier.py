"""
app/services/classifier.py
----------------------------
Clothing classification service using the StyleVault Keras model
(style_vault_final.h5 — EfficientNet-based, 28 classes).

• Input  : PIL Image or raw image bytes
• Output : ClassificationResult TypedDict with top predictions

Model details:
  - Input shape : (224, 224, 3) float32
  - Preprocessing: built-in Rescaling + Normalization layers (no manual work needed)
  - Output       : softmax over 28 clothing/accessory classes
  - Mapping file : models/api_output_mapping.json
"""

from __future__ import annotations

import json
import logging
from pathlib import Path
from typing import TypedDict

import numpy as np

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Paths
# ---------------------------------------------------------------------------

_MODELS_DIR   = Path(__file__).resolve().parent.parent.parent / "models"
_MODEL_PATH   = _MODELS_DIR / "style_vault_final.h5"
_MAPPING_PATH = _MODELS_DIR / "api_output_mapping.json"

# ---------------------------------------------------------------------------
# Singleton model + class map
# ---------------------------------------------------------------------------

_model = None
_class_map: dict[int, dict] = {}


def _load_resources() -> None:
    """Load the Keras model and class mapping once (lazy singleton)."""
    global _model, _class_map

    if _model is not None:
        return  # already loaded

    # ── Validate files ────────────────────────────────────────────────────
    if not _MODEL_PATH.exists():
        raise FileNotFoundError(
            f"Classification model not found at {_MODEL_PATH}. "
            "Place style_vault_final.h5 in backend/models/."
        )
    if not _MAPPING_PATH.exists():
        raise FileNotFoundError(
            f"Class mapping not found at {_MAPPING_PATH}. "
            "Place api_output_mapping.json in backend/models/."
        )

    # ── Load class mapping ────────────────────────────────────────────────
    with open(_MAPPING_PATH, "r", encoding="utf-8") as f:
        raw: dict[str, dict] = json.load(f)
    _class_map = {int(k): v for k, v in raw.items()}
    logger.info("Class map loaded: %d classes", len(_class_map))

    # ── Load Keras model ──────────────────────────────────────────────────
    # Import here so TF is only imported when this service is first used,
    # keeping startup fast when the classifier isn't needed.
    import tensorflow as tf  # noqa: PLC0415

    logger.info("Loading Keras model from %s …", _MODEL_PATH)
    _model = tf.keras.models.load_model(str(_MODEL_PATH), compile=False)
    logger.info(
        "Keras model loaded. Input shape: %s | Output classes: %d",
        _model.input_shape, len(_class_map),
    )


# ---------------------------------------------------------------------------
# Types
# ---------------------------------------------------------------------------

class ClassLabel(TypedDict):
    class_id: int
    category: str        # e.g. "clothes"
    subcategory: str     # e.g. "shirt"
    confidence: float    # 0-1


class ClassificationResult(TypedDict):
    top_prediction: ClassLabel
    top_5: list[ClassLabel]
    all_predictions: list[ClassLabel]   # all 28 classes sorted by confidence


# ---------------------------------------------------------------------------
# Preprocessing
# ---------------------------------------------------------------------------

_INPUT_SIZE = (224, 224)


def _preprocess_image(image_bytes: bytes) -> np.ndarray:
    """
    Decode image bytes → resize to (224, 224, 3) → float32 array.
    The model's own Rescaling + Normalization layers handle pixel scaling,
    so we just resize and cast to float32 here.
    """
    from PIL import Image  # noqa: PLC0415
    import io              # noqa: PLC0415

    img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    img = img.resize(_INPUT_SIZE, Image.LANCZOS)
    arr = np.array(img, dtype=np.float32)       # shape: (224, 224, 3)
    arr = np.expand_dims(arr, axis=0)            # shape: (1, 224, 224, 3)
    return arr


# ---------------------------------------------------------------------------
# Core classify function
# ---------------------------------------------------------------------------

def classify_clothing(image_bytes: bytes) -> ClassificationResult:
    """
    Run the StyleVault classification model on the given image bytes.

    Args:
        image_bytes: Raw bytes of any common image format (JPEG, PNG, WebP…)

    Returns:
        ClassificationResult with top prediction, top-5, and all 28 classes.

    Raises:
        FileNotFoundError : model or mapping file missing
        ValueError        : image cannot be decoded
        RuntimeError      : TensorFlow inference error
    """
    _load_resources()

    # Preprocess
    try:
        x = _preprocess_image(image_bytes)
    except Exception as exc:
        raise ValueError(f"Could not decode image: {exc}") from exc

    # Inference
    try:
        preds = _model.predict(x, verbose=0)   # shape: (1, 28)
    except Exception as exc:
        raise RuntimeError(f"Model inference error: {exc}") from exc

    scores: np.ndarray = preds[0]              # shape: (28,)

    # Build label list sorted by confidence descending
    all_preds: list[ClassLabel] = []
    for class_id, confidence in enumerate(scores):
        mapping = _class_map.get(class_id, {"category": "unknown", "subcategory": "unknown"})
        all_preds.append(ClassLabel(
            class_id=class_id,
            category=mapping["category"],
            subcategory=mapping["subcategory"],
            confidence=float(confidence),
        ))

    all_preds.sort(key=lambda x: x["confidence"], reverse=True)

    top = all_preds[0]
    top5 = all_preds[:5]

    logger.info(
        "Classification result: %s / %s (%.1f%% confidence)",
        top["category"], top["subcategory"], top["confidence"] * 100,
    )

    return ClassificationResult(
        top_prediction=top,
        top_5=top5,
        all_predictions=all_preds,
    )
