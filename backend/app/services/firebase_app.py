# app/services/firebase_app.py
from __future__ import annotations

import logging
import os
from pathlib import Path

import firebase_admin
from firebase_admin import credentials

from app.config import settings

logger = logging.getLogger(__name__)

_firebase_ready = False


def is_firebase_ready() -> bool:
    """Return True if Firebase Admin SDK has been initialized."""
    return _firebase_ready


def init_firebase() -> None:
    """
    Initialize Firebase Admin SDK once.

    Order of precedence:
    1. FIREBASE_CREDENTIALS_PATH (from settings / .env)
    2. GOOGLE_APPLICATION_CREDENTIALS env var
    If neither is valid, log a warning and leave _firebase_ready = False.
    """
    global _firebase_ready

    # Already initialized
    if firebase_admin._apps:
        _firebase_ready = True
        return

    # 1. Try FIREBASE_CREDENTIALS_PATH from config
    path = settings.firebase_credentials_path
    if path:
        p = Path(path)
        if p.is_file():
            cred = credentials.Certificate(str(p.resolve()))
            firebase_admin.initialize_app(cred)
            _firebase_ready = True
            logger.info("Firebase Admin initialized from FIREBASE_CREDENTIALS_PATH: %s", p)
            return
        logger.warning("FIREBASE_CREDENTIALS_PATH set but file not found: %s", path)

    # 2. Try GOOGLE_APPLICATION_CREDENTIALS environment variable
    gac = os.environ.get("GOOGLE_APPLICATION_CREDENTIALS")
    if gac and Path(gac).is_file():
        firebase_admin.initialize_app()
        _firebase_ready = True
        logger.info("Firebase Admin initialized from GOOGLE_APPLICATION_CREDENTIALS")
        return

    # 3. Nothing worked -> warn; protected routes should fail with 503
    logger.warning(
        "Firebase Admin not configured; protected routes will return 503. "
        "Set FIREBASE_CREDENTIALS_PATH in .env or GOOGLE_APPLICATION_CREDENTIALS."
    )