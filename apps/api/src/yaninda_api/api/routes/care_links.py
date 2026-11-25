import uuid

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import or_, select, update

from yaninda_api.api.deps import CurrentUser, DbSession
from yaninda_api.core.security import utcnow
from yaninda_api.models import CareLink, CareLinkStatus, UserRole
from yaninda_api.schemas.care_links import CareLinkOut
from yaninda_api.services.care_links import care_link_out

router = APIRouter(prefix="/care-links", tags=["care-links"])


@router.get("")
def list_care_links(user: CurrentUser, db: DbSession) -> list[CareLinkOut]:
    """Aile bireyi: bağlı olduğu yaşlı bireyler. Yaşlı birey: kendisini takip eden aile bireyleri."""
    party = (
        CareLink.family_user_id if user.role == UserRole.FAMILY else CareLink.elder_user_id
    )
    links = db.scalars(
        select(CareLink)
        .where(party == user.id, CareLink.status == CareLinkStatus.ACTIVE)
        .order_by(CareLink.created_at)
    ).all()
    with_status = user.role == UserRole.FAMILY
    return [care_link_out(db, link, with_elder_status=with_status) for link in links]


@router.delete("/{link_id}", status_code=status.HTTP_204_NO_CONTENT)
def revoke_care_link(link_id: uuid.UUID, user: CurrentUser, db: DbSession) -> None:
    """İlişkiyi taraflardan biri sonlandırır; diğer tarafın erişimi anında biter."""
    now = utcnow()
    revoked = db.scalars(
        update(CareLink)
        .where(
            CareLink.id == link_id,
            CareLink.status == CareLinkStatus.ACTIVE,
            or_(CareLink.family_user_id == user.id, CareLink.elder_user_id == user.id),
        )
        .values(status=CareLinkStatus.REVOKED, revoked_at=now, revoked_by_user_id=user.id)
        .returning(CareLink.id)
    ).one_or_none()
    if revoked is None:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Bu bağlantı bulunamadı."
        )
    db.commit()
