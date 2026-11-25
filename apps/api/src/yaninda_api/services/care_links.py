import uuid
from datetime import datetime

from fastapi import HTTPException, status
from sqlalchemy import select, text
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from yaninda_api.models import CareLink, CareLinkStatus, User, UserRole
from yaninda_api.schemas.care_links import CareLinkOut, UserRef

# Bağı olmayan aile bireyi için varlık sızdırmayan ortak yanıt
ELDER_NOT_FOUND = HTTPException(
    status_code=status.HTTP_404_NOT_FOUND,
    detail="Yakınınız bulunamadı.",
)


def active_link(db: Session, *, family_user_id: uuid.UUID, elder_user_id: uuid.UUID) -> CareLink | None:
    return db.scalars(
        select(CareLink).where(
            CareLink.family_user_id == family_user_id,
            CareLink.elder_user_id == elder_user_id,
            CareLink.status == CareLinkStatus.ACTIVE,
        )
    ).one_or_none()


def linked_elder_or_none(
    db: Session, *, family_user_id: uuid.UUID, elder_user_id: uuid.UUID
) -> User | None:
    """Aile bireyiyle aktif bağı olan yaşlı birey; yoksa None."""
    return db.scalars(
        select(User)
        .join(CareLink, CareLink.elder_user_id == User.id)
        .where(
            User.id == elder_user_id,
            User.role == UserRole.ELDER,
            CareLink.family_user_id == family_user_id,
            CareLink.status == CareLinkStatus.ACTIVE,
        )
    ).one_or_none()


def ensure_active_link(
    db: Session, *, family_user_id: uuid.UUID, elder_user_id: uuid.UUID, now: datetime
) -> CareLink:
    """Aktif bağ oluşturur; zaten varsa mevcut olanı döndürür (eşzamanlı isteklere dayanıklı)."""
    db.execute(
        insert(CareLink)
        .values(
            id=uuid.uuid4(),
            family_user_id=family_user_id,
            elder_user_id=elder_user_id,
            status=CareLinkStatus.ACTIVE,
            consented_at=now,
            created_at=now,
        )
        .on_conflict_do_nothing(
            index_elements=["family_user_id", "elder_user_id"],
            index_where=text("status = 'active'"),
        )
    )
    link = active_link(db, family_user_id=family_user_id, elder_user_id=elder_user_id)
    assert link is not None
    return link


def active_family_ids(db: Session, elder_user_id: uuid.UUID) -> list[uuid.UUID]:
    return list(
        db.scalars(
            select(CareLink.family_user_id).where(
                CareLink.elder_user_id == elder_user_id,
                CareLink.status == CareLinkStatus.ACTIVE,
            )
        )
    )


def care_link_out(db: Session, link: CareLink) -> CareLinkOut:
    family = db.get(User, link.family_user_id)
    elder = db.get(User, link.elder_user_id)
    assert family is not None and elder is not None
    return CareLinkOut(
        id=link.id,
        family_user=UserRef.model_validate(family),
        elder_user=UserRef.model_validate(elder),
        consented_at=link.consented_at,
        created_at=link.created_at,
    )
