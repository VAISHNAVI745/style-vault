"""Dominant color extraction using Mini-Batch K-Means with background removal.

Supports two background removal strategies:
  1. Fast heuristic (default): border-pixel sampling + morphological cleanup.
  2. rembg / U²-Net (opt-in): deep learning segmentation for pixel-precise
     foreground extraction. Pass ``use_rembg=True`` and provide
     ``image_bytes`` to enable this path.

Input:  RGB image (numpy array) [+ optional raw bytes for rembg path]
Output: list of dominant colors with names, RGB values, and percentages.
"""
from __future__ import annotations

import logging
from typing import Any

import cv2
import numpy as np
from sklearn.cluster import MiniBatchKMeans

logger = logging.getLogger(__name__)

# ── Color name lookup table ──────────────────────────────────────────────────

_COLOR_TABLE: list[tuple[str, tuple[int, int, int]]] = [
    ("Black",       (0, 0, 0)),
    ("Charcoal",    (54, 54, 54)),
    ("Dark Grey",   (85, 85, 85)),
    ("Grey",        (128, 128, 128)),
    ("Light Grey",  (192, 192, 192)),
    ("Silver",      (211, 211, 211)),
    ("Off-White",   (240, 234, 225)),
    ("White",       (255, 255, 255)),
    ("Ivory",       (255, 255, 240)),
    ("Cream",       (255, 253, 208)),
    ("Beige",       (245, 222, 179)),
    ("Khaki",       (195, 176, 145)),
    ("Tan",         (210, 180, 140)),
    ("Camel",       (193, 154, 107)),
    ("Sand",        (194, 178, 128)),
    ("Brown",       (139, 90, 43)),
    ("Dark Brown",  (92, 64, 51)),
    ("Chocolate",   (123, 63, 0)),
    ("Coffee",      (111, 78, 55)),
    ("Rust",        (183, 65, 14)),
    ("Burnt Orange", (191, 87, 0)),
    ("Terracotta",  (204, 78, 92)),
    ("Red",         (220, 20, 20)),
    ("Crimson",     (180, 20, 40)),
    ("Scarlet",     (255, 36, 0)),
    ("Maroon",      (128, 0, 0)),
    ("Burgundy",    (128, 0, 32)),
    ("Wine",        (114, 47, 55)),
    ("Rose",        (255, 0, 127)),
    ("Coral",       (255, 127, 80)),
    ("Salmon",      (250, 128, 114)),
    ("Pink",        (255, 192, 203)),
    ("Hot Pink",    (255, 105, 180)),
    ("Blush",       (222, 161, 160)),
    ("Magenta",     (255, 0, 255)),
    ("Fuchsia",     (255, 0, 128)),
    ("Mauve",       (224, 176, 255)),
    ("Orange",      (255, 165, 0)),
    ("Peach",       (255, 218, 185)),
    ("Apricot",     (251, 206, 177)),
    ("Tangerine",   (255, 140, 0)),
    ("Yellow",      (255, 255, 0)),
    ("Gold",        (255, 215, 0)),
    ("Mustard",     (226, 185, 0)),
    ("Lemon",       (255, 247, 0)),
    ("Pale Yellow", (255, 255, 153)),
    ("Green",       (0, 128, 0)),
    ("Dark Green",  (0, 100, 0)),
    ("Forest Green",(34, 139, 34)),
    ("Olive",       (128, 128, 0)),
    ("Sage",        (180, 200, 170)),
    ("Mint",        (152, 255, 152)),
    ("Lime",        (50, 205, 50)),
    ("Emerald",     (0, 155, 119)),
    ("Teal",        (0, 128, 128)),
    ("Sea Green",   (46, 139, 87)),
    ("Blue",        (0, 0, 255)),
    ("Light Blue",  (135, 206, 250)),
    ("Sky Blue",    (135, 206, 235)),
    ("Baby Blue",   (173, 216, 230)),
    ("Powder Blue", (176, 224, 230)),
    ("Navy",        (0, 0, 128)),
    ("Royal Blue",  (65, 105, 225)),
    ("Cobalt",      (0, 71, 171)),
    ("Indigo",      (75, 0, 130)),
    ("Denim",       (21, 96, 189)),
    ("Slate Blue",  (106, 90, 205)),
    ("Steel Blue",  (70, 130, 180)),
    ("Aqua",        (0, 255, 255)),
    ("Turquoise",   (64, 224, 208)),
    ("Cyan",        (0, 200, 200)),
    ("Purple",      (128, 0, 128)),
    ("Lavender",    (200, 162, 200)),
    ("Lilac",       (200, 162, 200)),
    ("Violet",      (127, 0, 255)),
    ("Plum",        (142, 69, 133)),
    ("Eggplant",    (97, 64, 81)),
    ("Orchid",      (218, 112, 214)),
]

