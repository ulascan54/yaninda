from datetime import timedelta

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError

from yaninda_api.api.deps import DbSession, FamilyUser
from yaninda_api.core.config import get_settings
from yaninda_api.core.security import (
    INVITE_CODE_LENGTH,
    format_invite_code,
    new_invite_code,
    normalize_invite_code,
    sha256_hex,
    utcnow,
)
from yaninda_api.models import ElderInvite, User, UserRole
from yaninda_api.schemas.auth import TokenResponse
from yaninda_api.schemas.elder_invites import (
    CreatedInvite,
    CreateInviteRequest,
    InviteCodeRequest,
    InvitePreview,
)
from yaninda_api.services.sessions import issue_tokens

router = APIRouter(prefix="/elder-invites", tags=["elder-invites"])

# Geçersiz, kullanılmış ve süresi dolmuş kodlar için aynı yanıt (kod tahmini zorlaşsın).
_INVALID_CODE = HTTPException(
    status_code=status.HTTP_404_NOT_FOUND,
    detail="Davet kodu geçersiz veya süresi dolmuş.",
)

_MAX_CODE_ATTEMPTS = 5


def _code_hash(raw: str) -> str:
    code = normalize_invite_code(raw)
    if len(code) != INVITE_CODE_LENGTH:
        raise _INVALID_CODE
    return sha256_hex(code)


@router.post("", status_code=status.HTTP_201_CREATED)
def create_invite(body: CreateInviteRequest, user: FamilyUser, db: DbSession) -> CreatedInvite:
    """Aile bireyi, yakını için tek kullanımlık bir davet kodu üretir."""
    expires_at = utcnow() + timedelta(hours=get_settings().invite_code_hours)
    for _ in range(_MAX_CODE_ATTEMPTS):
        code = new_invite_code()
        invite = ElderInvite(
            code_hash=sha256_hex(code),
            created_by_id=user.id,
            elder_display_name=body.elder_display_name,
            expires_at=expires_at,
        )
        db.add(invite)
        try:
            db.commit()
        except IntegrityError:  # Çok düşük olasılıklı kod çakışması
            db.rollback()
            continue
        return CreatedInvite(
            code=format_invite_code(code),
            elder_display_name=invite.elder_display_name,
            expires_at=invite.expires_at,
        )
    raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE)


@router.post("/preview")
def preview_invite(body: InviteCodeRequest, db: DbSession) -> InvitePreview:
    """Kodu kullanmadan, davet edenin adını ve önerilen adı gösterir (rıza ekranı için)."""
    row = db.execute(
        select(ElderInvite, User.display_name)
        .join(User, User.id == ElderInvite.created_by_id)
        .where(
            ElderInvite.code_hash == _code_hash(body.code),
            ElderInvite.redeemed_at.is_(None),
            ElderInvite.expires_at > utcnow(),
        )
    ).one_or_none()
    if row is None:
        raise _INVALID_CODE
    invite, inviter_name = row
    return InvitePreview(
        inviter_display_name=inviter_name,
        elder_display_name=invite.elder_display_name,
        expires_at=invite.expires_at,
    )


@router.post("/redeem", status_code=status.HTTP_201_CREATED)
def redeem_invite(body: InviteCodeRequest, db: DbSession) -> TokenResponse:
    """Yaşlı birey daveti kabul eder: hesabı oluşturulur ve bu cihazda oturum açılır.

    Kod koşullu tek bir UPDATE ile tüketilir; aynı kodla eşzamanlı iki istekten yalnızca
    biri başarılı olur.
    """
    now = utcnow()
    invite = db.scalars(
        update(ElderInvite)
        .where(
            ElderInvite.code_hash == _code_hash(body.code),
            ElderInvite.redeemed_at.is_(None),
            ElderInvite.expires_at > now,
        )
        .values(redeemed_at=now)
        .returning(ElderInvite)
    ).one_or_none()
    if invite is None:
        db.rollback()
        raise _INVALID_CODE

    elder = User(role=UserRole.ELDER, display_name=invite.elder_display_name)
    db.add(elder)
    db.flush()
    invite.elder_user_id = elder.id
    tokens = issue_tokens(db, elder)
    db.commit()
    return tokens
