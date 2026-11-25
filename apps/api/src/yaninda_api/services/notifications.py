"""Aile bildirimleri: zaman aşımı, outbox kayıtları ve metinler."""

import uuid
from datetime import datetime
from zoneinfo import ZoneInfo

from sqlalchemy import select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from yaninda_api.models import (
    NotificationKind,
    NotificationOutbox,
    OccurrenceStatus,
    OutboxStatus,
    ReminderOccurrence,
    ReminderRule,
    User,
)
from yaninda_api.services.care_links import active_family_ids
from yaninda_api.services.scheduling import DEFAULT_TIMEZONE

MISSED_BATCH = 500


def _local_hhmm(value: datetime, tz_name: str) -> str:
    return value.astimezone(ZoneInfo(tz_name)).strftime("%H:%M")


def _texts(
    db: Session, occ: ReminderOccurrence, kind: NotificationKind
) -> tuple[str, str]:
    elder = db.get(User, occ.elder_user_id)
    elder_name = elder.display_name if elder else "Yakınınız"
    tz_name = db.scalar(select(ReminderRule.timezone).where(ReminderRule.id == occ.rule_id))
    tz_name = tz_name or DEFAULT_TIMEZONE
    if kind == NotificationKind.MISSED:
        window = int((occ.deadline_at - occ.scheduled_at).total_seconds() // 60)
        return (
            f"{elder_name} henüz onaylamadı",
            f"{_local_hhmm(occ.scheduled_at, tz_name)} {occ.title} hatırlatması "
            f"{window} dakikadır onay bekliyor.",
        )
    assert occ.acknowledged_at is not None
    return (
        f"{elder_name} {occ.title} hatırlatmasını geç onayladı",
        f"Onay saati: {_local_hhmm(occ.acknowledged_at, tz_name)}.",
    )


def enqueue_family_notifications(
    db: Session, occ: ReminderOccurrence, kind: NotificationKind, now: datetime
) -> int:
    """Yaşlı bireyle aktif bağı olan her aile bireyi için bir outbox satırı. Benzersizlik
    (occurrence, alıcı, tür) sayesinde tekrar çağrı çift kayıt üretmez. Eklenen sayısını
    döndürür; commit çağıran tarafa aittir."""
    recipients = active_family_ids(db, occ.elder_user_id)
    if not recipients:
        return 0
    title, body = _texts(db, occ, kind)
    inserted = db.execute(
        insert(NotificationOutbox)
        .values(
            [
                {
                    "id": uuid.uuid4(),
                    "occurrence_id": occ.id,
                    "recipient_user_id": recipient,
                    "kind": kind,
                    "title": title,
                    "body": body,
                    "status": OutboxStatus.PENDING,
                    "attempts": 0,
                    "next_attempt_at": now,
                    "created_at": now,
                }
                for recipient in recipients
            ]
        )
        .on_conflict_do_nothing(constraint="uq_notification_outbox_occurrence_recipient_kind")
        .returning(NotificationOutbox.id)
    ).all()
    return len(inserted)


def mark_missed(db: Session, now: datetime, limit: int = MISSED_BATCH) -> int:
    """Süresi dolan `scheduled` oluşumları `missed` yapar ve aynı işlemde aileye outbox
    satırları ekler. Satırlar `FOR UPDATE SKIP LOCKED` ile alınır; durum koşullu UPDATE ile
    değiştiği için bir oluşum yalnızca bir kez `missed` olur. Commit çağıran tarafa aittir."""
    candidates = (
        select(ReminderOccurrence.id)
        .where(
            ReminderOccurrence.status == OccurrenceStatus.SCHEDULED,
            ReminderOccurrence.deadline_at < now,
        )
        .order_by(ReminderOccurrence.deadline_at)
        .limit(limit)
        .with_for_update(skip_locked=True)
    )
    missed = db.scalars(
        update(ReminderOccurrence)
        .where(
            ReminderOccurrence.id.in_(candidates.scalar_subquery()),
            ReminderOccurrence.status == OccurrenceStatus.SCHEDULED,
        )
        .values(status=OccurrenceStatus.MISSED, missed_at=now)
        .returning(ReminderOccurrence)
        .execution_options(synchronize_session=False)
    ).all()
    for occ in missed:
        enqueue_family_notifications(db, occ, NotificationKind.MISSED, now)
    return len(missed)
