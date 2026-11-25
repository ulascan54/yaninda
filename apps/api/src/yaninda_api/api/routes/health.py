from fastapi import APIRouter

router = APIRouter(prefix="/health", tags=["health"])


@router.get("")
def health() -> dict[str, str]:
    """Canlılık kontrolü: uygulama süreci ayakta mı? Veritabanına dokunmaz."""
    return {"status": "ok"}
