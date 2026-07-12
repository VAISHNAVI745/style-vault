from typing import Annotated

from fastapi import APIRouter, Depends

from app.deps import get_current_user

router = APIRouter(prefix="/me", tags=["account"])


@router.get("")
def read_me(user: Annotated[dict, Depends(get_current_user)]) -> dict:
    return {
        "uid": user.get("uid"),
        "email": user.get("email"),
        "email_verified": user.get("email_verified"),
    }