# Pre-compute as numpy array for vectorised lookup
_CT_NAMES  = [n for n, _ in _COLOR_TABLE]
_CT_RGB    = np.array([c for _, c in _COLOR_TABLE], dtype=np.float32)
_CT_WEIGHT = np.array([0.30, 0.59, 0.11], dtype=np.float32)


def _closest_color_name(r: int, g: int, b: int) -> str:
    """Vectorised closest-color lookup."""
    pixel = np.array([r, g, b], dtype=np.float32)
    diffs = (_CT_RGB - pixel) * _CT_WEIGHT
    dists = (diffs ** 2).sum(axis=1)
    return _CT_NAMES[int(np.argmin(dists))]


def _hex_from_rgb(r: int, g: int, b: int) -> str:
    return f"#{r:02x}{g:02x}{b:02x}"


# ── Fast background removal ─────────────────────────────────────────────────


def _remove_background_fast(img: np.ndarray) -> np.ndarray:
    """Fast background removal using border pixel sampling.

    Returns a boolean mask (H x W) where True = foreground.
    """
    h, w = img.shape[:2]
    bw = max(int(min(h, w) * 0.15), 4)

    # Collect border + corner pixels
    border = np.vstack([
        img[:bw, :].reshape(-1, 3),       # top
        img[h - bw:, :].reshape(-1, 3),    # bottom
        img[:, :bw].reshape(-1, 3),        # left
        img[:, w - bw:].reshape(-1, 3),    # right
    ]).astype(np.float32)

    # Quick K-Means on border to find up to 2 background colors
    n_unique = min(2, len(np.unique(border.astype(np.uint8), axis=0)))
    if n_unique < 1:
        n_unique = 1

    bg_km = MiniBatchKMeans(n_clusters=n_unique, n_init=1, max_iter=30,
                            batch_size=min(500, border.shape[0]), random_state=0)
    bg_km.fit(border)
    bg_centers = bg_km.cluster_centers_

    # Distance of every pixel to nearest background color
    pixels = img.reshape(-1, 3).astype(np.float32)
    min_dist = np.full(pixels.shape[0], np.inf, dtype=np.float32)
    for center in bg_centers:
        dists = np.sqrt(((pixels - center) ** 2).sum(axis=1))
        np.minimum(min_dist, dists, out=min_dist)

    fg_mask = (min_dist > 40.0).reshape(h, w)

    # Quick morphological cleanup
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
    fg_u8 = fg_mask.astype(np.uint8) * 255
    fg_u8 = cv2.morphologyEx(fg_u8, cv2.MORPH_CLOSE, kernel, iterations=1)
    fg_u8 = cv2.morphologyEx(fg_u8, cv2.MORPH_OPEN, kernel, iterations=1)
    fg_mask = fg_u8 > 0

    # Validate
    total = h * w
    fg_count = fg_mask.sum()
    if fg_count < total * 0.03 or fg_count > total * 0.92:
        # Fallback: centre 50%
        fg_mask = np.zeros((h, w), dtype=bool)
        my, mx = int(h * 0.25), int(w * 0.25)
        fg_mask[my:h - my, mx:w - mx] = True

    return fg_mask


