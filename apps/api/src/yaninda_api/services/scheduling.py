"""Hatırlatma oluşumlarının üretimi ve saat dilimi / yaz saati hesapları.

Yeniden hesaplama yaklaşımı: kural değiştiğinde ya da pasifleştiğinde, henüz başlamamış
(`scheduled_at > now`) `scheduled` oluşumlar `cancelled` yapılır. Ardından üretim
`INSERT … ON CONFLICT (rule_id, local_date) DO UPDATE … WHERE status = 'cancelled'` ile çalışır:
aynı gün için iptal edilmiş satır yeni saatlerle yerinde yeniden `scheduled` olur (kimliği
korunur, cihazdaki `occ:<id>` bildirimi aynı kalır). Geçmiş, onaylanmış ya da kaçırılmış
satırlara asla dokunulmaz; (rule_id, local_date) benzersizliği korunur.
"""

import uuid
from collections.abc import Iterable
from datetime import UTC, date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from yaninda_api.models import OccurrenceStatus, ReminderOccurrence, ReminderRule

GENERATION_HORIZON = timedelta(hours=48)
DEFAULT_TIMEZONE = "Europe/Istanbul"


def local_to_utc(local_date: date, local_time: time, tz: ZoneInfo) -> datetime:
    """Yerel tarih + saati UTC'ye çevirir.

    - Var olmayan yerel saat (ileri alma): bir sonraki geçerli dakikaya kaydırılır.
    - İki kez yaşanan saat (geri alma): ilk geçiş (`fold=0`).
    """
    naive = datetime.combine(local_date, local_time)
    for _ in range(24 * 60):
        aware = naive.replace(tzinfo=tz, fold=0)
        round_trip = aware.astimezone(UTC).astimezone(tz).replace(tzinfo=None)
        if round_trip == naive:
            return aware.astimezone(UTC)
        naive += timedelta(minutes=1)
    raise ValueError("Geçerli yerel saat bulunamadı")  # pragma: no cover


def planned_times(
    rule: ReminderRule, start: datetime, end: datetime
) -> list[tuple[date, datetime]]:
    """Kuralın [start, end) aralığına düşen (yerel gün, UTC zaman) çiftleri."""
    tz = ZoneInfo(rule.timezone)
    first = start.astimezone(tz).date() - timedelta(days=1)
    last = end.astimezone(tz).date() + timedelta(days=1)
    weekdays = set(rule.weekdays)
    result = []
    day = first
    while day <= last:
        if day.isoweekday() in weekdays:
            scheduled = local_to_utc(day, rule.local_time, tz)
            if start <= scheduled < end:
                result.append((day, scheduled))
        day += timedelta(days=1)
    return result


def generate_for_rule(db: Session, rule: ReminderRule, now: datetime) -> int:
    """Kural için önümüzdeki 48 saatin oluşumlarını üretir (idempotent). Eklenen/yeniden
    planlanan satır sayısını döndürür. Commit çağıran tarafa aittir."""
    if not rule.active:
        return 0
    count = 0
    window = timedelta(minutes=rule.ack_window_minutes)
    for local_date, scheduled_at in planned_times(rule, now, now + GENERATION_HORIZON):
        values = {
            "rule_id": rule.id,
            "elder_user_id": rule.elder_user_id,
            "kind": rule.kind,
            "title": rule.title,
            "note": rule.note,
            "local_date": local_date,
            "scheduled_at": scheduled_at,
            "deadline_at": scheduled_at + window,
            "status": OccurrenceStatus.SCHEDULED,
        }
        stmt = insert(ReminderOccurrence).values(id=uuid.uuid4(), created_at=now, **values)
        stmt = stmt.on_conflict_do_update(
            constraint="uq_reminder_occurrences_rule_day",
            set_={k: stmt.excluded[k] for k in values if k not in ("rule_id", "local_date")},
            where=ReminderOccurrence.status == OccurrenceStatus.CANCELLED,
        ).returning(ReminderOccurrence.id)
        if db.execute(stmt).first() is not None:
            count += 1
    return count


def generate_occurrences(
    db: Session, now: datetime, rule_ids: Iterable[uuid.UUID] | None = None
) -> int:
    """Aktif kurallar için önümüzdeki 48 saatin oluşumları (worker ve kural uç noktaları)."""
    query = select(ReminderRule).where(ReminderRule.active.is_(True))
    if rule_ids is not None:
        query = query.where(ReminderRule.id.in_(list(rule_ids)))
    return sum(generate_for_rule(db, rule, now) for rule in db.scalars(query))


def cancel_future_occurrences(db: Session, rule_id: uuid.UUID, now: datetime) -> None:
    """Henüz başlamamış bekleyen oluşumları iptal eder; geçmiş kayıtlar değişmez."""
    db.execute(
        update(ReminderOccurrence)
        .where(
            ReminderOccurrence.rule_id == rule_id,
            ReminderOccurrence.status == OccurrenceStatus.SCHEDULED,
            ReminderOccurrence.scheduled_at > now,
        )
        .values(status=OccurrenceStatus.CANCELLED)
    )


def elder_timezone(db: Session, elder_user_id: uuid.UUID) -> str:
    """Yaşlı bireyin saat dilimi: en son güncellenen (tercihen aktif) kuralınki, yoksa İstanbul."""
    tz = db.scalars(
        select(ReminderRule.timezone)
        .where(ReminderRule.elder_user_id == elder_user_id)
        .order_by(ReminderRule.active.desc(), ReminderRule.updated_at.desc())
        .limit(1)
    ).first()
    return tz or DEFAULT_TIMEZONE
