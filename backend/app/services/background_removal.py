"""Background removal service using rembg (U²-Net segmentation).

Isolates foreground fashion items (clothing, footwear, accessories) from
the background in user-uploaded images, producing an RGBA image with a
fully transparent background.

Workflow:
  1. Accept raw image bytes (JPG or PNG)
  2. Apply rembg.remove() for U²-Net segmentation
  3. Convert PIL RGBA → NumPy (H×W×4)
  4. Derive a boolean foreground mask from the alpha channel (alpha > 0)
  5. Return processed image data and metadata

Output dict keys:
  status              → "background_removed"
  foreground_pixels   → "extracted"
  image_type          → "RGBA"
  rgba_image          → np.ndarray shape (H, W, 4), dtype uint8
  foreground_mask     → np.ndarray shape (H, W), dtype bool
  width               → int
  height              → int
  foreground_pixel_count  → int
  total_pixel_count       → int
  foreground_ratio        → float  (0.0–1.0)
"""
from __future__ import annotations

import io
import logging
from typing import Any

import numpy as np

logger = logging.getLogger(__name__)

# ── Lazy rembg import (graceful degradation if not installed) ─────────────────

_rembg_available: bool | None = None  # None = not yet checked


def _is_rembg_available() -> bool:
    global _rembg_available
    if _rembg_available is None:
        try:
            import rembg  # noqa: F401
            _rembg_available = True
            logger.info("rembg is available — U²-Net background removal enabled")
        except ImportError:
            _rembg_available = False
            logger.warning(
                "rembg not installed — background removal will raise ImportError. "
                "Run: pip install rembg onnxruntime"
            )
    return _rembg_available


# ── Core removal function ─────────────────────────────────────────────────────


def remove_background(
    image_bytes: bytes,
    model: str = "u2net",
    alpha_threshold: int = 10,
) -> dict[str, Any]:
    """Remove background from image bytes using U²-Net (rembg).

    Parameters
    ----------
    image_bytes : bytes
        Raw bytes of a JPG or PNG image.
    model : str
        rembg model name. "u2net" (default) is the general-purpose model.
        Other options: "u2net_cloth_seg", "isnet-general-use".
    alpha_threshold : int
        Pixels with alpha > this value are considered foreground (0–255).

    Returns
    -------
    dict with keys described in module docstring.

    Raises
    ------
    ImportError
        If rembg / onnxruntime is not installed.
    ValueError
        If the image bytes cannot be decoded.
    RuntimeError
        If rembg segmentation fails unexpectedly.
    """
    if not _is_rembg_available():
        raise ImportError(
            "rembg is not installed. "
            "Install it with: pip install rembg onnxruntime"
        )

    try:
        import rembg
        from PIL import Image as _PILImage
    except ImportError as exc:
        raise ImportError("rembg or Pillow not available") from exc

    if not image_bytes:
        raise ValueError("image_bytes is empty")

    # ── 1. Run rembg segmentation ─────────────────────────────────────────────
    logger.info("Running rembg background removal (model=%s)", model)
    try:
        output_bytes: bytes = rembg.remove(
            image_bytes,
            model=model,       # selects the onnx model
            alpha_matting=False,  # faster; enable for fine edge detail
        )
    except Exception as exc:
        raise RuntimeError(f"rembg segmentation failed: {exc}") from exc

    # ── 2. Decode result as RGBA PIL Image ────────────────────────────────────
    try:
        pil_img = _PILImage.open(io.BytesIO(output_bytes)).convert("RGBA")
    except Exception as exc:
        raise RuntimeError(f"Could not decode rembg output: {exc}") from exc

    # ── 3. Convert to NumPy (H×W×4) ──────────────────────────────────────────
    rgba: np.ndarray = np.array(pil_img, dtype=np.uint8)   # shape (H, W, 4)
    h, w = rgba.shape[:2]

    # ── 4. Build foreground mask from alpha channel ───────────────────────────
    alpha_channel: np.ndarray = rgba[:, :, 3]              # (H, W)
    fg_mask: np.ndarray = alpha_channel > alpha_threshold  # bool (H, W)

    fg_count = int(fg_mask.sum())
    total = h * w

    logger.info(
        "Background removal complete — %d/%d px foreground (%.1f%%)",
        fg_count, total, fg_count / max(total, 1) * 100,
    )

    return {
        "status": "background_removed",
        "foreground_pixels": "extracted",
        "image_type": "RGBA",
        "rgba_image": rgba,
        "foreground_mask": fg_mask,
        "width": w,
        "height": h,
        "foreground_pixel_count": fg_count,
        "total_pixel_count": total,
        "foreground_ratio": round(fg_count / max(total, 1), 4),
    }


def remove_background_to_png_bytes(
    image_bytes: bytes,
    model: str = "u2net",
) -> bytes:
    """Convenience wrapper — returns PNG bytes of the RGBA result.

    Useful for storing the processed image or returning it as a download.
    """
    result = remove_background(image_bytes, model=model)
    from PIL import Image as _PILImage

    pil_out = _PILImage.fromarray(result["rgba_image"], mode="RGBA")
    buf = io.BytesIO()
    pil_out.save(buf, format="PNG")
    return buf.getvalue()


def get_foreground_rgb_pixels(image_bytes: bytes) -> np.ndarray:
    """Extract only the foreground RGB pixels as a flat (N, 3) array.

    Useful as a drop-in replacement for the heuristic mask in color extraction.
    Foreground alpha > 10 pixels only.
    """
    result = remove_background(image_bytes)
    rgba = result["rgba_image"]      # (H, W, 4)
    mask = result["foreground_mask"] # (H, W) bool
    rgb = rgba[:, :, :3]             # (H, W, 3)
    return rgb[mask]                 # (N, 3)
