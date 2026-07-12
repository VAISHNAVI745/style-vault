"""
app/services/weather.py
-----------------------
Reusable weather service for StyleVault.

• Fetches real-time data from WeatherAPI.com
• Converts raw data into ML-friendly weather categories
• In-memory LRU-style cache (TTL = 10 min) to reduce API calls
• Structured logging for debugging
"""

from __future__ import annotations

import logging
import time
from typing import TypedDict

import httpx

from app.config import settings

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Types
# ---------------------------------------------------------------------------

class CityResult(TypedDict):
    name: str     # city name as WeatherAPI knows it
    region: str   # state / region
    country: str  # country


class WeatherData(TypedDict):
    city: str
    temperature: float          # °C
    condition: str              # human-readable, e.g. "Partly cloudy"
    weather_category: str       # hot | cold | rainy | mild


# ---------------------------------------------------------------------------
# Cache (simple in-memory dict keyed by city.lower())
# ---------------------------------------------------------------------------

_CACHE_TTL_SECONDS = 600        # 10 minutes

_cache: dict[str, tuple[WeatherData, float]] = {}   # city → (data, timestamp)


def _get_cached(city_key: str) -> WeatherData | None:
    entry = _cache.get(city_key)
    if entry is None:
        return None
    data, ts = entry
    if time.monotonic() - ts > _CACHE_TTL_SECONDS:
        del _cache[city_key]
        return None
    logger.debug("Cache hit for city=%s", city_key)
    return data


def _set_cache(city_key: str, data: WeatherData) -> None:
    _cache[city_key] = (data, time.monotonic())


# ---------------------------------------------------------------------------
# Category mapping (ML-friendly)
# ---------------------------------------------------------------------------

def categorize_weather(temperature: float, condition: str) -> str:
    """
    Convert raw weather values into a single ML-friendly category.

    Rules (evaluated in order):
        rainy  → condition text contains the word "rain" (case-insensitive)
        hot    → temperature > 30 °C
        cold   → temperature < 15 °C
        mild   → everything else
    """
    if "rain" in condition.lower():
        return "rainy"
    if temperature > 30:
        return "hot"
    if temperature < 15:
        return "cold"
    return "mild"


# ---------------------------------------------------------------------------
# Core fetch function
# ---------------------------------------------------------------------------

def fetch_weather(city: str) -> WeatherData:
    """
    Fetch real-time weather for *city* from WeatherAPI.com.

    Returns a :class:`WeatherData` dict ready for direct use as ML input.

    Raises:
        ValueError  – city not found / invalid city name
        RuntimeError – API key missing or upstream API failure
    """
    if not settings.weather_api_key:
        raise RuntimeError(
            "WEATHER_API_KEY is not set. "
            "Add it to your .env file and restart the server."
        )

    city_key = city.strip().lower()
    if not city_key:
        raise ValueError("City name must not be empty.")

    # Return from cache if fresh
    cached = _get_cached(city_key)
    if cached is not None:
        return cached

    url = "https://api.weatherapi.com/v1/current.json"
    params = {"key": settings.weather_api_key, "q": city_key, "aqi": "no"}

    logger.info("Fetching weather from WeatherAPI for city=%s", city_key)

    try:
        with httpx.Client(timeout=10.0) as client:
            response = client.get(url, params=params)
    except httpx.RequestError as exc:
        logger.error("Network error while contacting WeatherAPI: %s", exc)
        raise RuntimeError(f"Network error: {exc}") from exc

    # WeatherAPI returns 400 for invalid city names
    if response.status_code == 400:
        payload = response.json()
        err_msg = payload.get("error", {}).get("message", "Invalid city.")
        logger.warning("WeatherAPI bad request for city=%s: %s", city_key, err_msg)
        raise ValueError(f"City not found: '{city}'. {err_msg}")

    if response.status_code == 401:
        raise RuntimeError("WeatherAPI returned 401 Unauthorized. Check your API key.")

    if not response.is_success:
        logger.error(
            "WeatherAPI error %s for city=%s: %s",
            response.status_code, city_key, response.text,
        )
        raise RuntimeError(
            f"WeatherAPI returned HTTP {response.status_code}. "
            "Please try again later."
        )

    payload = response.json()
    logger.debug("WeatherAPI raw response for %s: %s", city_key, payload)

    # Extract fields
    temperature: float = payload["current"]["temp_c"]
    condition: str = payload["current"]["condition"]["text"]
    resolved_city: str = payload["location"]["name"]

    category = categorize_weather(temperature, condition)

    result: WeatherData = {
        "city": resolved_city,
        "temperature": temperature,
        "condition": condition,
        "weather_category": category,
    }

    _set_cache(city_key, result)
    logger.info(
        "Weather fetched: city=%s temp=%.1f°C condition=%s category=%s",
        resolved_city, temperature, condition, category,
    )
    return result

# ---------------------------------------------------------------------------
# City search / autocomplete
# ---------------------------------------------------------------------------

def search_cities(query: str) -> list[CityResult]:
    """
    Return a list of matching cities from WeatherAPI's autocomplete endpoint.
    The results are city names that WeatherAPI can look up without error,
    so using one of these names for fetch_weather() will never return 400.

    Args:
        query: partial city name typed by the user (min 2 chars recommended)

    Returns:
        List of up to 10 CityResult dicts: {name, region, country}
    """
    if not settings.weather_api_key:
        raise RuntimeError("WEATHER_API_KEY is not configured.")

    q = query.strip()
    if len(q) < 2:
        return []

    url = "https://api.weatherapi.com/v1/search.json"
    params = {"key": settings.weather_api_key, "q": q}

    try:
        with httpx.Client(timeout=5.0) as client:
            response = client.get(url, params=params)
    except httpx.RequestError as exc:
        logger.warning("City search network error: %s", exc)
        return []

    if not response.is_success:
        logger.warning("City search API error %s for query=%s", response.status_code, q)
        return []

    locations = response.json()        # list of {id, name, region, country, lat, lon, ...}
    results: list[CityResult] = []
    for loc in locations[:10]:         # cap at 10 suggestions
        results.append(CityResult(
            name=loc.get("name", ""),
            region=loc.get("region", ""),
            country=loc.get("country", ""),
        ))
    logger.debug("City search query=%r -> %d results", q, len(results))
    return results
