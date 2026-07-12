# app/config.py
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # Where to read environment variables from
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Comma-separated list of origins allowed by CORS.
    # Adjust ports to match your React / Capacitor dev setup.
    cors_origins: str = (
        "http://localhost:3000,"
        "http://127.0.0.1:3000,"
        "http://localhost:5173,"
        "http://127.0.0.1:5173,"
        "http://localhost:5174,"
        "http://127.0.0.1:5174,"
        "http://localhost:8080,"
        "http://127.0.0.1:8080,"
        "http://localhost:8081,"
        "http://127.0.0.1:8081,"
        "capacitor://localhost,"
        "http://localhost"
    )

    # Path to Firebase service account JSON (relative to backend root by default)
    firebase_credentials_path: str | None = "./secrets/firebase-service-account.json"

    # WeatherAPI.com API key  (https://www.weatherapi.com/)
    # Set via WEATHER_API_KEY in your .env file – never hardcode this value.
    weather_api_key: str | None = None


settings = Settings()