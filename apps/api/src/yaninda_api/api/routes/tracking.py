"""Aile takip ekranı: bugün, geçmiş ve aileye giden bildirim kayıtları."""

from collections import Counter
from datetime import datetime, timedelta
from typing import Annotated
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Query
from sqlalchemy import select

from yaninda_api.api.deps import DbSession, FamilyUser, LinkedElder
from yaninda_api.core.security import utcnow
from yaninda_api.models import (
    CareLink,
    CareLinkStatus,
    Device,
    NotificationDelivery,
    NotificationOutbox,
    OccurrenceStatus,
    ReminderOccurrence,
    User,
)
from yaninda_api.schemas.care_links import UserRef
from yaninda_api.schemas.notifications import (
    DeliveryOut,
    NotificationOccurrence,
    NotificationOut,
)
from yaninda_api.schemas.reminders import OccurrenceOut, TodayOut, TodaySummary
from yaninda_api.services.occurrences import occurrences_query, resolve_range
from yaninda_api.services.scheduling import elder_timezone

router = APIRouter(tags=["tracking"])

HISTORY_DEFAULT = timedelta(days=7)


@router.get("/elders/{elder_id}/today")
def elder_today(elder: LinkedElder, db: DbSession) -> TodayOut:
    """Yakının bugünkü (kendi saat dilimine göre) oluşumları ve özet sayılar."""
    tz_name = elder_timezone(db, elder.id)
    today = utcnow().astimezone(ZoneInfo(tz_name)).date()
    rows = db.scalars(
        select(ReminderOccurrence)
        .where(
            ReminderOccurrence.elder_user_id == elder.id,
            ReminderOccurrence.local_date == today,
            ReminderOccurrence.status != OccurrenceStatus.CANCELLED,
        )
        .order_by(ReminderOccurrence.scheduled_at)
    ).all()
    counts = Counter(occ.status for occ in rows)
    return TodayOut(
        date=today,
        timezone=tz_name,
        summary=TodaySummary(
            total=len(rows),
            acknowledged=counts[OccurrenceStatus.ACKNOWLEDGED],
            acknowledged_late=counts[OccurrenceStatus.ACKNOWLEDGED_LATE],
            missed=counts[OccurrenceStatus.MISSED],
            pending=counts[OccurrenceStatus.SCHEDULED],
        ),
        occurrences=[OccurrenceOut.of(occ) for occ in rows],
    )


@router.get("/elders/{elder_id}/occurrences")
def elder_occurrences(
    elder: LinkedElder,
    db: DbSession,
    from_: Annotated[datetime | None, Query(alias="from")] = None,
    to: datetime | None = None,
    status: OccurrenceStatus | None = None,
) -> list[OccurrenceOut]:
    """Geçmiş: varsayılan son 7 gün; en fazla 31 günlük aralık; yeniden eskiye sıralı.
    İptal edilenler yalnızca `status=cancelled` ile döner."""
    now = utcnow()
    start, end = resolve_range(from_, to, (now - HISTORY_DEFAULT, now))
    rows = db.scalars(
        occurrences_query(elder.id, start, end, status).order_by(
            ReminderOccurrence.scheduled_at.desc()
        )
    ).all()
    return [OccurrenceOut.of(occ) for occ in rows]


@router.get("/me/notifications")
def my_notifications(
    user: FamilyUser,
    db: DbSession,
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
) -> list[NotificationOut]:
    """Aile bireyine giden bildirim kayıtları ve cihaz başına gönderim durumları (yeniden eskiye).
    Yalnızca hâlâ aktif bağı olan yakınlar için."""
    rows = db.execute(
        select(NotificationOutbox, ReminderOccurrence, User)
        .join(ReminderOccurrence, ReminderOccurrence.id == NotificationOutbox.occurrence_id)
        .join(User, User.id == ReminderOccurrence.elder_user_id)
        .join(
            CareLink,
            (CareLink.elder_user_id == ReminderOccurrence.elder_user_id)
            & (CareLink.family_user_id == user.id)
            & (CareLink.status == CareLinkStatus.ACTIVE),
        )
        .where(NotificationOutbox.recipient_user_id == user.id)
        .order_by(NotificationOutbox.created_at.desc(), NotificationOutbox.id)
        .limit(limit)
    ).all()

    outbox_ids = [outbox.id for outbox, _, _ in rows]
    deliveries: dict = {}
    if outbox_ids:
        for delivery, platform in db.execute(
            select(NotificationDelivery, Device.platform)
            .join(Device, Device.id == NotificationDelivery.device_id)
            .where(NotificationDelivery.outbox_id.in_(outbox_ids))
            .order_by(NotificationDelivery.created_at)
        ):
            deliveries.setdefault(delivery.outbox_id, []).append(
                DeliveryOut(
                    device_id=delivery.device_id,
                    platform=platform,
                    status=delivery.status,
                    error=delivery.error,
                    updated_at=delivery.updated_at,
                )
            )

    return [
        NotificationOut(
            id=outbox.id,
            kind=outbox.kind,
            status=outbox.status,
            title=outbox.title,
            body=outbox.body,
            attempts=outbox.attempts,
            last_error=outbox.last_error,
            created_at=outbox.created_at,
            sent_at=outbox.sent_at,
            elder_user=UserRef.model_validate(elder),
            occurrence=NotificationOccurrence(
                id=occ.id,
                title=occ.title,
                local_date=occ.local_date,
                scheduled_at=occ.scheduled_at,
                status=occ.status,
            ),
            deliveries=deliveries.get(outbox.id, []),
        )
        for outbox, occ, elder in rows
    ]
