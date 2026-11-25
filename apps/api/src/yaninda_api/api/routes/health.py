import logging
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from yaninda_api.db.session import check_database, get_db

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/health", tags=["health"])


@router.get("")
def health() -> dict[str, str]:
    """Canlılık kontrolü: uygulama süreci ayakta mı? Veritabanına dokunmaz."""
    return {"status": "ok"}


@router.get("/db")
def health_db(db: Annotated[Session, Depends(get_db)]) -> dict[str, str]:
    """Hazırlık kontrolü: PostgreSQL bağlantısı çalışıyor mu?"""
    try:
        check_database(db)
    except SQLAlchemyError as exc:
        # Bağlantı ayrıntıları (parola vb.) yanıta sızmasın diye yalnızca log'a yazılır.
        logger.warning("Veritabanı sağlık kontrolü başarısız: %s", exc.__class__.__name__)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={"status": "error", "database": "unreachable"},
        ) from exc
    return {"status": "ok", "database": "ok"}
