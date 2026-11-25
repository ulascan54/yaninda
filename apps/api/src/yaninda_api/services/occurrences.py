import uuid
from datetime import UTC, datetime, time, timedelta
from zoneinfo import ZoneInfo

from fastapi import HTTPException, status
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from yaninda_api.models import OccurrenceStatus, ReminderOccurrence

# Onay penceresi planlanan saatten bu kadar önce açılır.
EARLY_ACK_WINDOW = timedelta(minutes=60)
MAX_RANGE = timedelta(days=31)

OCCURRENCE_NOT_FOUND = HTTPException(
    status_code=status.HTTP_404_NOT_FOUND, detail="Hatırlatma bulunamadı."
)
_TOO_EARLY = HTTPException(
    status_code=status.HTTP_409_CONFLICT,
    detail="Bu hatırlatmayı onaylamak için henüz erken.",
)
_CANCELLED = HTTPException(
    status_code=status.HTTP_409_CONFLICT,
    detail="Bu hatırlatma iptal edildi.",
)

_ACKNOWLEDGED = (OccurrenceStatus.ACKNOWLEDGED, OccurrenceStatus.ACKNOWLEDGED_LATE)


def as_utc(value: datetime) -> datetime:
    """Saat dilimi belirtilmemiş zamanlar UTC kabul edilir."""
    return value.replace(tzinfo=UTC) if value.tzinfo is None else value.astimezone(UTC)


def local_day_bounds(tz_name: str, now: datetime, days: int = 1) -> tuple[datetime, datetime]:
    """Yerel bugünün 00:00'ından `days` gün sonrasının 00:00'ına (UTC)."""
    tz = ZoneInfo(tz_name)
    today = now.astimezone(tz).date()
    start = datetime.combine(today, time(0), tzinfo=tz)
    end = datetime.combine(today + timedelta(days=days), time(0), tzinfo=tz)
    return start.astimezone(UTC), end.astimezone(UTC)


def resolve_range(
    from_: datetime | None, to: datetime | None, default: tuple[datetime, datetime]
) -> tuple[datetime, datetime]:
    """Sorgu aralığını doğrular: from < to ve en fazla 31 gün (aksi hâlde 422)."""
    start = as_utc(from_) if from_ is not None else None
    end = as_utc(to) if to is not None else None
    if start is None and end is None:
        start, end = default
    elif start is None:
        assert end is not None
        start = end - (default[1] - default[0])
    elif end is None:
        end = start + (default[1] - default[0])
    if start >= end:
        raise HTTPException(
            status_code=422,
            detail="Başlangıç zamanı bitişten önce olmalı.",
        )
    if end - start > MAX_RANGE:
        raise HTTPException(
            status_code=422,
            detail="En fazla 31 günlük aralık sorgulanabilir.",
        )
    return start, end


def acknowledge(
    db: Session, occurrence_id: uuid.UUID, elder_user_id: uuid.UUID, now: datetime
) -> tuple[ReminderOccurrence, bool]:
    """Yaşlı bireyin "Tamamladım" beyanı. (oluşum, kaçırılmışken geç onaylandı mı) döndürür.

    Zaman aşımı (worker) ile yarış koşullu UPDATE'lerle çözülür: hangisi önce işlenirse
    kazanır; `missed` olmuş bir oluşuma gelen onay `acknowledged_late` olur (`missed_at`
    korunur). Commit çağıran tarafa aittir.
    """
    occ = db.get(ReminderOccurrence, occurrence_id)
    if occ is None or occ.elder_user_id != elder_user_id:
        raise OCCURRENCE_NOT_FOUND

    not_early = ReminderOccurrence.scheduled_at - EARLY_ACK_WINDOW <= now
    # 1) Süre içinde onay
    done = db.execute(
        update(ReminderOccurrence)
        .where(
            ReminderOccurrence.id == occurrence_id,
            ReminderOccurrence.status == OccurrenceStatus.SCHEDULED,
            ReminderOccurrence.deadline_at >= now,
            not_early,
        )
        .values(status=OccurrenceStatus.ACKNOWLEDGED, acknowledged_at=now)
        .returning(ReminderOccurrence.id)
    ).first()
    late_after_missed = False
    if done is None:
        # 2) Süre geçtikten sonra onay (worker henüz `missed` yapmamış olabilir)
        late = db.execute(
            update(ReminderOccurrence)
            .where(
                ReminderOccurrence.id == occurrence_id,
                ReminderOccurrence.status.in_(
                    [OccurrenceStatus.SCHEDULED, OccurrenceStatus.MISSED]
                ),
                ReminderOccurrence.deadline_at < now,
            )
            .values(status=OccurrenceStatus.ACKNOWLEDGED_LATE, acknowledged_at=now)
            .returning(ReminderOccurrence.missed_at)
        ).first()
        late_after_missed = late is not None and late.missed_at is not None

    db.expire(occ)
    db.refresh(occ)
    if occ.status in _ACKNOWLEDGED:
        return occ, late_after_missed  # İdempotent: zaten onaylıysa aynı yanıt
    if occ.status == OccurrenceStatus.CANCELLED:
        raise _CANCELLED
    if occ.status == OccurrenceStatus.SCHEDULED and occ.scheduled_at - EARLY_ACK_WINDOW > now:
        raise _TOO_EARLY
    raise HTTPException(  # pragma: no cover - beklenmeyen durum
        status_code=status.HTTP_409_CONFLICT, detail="Hatırlatma şu anda onaylanamıyor."
    )


def occurrences_query(
    elder_user_id: uuid.UUID,
    start: datetime,
    end: datetime,
    status_filter: OccurrenceStatus | None = None,
):
    """İptal edilenler yalnızca `status=cancelled` ile açıkça istenirse döner."""
    query = select(ReminderOccurrence).where(
        ReminderOccurrence.elder_user_id == elder_user_id,
        ReminderOccurrence.scheduled_at >= start,
        ReminderOccurrence.scheduled_at < end,
    )
    if status_filter is not None:
        query = query.where(ReminderOccurrence.status == status_filter)
    else:
        query = query.where(ReminderOccurrence.status != OccurrenceStatus.CANCELLED)
    return query
