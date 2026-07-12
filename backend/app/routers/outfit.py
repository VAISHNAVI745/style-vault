"""
app/routers/outfit.py
-----------------------
POST /api/outfit/recommend

Unified endpoint that:
  1. Fetches real-time weather from WeatherAPI (server-side only)
  2. Converts weather to an ML-friendly category
  3. Runs the outfit recommendation engine with user preferences
  4. Returns a complete outfit suggestion + weather context

The WeatherAPI key is NEVER sent to or visible from the frontend.
The frontend only sends city + preferences and receives outfit suggestions.
"""

from __future__ import annotations

import logging
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.deps import get_current_user
from app.services.outfit_recommender import OutfitItem, OutfitSuggestion, recommend_outfit
from app.services.weather import WeatherData, fetch_weather

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/outfit", tags=["Outfit Recommendation"])


# ---------------------------------------------------------------------------
# Request schema
# ---------------------------------------------------------------------------

class OutfitRequest(BaseModel):
    city: str = Field(..., min_length=1, description="City name for real-time weather lookup", example="Mumbai")
    occasion: str = Field("casual", description="Event/context", example="office")
    venue: str = Field("city", description="Venue type: indoor, outdoor, beach …", example="indoor")
    crowd: str = Field("social", description="Crowd type: intimate, professional, festive …", example="professional")
    color_palette: str = Field("neutrals", description="Preferred colour palette", example="pastels")
    custom_color: str = Field("", description="Custom colour for monochrome palette", example="Cobalt Blue")
    body_type: str = Field("", description="Body type from MediaPipe analysis (optional)", example="hourglass")
    skin_tone: str = Field("", description="Skin tone from analysis (optional)", example="warm medium")

    model_config = {"json_schema_extra": {
        "example": {
            "city": "Mumbai",
            "occasion": "office",
            "venue": "indoor",
            "crowd": "professional",
            "color_palette": "neutrals",
            "custom_color": "",
            "body_type": "hourglass",
            "skin_tone": "warm medium",
        }
    }}


# ---------------------------------------------------------------------------
# Response schema
# ---------------------------------------------------------------------------

class OutfitItemResponse(BaseModel):
    category: str
    suggestion: str
    reason: str


class WeatherContext(BaseModel):
    city: str
    temperature: float
    condition: str
    weather_category: str


class OutfitRecommendationResponse(BaseModel):
    weather: WeatherContext
    style_tier: str          # ML model output: "Light / Casual", "Smart-Casual / Semi-formal", "Formal / Festive"
    style_tier_id: int       # raw class: 0, 1, or 2
    confidence: float        # model prediction confidence (0-1)
    top_wear: OutfitItemResponse
    bottom_wear: OutfitItemResponse
    footwear: OutfitItemResponse
    accessory: OutfitItemResponse
    outerwear: OutfitItemResponse | None = None
    style_tip: str
    weather_note: str
    ml_inputs: dict  # structured inputs suitable for a downstream ML model

    model_config = {"json_schema_extra": {
        "example": {
            "weather": {
                "city": "Mumbai",
                "temperature": 32.0,
                "condition": "Partly cloudy",
                "weather_category": "hot",
            },
            "top_wear": {
                "category": "Top Wear",
                "suggestion": "Crisp White Linen Shirt",
                "reason": "Chosen for office in hot (light & breathable) weather.",
            },
            "bottom_wear": {
                "category": "Bottom Wear",
                "suggestion": "Slim Beige Chinos",
                "reason": "Chosen for office in hot (light & breathable) weather.",
            },
            "footwear": {
                "category": "Footwear",
                "suggestion": "Tan Loafers",
                "reason": "Chosen for office in hot (light & breathable) weather.",
            },
            "accessory": {
                "category": "Accessory",
                "suggestion": "Leather Watch",
                "reason": "Chosen for office in hot (light & breathable) weather.",
            },
            "outerwear": None,
            "style_tip": "Stick to whites, beiges, greys and blacks — mix textures instead of colours.",
            "weather_note": "It's hot outside — prioritise lightweight, breathable fabrics.",
            "ml_inputs": {
                "weather_category": "hot",
                "temperature": 32.0,
                "occasion": "office",
                "venue": "indoor",
                "crowd": "professional",
                "color_palette": "neutrals",
                "body_type": "hourglass",
                "skin_tone": "warm medium",
            },
        }
    }}


# ---------------------------------------------------------------------------
# Endpoint
# ---------------------------------------------------------------------------

@router.post(
    "/recommend",
    response_model=OutfitRecommendationResponse,
    summary="Get an AI outfit recommendation based on weather + preferences",
    description=(
        "Fetches real-time weather for the given city **server-side** "
        "(the WeatherAPI key is never exposed to the frontend), "
        "then recommends a complete outfit based on the weather and user preferences.\n\n"
        "The `ml_inputs` field in the response contains all features in a "
        "structured, normalised format suitable for feeding into any downstream ML model."
    ),
)
async def recommend(
    body: OutfitRequest,
    _user: Annotated[dict, Depends(get_current_user)],
) -> OutfitRecommendationResponse:
    """
    Unified weather-aware outfit recommendation endpoint.

    Flow:
      city → [backend] WeatherAPI → weather_category
      weather_category + preferences → outfit engine → suggestions
    """
    # ── 1. Fetch weather (API key stays server-side) ──────────────────────
    try:
        weather: WeatherData = fetch_weather(body.city)
    except ValueError as exc:
        logger.warning("Invalid city '%s': %s", body.city, exc)
        raise HTTPException(status_code=404, detail=str(exc))
    except RuntimeError as exc:
        logger.error("Weather service error: %s", exc)
        raise HTTPException(status_code=503, detail=str(exc))

    # ── 2. Run outfit recommendation engine ──────────────────────────────
    try:
        suggestion: OutfitSuggestion = recommend_outfit(
            weather_category=weather["weather_category"],
            occasion=body.occasion,
            venue=body.venue,
            crowd=body.crowd,
            color_palette=body.color_palette,
            custom_color=body.custom_color,
            body_type=body.body_type,
            skin_tone=body.skin_tone,
        )
    except Exception as exc:
        logger.exception("Outfit recommendation engine error")
        raise HTTPException(status_code=500, detail=f"Recommendation error: {exc!s}")

    # ── 3. Build ML-friendly input dict (for downstream model / logging) ─
    ml_inputs = {
        "weather_category": weather["weather_category"],
        "temperature": weather["temperature"],
        "condition": weather["condition"],
        "occasion": body.occasion,
        "venue": body.venue,
        "crowd": body.crowd,
        "color_palette": body.color_palette,
        "body_type": body.body_type,
        "skin_tone": body.skin_tone,
    }

    logger.info("Outfit recommended | city=%s weather=%s occasion=%s",
                weather["city"], weather["weather_category"], body.occasion)

    def _to_response(item) -> OutfitItemResponse:
        return OutfitItemResponse(**item)

    return OutfitRecommendationResponse(
        weather=WeatherContext(**weather),
        style_tier=suggestion["style_tier"],
        style_tier_id=suggestion["style_tier_id"],
        confidence=suggestion["confidence"],
        top_wear=_to_response(suggestion["top_wear"]),
        bottom_wear=_to_response(suggestion["bottom_wear"]),
        footwear=_to_response(suggestion["footwear"]),
        accessory=_to_response(suggestion["accessory"]),
        outerwear=_to_response(suggestion["outerwear"]) if suggestion["outerwear"] else None,
        style_tip=suggestion["style_tip"],
        weather_note=suggestion["weather_note"],
        ml_inputs=ml_inputs,
    )
