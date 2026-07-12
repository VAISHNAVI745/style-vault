"""
app/routers/classify.py
------------------------
Clothing classification endpoints using the StyleVault Keras model.

Routes:
  POST /api/classify/file   — classify from uploaded image file
  POST /api/classify/url    — classify from a remote image URL

Both require a valid Firebase Bearer token.

Example response:
  {
    "top_prediction": {
      "class_id": 16,
      "category": "clothes",
      "subcategory": "shirt",
      "confidence": 0.923
    },
    "top_5": [...],
    "all_predictions": [...]   // all 28 classes, sorted by confidence
  }
"""

from __future__ import annotations

import logging
from typing import Annotated

import httpx
from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from pydantic import BaseModel, HttpUrl

from app.deps import get_current_user
from app.services.classifier import ClassificationResult, classify_clothing

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/classify", tags=["Clothing Classification"])


# ---------------------------------------------------------------------------
# Response schemas
# ---------------------------------------------------------------------------

class ClassLabelResponse(BaseModel):
    class_id: int
    category: str       # "clothes" | "footwear" | "accessories"
    subcategory: str    # "shirt", "sneakers", "bag", etc.
    confidence: float   # 0.0 – 1.0

    model_config = {"json_schema_extra": {
        "example": {
            "class_id": 16,
            "category": "clothes",
            "subcategory": "shirt",
            "confidence": 0.923,
        }
    }}


class ClassificationResponse(BaseModel):
    top_prediction: ClassLabelResponse
    top_5: list[ClassLabelResponse]
    all_predictions: list[ClassLabelResponse]

    model_config = {"json_schema_extra": {
        "example": {
            "top_prediction": {
                "class_id": 16,
                "category": "clothes",
                "subcategory": "shirt",
                "confidence": 0.923,
            },
            "top_5": [],
            "all_predictions": [],
        }
    }}


class ImageUrlBody(BaseModel):
    image_url: HttpUrl


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

async def _fetch_url_bytes(url: str, timeout: float = 20.0) -> bytes:
    async with httpx.AsyncClient(follow_redirects=True) as client:
        r = await client.get(url, timeout=timeout)
        r.raise_for_status()
    return r.content


def _build_response(result: ClassificationResult) -> ClassificationResponse:
    return ClassificationResponse(
        top_prediction=ClassLabelResponse(**result["top_prediction"]),
        top_5=[ClassLabelResponse(**item) for item in result["top_5"]],
        all_predictions=[ClassLabelResponse(**item) for item in result["all_predictions"]],
    )


# ---------------------------------------------------------------------------
# POST /api/classify/file
# ---------------------------------------------------------------------------

@router.post(
    "/file",
    response_model=ClassificationResponse,
    summary="Classify clothing from an uploaded image",
    description=(
        "Upload an image (JPEG, PNG, WebP…) and receive the predicted clothing category "
        "and subcategory from the 28-class StyleVault Keras model. "
        "Returns top prediction, top-5, and all 28 class scores."
    ),
)
async def classify_from_file(
    _user: Annotated[dict, Depends(get_current_user)],
    file: UploadFile = File(..., description="Image file to classify"),
) -> ClassificationResponse:
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Expected an image file (JPEG, PNG, WebP, etc.)",
        )

    try:
        image_bytes = await file.read()
        result = classify_clothing(image_bytes)
        return _build_response(result)
    except FileNotFoundError as exc:
        logger.error("Model file missing: %s", exc)
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))
    except Exception as exc:
        logger.exception("Classification failed for file upload")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Classification error: {exc!s}",
        )


# ---------------------------------------------------------------------------
# POST /api/classify/url
# ---------------------------------------------------------------------------

@router.post(
    "/url",
    response_model=ClassificationResponse,
    summary="Classify clothing from a remote image URL",
    description=(
        "Provide a public image URL (e.g. Cloudinary URL from your wardrobe) "
        "and receive the predicted clothing classification. "
        "Returns top prediction, top-5, and all 28 class scores."
    ),
)
async def classify_from_url(
    body: ImageUrlBody,
    _user: Annotated[dict, Depends(get_current_user)],
) -> ClassificationResponse:
    try:
        image_bytes = await _fetch_url_bytes(str(body.image_url))
        result = classify_clothing(image_bytes)
        return _build_response(result)
    except httpx.HTTPStatusError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Could not fetch image from URL: {exc.response.status_code}",
        )
    except httpx.RequestError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Network error fetching image: {exc!s}",
        )
    except FileNotFoundError as exc:
        logger.error("Model file missing: %s", exc)
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))
    except Exception as exc:
        logger.exception("Classification failed for URL: %s", body.image_url)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Classification error: {exc!s}",
        )