# ── Main extraction ──────────────────────────────────────────────────────────


def extract_dominant_colors(
    rgb: np.ndarray,
    k: int = 5,
    resize_dim: int = 100,
    use_rembg: bool = False,
    image_bytes: bytes | None = None,
) -> dict[str, Any]:
    """Extract dominant colors from a clothing/footwear/jewellery image.

    Parameters
    ----------
    rgb : np.ndarray
        RGB image array (H×W×3, uint8).
    k : int
        Number of dominant colors to extract (1–10).
    resize_dim : int
        Side length to resize to before processing (lower = faster).
    use_rembg : bool
        When True, use rembg (U²-Net) for background removal instead of
        the fast border-sampling heuristic. Requires ``image_bytes``.
        Falls back to heuristic if rembg fails or is not installed.
    image_bytes : bytes | None
        Original raw image bytes — required only when ``use_rembg=True``.
    """
    h, w = rgb.shape[:2]
    if h < 16 or w < 16:
        raise ValueError("Image too small for color extraction")

    # 1. Resize small for speed
    resized = cv2.resize(rgb, (resize_dim, resize_dim), interpolation=cv2.INTER_AREA)

    # 2. Remove background — rembg path (opt-in) or fast heuristic (default)
    fg_mask: np.ndarray | None = None

    if use_rembg and image_bytes:
        try:
            from app.services.background_removal import remove_background
            rembg_result = remove_background(image_bytes)
            # Resize the returned mask to match our working resolution
            orig_mask_u8 = rembg_result["foreground_mask"].astype(np.uint8) * 255
            resized_mask_u8 = cv2.resize(
                orig_mask_u8, (resize_dim, resize_dim), interpolation=cv2.INTER_NEAREST
            )
            fg_mask = resized_mask_u8 > 0
            logger.info("Using rembg foreground mask (%.1f%% fg)",
                        fg_mask.sum() / fg_mask.size * 100)
        except Exception as exc:
            logger.warning("rembg failed, falling back to heuristic: %s", exc)

    if fg_mask is None:
        fg_mask = _remove_background_fast(resized)

    fg_pixels = resized[fg_mask].astype(np.float32)

    if fg_pixels.shape[0] < 10:
        fg_pixels = resized.reshape(-1, 3).astype(np.float32)

    # 3. Clamp k
    n_unique = min(len(np.unique(fg_pixels.astype(np.uint8), axis=0)), fg_pixels.shape[0])
    effective_k = max(1, min(k, n_unique))

    # 4. Fast MiniBatchKMeans
    kmeans = MiniBatchKMeans(
        n_clusters=effective_k,
        n_init=3,
        max_iter=50,
        batch_size=min(1000, fg_pixels.shape[0]),
        random_state=42,
    )
    kmeans.fit(fg_pixels)

    # 5. Build results
    labels = kmeans.labels_
    counts = np.bincount(labels, minlength=effective_k)
    percentages = (counts / counts.sum() * 100).astype(float)
    order = np.argsort(-percentages)

    colors = []
    dominant_names = []
    rgb_values = []

    for idx in order:
        center = kmeans.cluster_centers_[idx]
        r, g, b = int(round(center[0])), int(round(center[1])), int(round(center[2]))
        name = _closest_color_name(r, g, b)
        pct = round(float(percentages[idx]), 1)

        colors.append({
            "name": name,
            "rgb": [r, g, b],
            "hex": _hex_from_rgb(r, g, b),
            "percentage": pct,
        })
        dominant_names.append(name)
        rgb_values.append([r, g, b])

    logger.info("Color extraction: k=%d colors=%s (%.0f fg pixels)",
                effective_k, dominant_names, fg_mask.sum())

    return {
        "dominant_colors": dominant_names,
        "rgb_values": rgb_values,
        "colors": colors,
    }
