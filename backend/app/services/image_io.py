from __future__ import annotations

import io

import cv2
import httpx
import numpy as np


def decode_image_bytes(data: bytes) -> np.ndarray:
    arr = np.frombuffer(data, dtype=np.uint8)
    bgr = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if bgr is None:
        raise ValueError("Could not decode image bytes")
    return cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)


async def load_image_from_url(url: str, timeout: float = 30.0) -> np.ndarray:
    async with httpx.AsyncClient(follow_redirects=True) as client:
        r = await client.get(url, timeout=timeout)
        r.raise_for_status()
    return decode_image_bytes(r.content)


async def load_image_from_upload(read_callable) -> np.ndarray:
    data = await read_callable()
    if not data:
        raise ValueError("Empty file")
    return decode_image_bytes(data)
