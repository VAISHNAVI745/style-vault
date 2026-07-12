import base64
import logging
from typing import Annotated

import httpx
from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from pydantic import BaseModel, HttpUrl

from app.deps import get_current_user
from app.services import analysis_mediapipe
from app.services.background_removal import remove_background
from app.services.color_extraction import extract_dominant_colors
from app.services.image_io import decode_image_bytes

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/analysis", tags=["analysis"])


class ImageUrlBody(BaseModel):
    image_url: HttpUrl


async def _fetch_url_bytes(url: str, timeout: float = 30.0) -> bytes:
    """Download a remote image and return raw bytes."""
    async with httpx.AsyncClient(follow_redirects=True) as client:
        r = await client.get(url, timeout=timeout)
        r.raise_for_status()
    return r.content


@router.post("/body-type")
async def body_type_from_url(
    body: ImageUrlBody,
    _user: Annotated[dict, Depends(get_current_user)],
    gender: str = Query("female", description="User gender for body-type classification"),
) -> dict:
    try:
        content = await _fetch_url_bytes(str(body.image_url))
        rgb = decode_image_bytes(content)
        return analysis_mediapipe.analyze_body_proportions(rgb, gender=gender)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e)) from e
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Could not load image: {e!s}",
        ) from e


@router.post("/body-type/file")
async def body_type_from_file(
    _user: Annotated[dict, Depends(get_current_user)],
    file: UploadFile = File(...),
    gender: str = Query("female", description="User gender for body-type classification"),
) -> dict:
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Expected an image file",
        )
    try:
        data = await file.read()
        rgb = decode_image_bytes(data)
        return analysis_mediapipe.analyze_body_proportions(rgb, gender=gender)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e)) from e
    except Exception as e:
        logger.exception("Body-type analysis failed")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Analysis error: {e!s}",
        ) from e


@router.post("/skin-tone")
async def skin_tone_from_url(
    body: ImageUrlBody,
    _user: Annotated[dict, Depends(get_current_user)],
) -> dict:
    try:
        content = await _fetch_url_bytes(str(body.image_url))
        rgb = decode_image_bytes(content)
        return analysis_mediapipe.analyze_skin_tone_heuristic(rgb)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e)) from e
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Could not load image: {e!s}",
        ) from e


@router.post("/skin-tone/file")
async def skin_tone_from_file(
    _user: Annotated[dict, Depends(get_current_user)],
    file: UploadFile = File(...),
) -> dict:
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Expected an image file",
        )
    try:
        data = await file.read()
        rgb = decode_image_bytes(data)
        return analysis_mediapipe.analyze_skin_tone_heuristic(rgb)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e)) from e
    except Exception as e:
        logger.exception("Skin-tone analysis failed")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Analysis error: {e!s}",
        ) from e


# ─── Dominant Color Extraction ─────────────────────────────────────────────────


@router.post("/colors")
async def colors_from_url(
    body: ImageUrlBody,
    _user: Annotated[dict, Depends(get_current_user)],
    k: int = Query(5, ge=1, le=10, description="Number of dominant colors to extract"),
    use_rembg: bool = Query(False, description="Use U²-Net (rembg) for background removal"),
) -> dict:
    try:
        content = await _fetch_url_bytes(str(body.image_url))
        rgb = decode_image_bytes(content)
        return extract_dominant_colors(rgb, k=k, use_rembg=use_rembg, image_bytes=content)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e)) from e
    except Exception as e:
        logger.exception("Color extraction failed")
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Could not process image: {e!s}",
        ) from e


@router.post("/colors/file")
async def colors_from_file(
    _user: Annotated[dict, Depends(get_current_user)],
    file: UploadFile = File(...),
    k: int = Query(5, ge=1, le=10, description="Number of dominant colors to extract"),
    use_rembg: bool = Query(False, description="Use U²-Net (rembg) for background removal"),
) -> dict:
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Expected an image file",
        )
    try:
        data = await file.read()
        rgb = decode_image_bytes(data)
        return extract_dominant_colors(rgb, k=k, use_rembg=use_rembg, image_bytes=data)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e)) from e
    except Exception as e:
        logger.exception("Color extraction failed")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Analysis error: {e!s}",
        ) from e


# ─── Background Removal ────────────────────────────────────────────────────────


def _build_bg_response(result: dict) -> dict:
    """Encode RGBA ndarray as base64 PNG and return the API response dict."""
    import io
    from PIL import Image as _PILImage

    pil_out = _PILImage.fromarray(result["rgba_image"], mode="RGBA")
    buf = io.BytesIO()
    pil_out.save(buf, format="PNG")
    image_b64 = base64.b64encode(buf.getvalue()).decode("utf-8")

    return {
        "status": result["status"],
        "foreground_pixels": result["foreground_pixels"],
        "image_type": result["image_type"],
        "width": result["width"],
        "height": result["height"],
        "foreground_pixel_count": result["foreground_pixel_count"],
        "total_pixel_count": result["total_pixel_count"],
        "foreground_ratio": result["foreground_ratio"],
        "image_base64": image_b64,
    }


@router.post("/remove-background/file")
async def remove_background_from_file(
    _user: Annotated[dict, Depends(get_current_user)],
    file: UploadFile = File(...),
    model: str = Query(
        "u2net",
        description="rembg model: u2net (default), u2net_cloth_seg, isnet-general-use",
    ),
) -> dict:
    """Remove background from an uploaded image using U²-Net segmentation.

    Returns JSON with metadata and the RGBA result encoded as base64 PNG.
    """
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Expected an image file (JPG or PNG)",
        )
    try:
        data = await file.read()
        result = remove_background(data, model=model)
        return _build_bg_response(result)
    except ImportError as e:
        raise HTTPException(
            status_code=status.HTTP_501_NOT_IMPLEMENTED,
            detail=str(e),
        ) from e
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e)) from e
    except Exception as e:
        logger.exception("Background removal failed")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Background removal error: {e!s}",
        ) from e


@router.post("/remove-background/url")
async def remove_background_from_url(
    body: ImageUrlBody,
    _user: Annotated[dict, Depends(get_current_user)],
    model: str = Query(
        "u2net",
        description="rembg model: u2net (default), u2net_cloth_seg, isnet-general-use",
    ),
) -> dict:
    """Remove background from a remote image URL using U²-Net segmentation.

    Returns JSON with metadata and the RGBA result encoded as base64 PNG.
    """
    try:
        content = await _fetch_url_bytes(str(body.image_url))
        result = remove_background(content, model=model)
        return _build_bg_response(result)
    except ImportError as e:
        raise HTTPException(
            status_code=status.HTTP_501_NOT_IMPLEMENTED,
            detail=str(e),
        ) from e
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e)) from e
    except Exception as e:
        logger.exception("Background removal failed")
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Could not process image: {e!s}",
        ) from e
