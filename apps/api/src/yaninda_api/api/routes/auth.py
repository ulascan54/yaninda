from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from yaninda_api.api.deps import CurrentUser, DbSession
from yaninda_api.core.security import hash_password, verify_password
from yaninda_api.models import User, UserRole
from yaninda_api.schemas.auth import (
    LoginRequest,
    RefreshRequest,
    RegisterRequest,
    TokenResponse,
    UserOut,
)
from yaninda_api.services.sessions import (
    InvalidRefreshToken,
    issue_tokens,
    revoke_refresh_token,
    rotate_refresh_token,
)

router = APIRouter(tags=["auth"])


def _normalize_email(email: str) -> str:
    return email.strip().lower()


@router.post("/auth/register", status_code=status.HTTP_201_CREATED)
def register(body: RegisterRequest, db: DbSession) -> TokenResponse:
    """Aile bireyi hesabı oluşturur. Yaşlı birey hesapları yalnızca davet koduyla oluşur."""
    user = User(
        role=UserRole.FAMILY,
        email=_normalize_email(body.email),
        password_hash=hash_password(body.password),
        display_name=body.display_name,
    )
    db.add(user)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Bu e-posta adresiyle kayıtlı bir hesap var.",
        ) from None
    tokens = issue_tokens(db, user)
    db.commit()
    return tokens


@router.post("/auth/login")
def login(body: LoginRequest, db: DbSession) -> TokenResponse:
    user = db.scalars(select(User).where(User.email == _normalize_email(body.email))).one_or_none()
    # Kullanıcı yoksa da parola doğrulaması yapılır (zamanlama ile hesap varlığı sızmasın).
    if not verify_password(body.password, user.password_hash if user else None) or user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="E-posta veya parola hatalı.",
        )
    tokens = issue_tokens(db, user)
    db.commit()
    return tokens


@router.post("/auth/refresh")
def refresh(body: RefreshRequest, db: DbSession) -> TokenResponse:
    try:
        return rotate_refresh_token(db, body.refresh_token)
    except InvalidRefreshToken:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Oturum geçersiz veya süresi dolmuş.",
        ) from None


@router.post("/auth/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(body: RefreshRequest, db: DbSession) -> None:
    revoke_refresh_token(db, body.refresh_token)


@router.get("/me")
def me(user: CurrentUser) -> UserOut:
    return UserOut.model_validate(user)
