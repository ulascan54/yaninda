import uuid
from datetime import timedelta

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from yaninda_api.core.config import get_settings
from yaninda_api.core.security import (
    create_access_token,
    new_refresh_token,
    sha256_hex,
    utcnow,
)
from yaninda_api.models import RefreshSession, User, UserRole
from yaninda_api.schemas.auth import TokenResponse, UserOut


class InvalidRefreshToken(Exception):
    """Refresh token bulunamadı, süresi doldu ya da iptal edildi."""


def _refresh_lifetime(role: UserRole) -> timedelta:
    settings = get_settings()
    days = (
        settings.refresh_token_days_elder
        if role == UserRole.ELDER
        else settings.refresh_token_days_family
    )
    return timedelta(days=days)


def issue_tokens(db: Session, user: User, family_id: uuid.UUID | None = None) -> TokenResponse:
    """Yeni bir oturum (refresh token) ve access token üretir. Commit çağıran tarafa aittir."""
    refresh_token = new_refresh_token()
    db.add(
        RefreshSession(
            user_id=user.id,
            family_id=family_id or uuid.uuid4(),
            token_hash=sha256_hex(refresh_token),
            expires_at=utcnow() + _refresh_lifetime(user.role),
        )
    )
    access_token, expires_in = create_access_token(user.id, user.role.value)
    return TokenResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        expires_in=expires_in,
        user=UserOut.model_validate(user),
    )


def rotate_refresh_token(db: Session, refresh_token: str) -> TokenResponse:
    """Refresh token'ı tek kullanımlık olarak tüketir ve yenisini verir.

    İptal edilmiş bir token yeniden gelirse token çalınmış olabilir: aynı ailedeki tüm
    oturumlar kapatılır ve istek reddedilir.
    """
    now = utcnow()
    # FOR UPDATE: aynı token'la eşzamanlı iki istekten yalnızca biri başarılı olur.
    session = db.scalars(
        select(RefreshSession)
        .where(RefreshSession.token_hash == sha256_hex(refresh_token))
        .with_for_update()
    ).one_or_none()

    if session is None:
        raise InvalidRefreshToken
    if session.revoked_at is not None:
        revoke_family(db, session.family_id)
        db.commit()
        raise InvalidRefreshToken
    if session.expires_at <= now:
        raise InvalidRefreshToken

    user = db.get(User, session.user_id)
    if user is None:
        raise InvalidRefreshToken

    session.revoked_at = now
    tokens = issue_tokens(db, user, family_id=session.family_id)
    db.commit()
    return tokens


def revoke_refresh_token(db: Session, refresh_token: str) -> None:
    """Çıkış: bu cihazın oturum zincirini kapatır. Bilinmeyen token sessizce yok sayılır."""
    session = db.scalars(
        select(RefreshSession).where(RefreshSession.token_hash == sha256_hex(refresh_token))
    ).one_or_none()
    if session is not None:
        revoke_family(db, session.family_id)
        db.commit()


def revoke_family(db: Session, family_id: uuid.UUID) -> None:
    db.execute(
        update(RefreshSession)
        .where(RefreshSession.family_id == family_id, RefreshSession.revoked_at.is_(None))
        .values(revoked_at=utcnow())
    )
