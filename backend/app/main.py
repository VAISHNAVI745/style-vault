# app/main.py

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.routers import analysis, classify, health, me, outfit, weather
from app.services.firebase_app import init_firebase


@asynccontextmanager
async def lifespan(app: FastAPI):
    """
    Runs once when the app starts and once when it shuts down.
    We initialize Firebase here so all requests can verify ID tokens.
    """
    # Initialize Firebase Admin SDK (using FIREBASE_CREDENTIALS_PATH from .env)
    init_firebase()
    yield
    # If you ever need cleanup code, put it after yield.


app = FastAPI(
    title="StyleVault API",
    description="FastAPI backend: Firebase auth, MediaPipe body and skin heuristics.",
    version="1.0.0",
    lifespan=lifespan,
)

# CORS configuration: read comma-separated origins from settings.cors_origins
# Example in .env:
# CORS_ORIGINS=http://localhost:3000,http://127.0.0.1:3000,http://localhost:8080,http://127.0.0.1:8080,capacitor://localhost
_origins = [o.strip() for o in settings.cors_origins.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=_origins or ["*"],  # fallback to * if env is empty (dev only)
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Routers
app.include_router(health.router)               # /health
app.include_router(me.router, prefix="/api")    # /api/me
app.include_router(analysis.router, prefix="/api")  # /api/analysis/...
app.include_router(weather.router)              # /get-weather  (internal/debug)
app.include_router(outfit.router, prefix="/api")    # /api/outfit/recommend
app.include_router(classify.router, prefix="/api")  # /api/classify/file | /url