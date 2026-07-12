"""
app/routers/weather.py
-----------------------
GET /get-weather?city=<city_name>

Returns real-time weather data enriched with an ML-friendly category.

Example response:
    {
        "city": "Mumbai",
        "temperature": 32.0,
        "condition": "Partly cloudy",
        "weather_category": "hot"
    }
"""

from __future__ import annotations

import logging

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel

from app.services.weather import CityResult, WeatherData, fetch_weather, search_cities

logger = logging.getLogger(__name__)

router = APIRouter(tags=["Weather"])


# ---------------------------------------------------------------------------
# Response schemas
# ---------------------------------------------------------------------------

class WeatherResponse(BaseModel):
    city: str
    temperature: float
    condition: str
    weather_category: str

    model_config = {"json_schema_extra": {
        "example": {
            "city": "Mumbai",
            "temperature": 32.0,
            "condition": "Partly cloudy",
            "weather_category": "hot",
        }
    }}


class CitySuggestion(BaseModel):
    name: str
    region: str
    country: str
    label: str   # formatted display label, e.g. "Mumbai, Maharashtra, India"


# ---------------------------------------------------------------------------
# City autocomplete — call this as the user types
# ---------------------------------------------------------------------------

@router.get(
    "/get-weather/search",
    response_model=list[CitySuggestion],
    summary="Autocomplete city names (WeatherAPI-validated)",
    description=(
        "Returns up to 10 city suggestions matching the query. "
        "All returned names are guaranteed to work with GET /get-weather. "
        "Minimum 2 characters required."
    ),
)
async def search_city(
    q: str = Query(..., min_length=2, description="Partial city name, e.g. 'mum'"),
) -> list[CitySuggestion]:
    try:
        results: list[CityResult] = search_cities(q)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc))

    return [
        CitySuggestion(
            name=r["name"],
            region=r["region"],
            country=r["country"],
            label=", ".join(part for part in [r["name"], r["region"], r["country"]] if part),
        )
        for r in results
    ]


# ---------------------------------------------------------------------------
# Current weather
# ---------------------------------------------------------------------------

@router.get(
    "/get-weather",
    response_model=WeatherResponse,
    summary="Get real-time weather with ML category",
    description=(
        "Fetches current weather for the given city from WeatherAPI.com "
        "and returns temperature, condition, and an ML-friendly category "
        "(`hot` | `cold` | `rainy` | `mild`). "
        "Use /get-weather/search first to get a validated city name."
    ),
)
async def get_weather(
    city: str = Query(
        ...,
        min_length=1,
        description="Exact city name — use /get-weather/search to avoid typos",
        example="Mumbai",
    ),
) -> WeatherResponse:
    try:
        data: WeatherData = fetch_weather(city)
    except ValueError as exc:
        logger.warning("Invalid city requested: %s – %s", city, exc)
        raise HTTPException(status_code=404, detail=str(exc))
    except RuntimeError as exc:
        logger.error("Weather service error for city=%s: %s", city, exc)
        raise HTTPException(status_code=503, detail=str(exc))

    return WeatherResponse(**data)
