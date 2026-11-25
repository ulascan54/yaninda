import uuid
from datetime import datetime, timedelta

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from yaninda_api.api.deps import DbSession, ElderUser, FamilyUser, LinkedElder, OptionalUser
from yaninda_api.core.config import get_settings
from yaninda_api.core.security import (
    INVITE_CODE_LENGTH,
    format_invite_code,
    new_invite_code,
    normalize_invite_code,
    sha256_hex,
    utcnow,
)
from yaninda_api.models import ElderInvite, InviteKind, User, UserRole
from yaninda_api.schemas.auth import TokenResponse
from yaninda_api.schemas.care_links import CareLinkOut
from yaninda_api.schemas.elder_invites import (
    CreatedInvite,
    CreatedLoginCode,
    CreateInviteRequest,
    InviteCodeRequest,
    InvitePreview,
)
from yaninda_api.services.care_links import active_link, care_link_out, ensure_active_link
from yaninda_api.services.sessions import issue_tokens

router = APIRouter(tags=["elder-invites"])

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


def _create_code(
    db: Session,
    *,
    kind: InviteKind,
    created_by_id: uuid.UUID,
    elder_display_name: str | None = None,
    target_elder_user_id: uuid.UUID | None = None,
) -> tuple[str, ElderInvite]:
    expires_at = utcnow() + timedelta(hours=get_settings().invite_code_hours)
    for _ in range(_MAX_CODE_ATTEMPTS):
        code = new_invite_code()
        invite = ElderInvite(
            kind=kind,
            code_hash=sha256_hex(code),
            created_by_id=created_by_id,
            elder_display_name=elder_display_name,
            target_elder_user_id=target_elder_user_id,
            expires_at=expires_at,
        )
        db.add(invite)
        try:
            db.commit()
        except IntegrityError:  # Çok düşük olasılıklı kod çakışması
            db.rollback()
            continue
        return format_invite_code(code), invite
    raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE)


@router.post("/elder-invites", status_code=status.HTTP_201_CREATED)
def create_invite(body: CreateInviteRequest, user: FamilyUser, db: DbSession) -> CreatedInvite:
    """Aile bireyi yeni bir yakın için davet kodu ya da mevcut bir yaşlı bireye bağlanmak için
    bağlantı kodu üretir."""
    code, invite = _create_code(
        db, kind=body.kind, created_by_id=user.id, elder_display_name=body.elder_display_name
    )
    return CreatedInvite(
        code=code,
        kind=invite.kind,
        elder_display_name=invite.elder_display_name,
        expires_at=invite.expires_at,
    )


@router.post("/elders/{elder_id}/login-codes", status_code=status.HTTP_201_CREATED)
def create_login_code(elder: LinkedElder, user: FamilyUser, db: DbSession) -> CreatedLoginCode:
    """Bağlı yaşlı bireyin yeni bir cihazda oturum açabilmesi için tek kullanımlık giriş kodu."""
    code, invite = _create_code(
        db,
        kind=InviteKind.DEVICE_LOGIN,
        created_by_id=user.id,
        target_elder_user_id=elder.id,
    )
    return CreatedLoginCode(code=code, expires_at=invite.expires_at)


def _device_login_allowed(db: Session, invite: ElderInvite) -> bool:
    """Giriş kodu, onu üreten aile bireyinin bağı hâlâ aktifse geçerlidir."""
    assert invite.target_elder_user_id is not None
    return (
        active_link(
            db, family_user_id=invite.created_by_id, elder_user_id=invite.target_elder_user_id
        )
        is not None
    )


@router.post("/elder-invites/preview")
def preview_invite(body: InviteCodeRequest, db: DbSession, user: OptionalUser) -> InvitePreview:
    """Kodu kullanmadan, davet edenin adını ve önerilen adı gösterir (rıza ekranı için).

    Bağlantı kodları (`link_existing`) yalnızca oturumu açık bir yaşlı bireye gösterilir;
    diğer herkes için geçersiz kodla aynı yanıt döner.
    """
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

    match invite.kind:
        case InviteKind.NEW_ELDER:
            assert invite.elder_display_name is not None
            elder_name = invite.elder_display_name
        case InviteKind.LINK_EXISTING:
            if user is None or user.role != UserRole.ELDER:
                raise _INVALID_CODE
            elder_name = user.display_name
        case InviteKind.DEVICE_LOGIN:
            target = db.get(User, invite.target_elder_user_id)
            if target is None or not _device_login_allowed(db, invite):
                raise _INVALID_CODE
            elder_name = target.display_name

    return InvitePreview(
        kind=invite.kind,
        inviter_display_name=inviter_name,
        elder_display_name=elder_name,
        expires_at=invite.expires_at,
    )


def _consume_code(
    db: Session, raw_code: str, kinds: list[InviteKind], now: datetime, **values: object
) -> ElderInvite:
    """Kodu koşullu tek bir UPDATE ile tüketir; aynı kodla eşzamanlı iki istekten yalnızca
    biri başarılı olur."""
    invite = db.scalars(
        update(ElderInvite)
        .where(
            ElderInvite.code_hash == _code_hash(raw_code),
            ElderInvite.kind.in_(kinds),
            ElderInvite.redeemed_at.is_(None),
            ElderInvite.expires_at > now,
        )
        .values(redeemed_at=now, **values)
        .returning(ElderInvite)
    ).one_or_none()
    if invite is None:
        db.rollback()
        raise _INVALID_CODE
    return invite


@router.post("/elder-invites/redeem", status_code=status.HTTP_201_CREATED)
def redeem_invite(body: InviteCodeRequest, db: DbSession) -> TokenResponse:
    """Yaşlı birey kodu kendi cihazında kabul eder ve bu cihazda oturum açılır.

    - `new_elder`: yeni yaşlı birey hesabı ve davet edenle aktif aile bağı (rıza = şimdi).
    - `device_login`: mevcut yaşlı bireye oturum; yeni hesap oluşmaz.
    """
    now = utcnow()
    invite = _consume_code(db, body.code, [InviteKind.NEW_ELDER, InviteKind.DEVICE_LOGIN], now)

    if invite.kind == InviteKind.DEVICE_LOGIN:
        elder = db.get(User, invite.target_elder_user_id)
        if elder is None or not _device_login_allowed(db, invite):
            db.rollback()
            raise _INVALID_CODE
        invite.elder_user_id = elder.id
    else:
        assert invite.elder_display_name is not None
        elder = User(role=UserRole.ELDER, display_name=invite.elder_display_name)
        db.add(elder)
        db.flush()
        invite.elder_user_id = elder.id
        ensure_active_link(db, family_user_id=invite.created_by_id, elder_user_id=elder.id, now=now)

    tokens = issue_tokens(db, elder)
    db.commit()
    return tokens


@router.post("/elder-invites/accept-link", status_code=status.HTTP_201_CREATED)
def accept_link(body: InviteCodeRequest, user: ElderUser, db: DbSession) -> CareLinkOut:
    """Oturumu açık yaşlı birey, bir aile bireyinin bağlantı kodunu açıkça kabul eder.

    Aynı aile bireyiyle zaten aktif bir bağ varsa kod tüketilir ve mevcut bağ döner.
    """
    now = utcnow()
    invite = _consume_code(db, body.code, [InviteKind.LINK_EXISTING], now, elder_user_id=user.id)
    link = ensure_active_link(
        db, family_user_id=invite.created_by_id, elder_user_id=user.id, now=now
    )
    db.commit()
    return care_link_out(db, link)
