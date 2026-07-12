from fastapi import APIRouter

from app.services.firebase_app import is_firebase_ready

router = APIRouter(tags=["health"])


@router.get("/health")
def health() -> dict:
    return {"status": "ok", "firebase": is_firebase_ready()}
