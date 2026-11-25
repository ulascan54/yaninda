import uuid
from datetime import date, datetime, time
from functools import lru_cache
from typing import Annotated
from zoneinfo import available_timezones

from pydantic import (
    AfterValidator,
    BaseModel,
    BeforeValidator,
    Field,
    PlainSerializer,
    StringConstraints,
    field_validator,
)

from yaninda_api.models import OccurrenceStatus, ReminderKind, ReminderOccurrence, ReminderRule

DEFAULT_TIMEZONE = "Europe/Istanbul"


@lru_cache
def _iana_timezones() -> frozenset[str]:
    return frozenset(available_timezones())


def _check_timezone(value: str) -> str:
    if value not in _iana_timezones():
        raise ValueError("Geçerli bir saat dilimi değil (ör. Europe/Istanbul).")
    return value


def _parse_local_time(value: object) -> object:
    """ "HH:MM" (24 saat) biçimini kabul eder; saniye kabul edilmez."""
    if isinstance(value, str):
        parts = value.split(":")
        if len(parts) != 2 or not all(p.isdigit() and len(p) == 2 for p in parts):
            raise ValueError("Saat HH:MM biçiminde olmalı (ör. 08:30).")
        hour, minute = int(parts[0]), int(parts[1])
        if hour > 23 or minute > 59:
            raise ValueError("Saat HH:MM biçiminde olmalı (ör. 08:30).")
        return time(hour, minute)
    return value


def _check_weekdays(value: list[int]) -> list[int]:
    if len(set(value)) != len(value):
        raise ValueError("Günler tekrar edemez.")
    return sorted(value)


Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
# Boş not saklanmaz (null olur)
Note = Annotated[
    str,
    StringConstraints(strip_whitespace=True, max_length=300),
    AfterValidator(lambda v: v or None),
]
Timezone = Annotated[str, AfterValidator(_check_timezone)]
LocalTime = Annotated[
    time,
    BeforeValidator(_parse_local_time),
    PlainSerializer(lambda t: t.strftime("%H:%M"), return_type=str, when_used="json"),
]
Weekdays = Annotated[
    list[Annotated[int, Field(ge=1, le=7)]],
    Field(min_length=1, max_length=7),
    AfterValidator(_check_weekdays),
]
AckWindow = Annotated[int, Field(ge=5, le=240)]


class ReminderRuleCreate(BaseModel):
    kind: ReminderKind
    title: Title
    note: Note | None = None
    local_time: LocalTime
    weekdays: Weekdays
    timezone: Timezone = DEFAULT_TIMEZONE
    ack_window_minutes: AckWindow = 30


class ReminderRuleUpdate(BaseModel):
    """Kısmi güncelleme: yalnızca gönderilen alanlar değişir. `note: null` notu siler."""

    kind: ReminderKind | None = None
    title: Title | None = None
    note: Note | None = None
    local_time: LocalTime | None = None
    weekdays: Weekdays | None = None
    timezone: Timezone | None = None
    ack_window_minutes: AckWindow | None = None
    active: bool | None = None

    @field_validator(
        "kind", "title", "local_time", "weekdays", "timezone", "ack_window_minutes", "active"
    )
    @classmethod
    def _not_null(cls, value: object) -> object:
        if value is None:
            raise ValueError("Bu alan boş bırakılamaz.")
        return value


class ReminderRuleOut(BaseModel):
    id: uuid.UUID
    elder_user_id: uuid.UUID
    kind: ReminderKind
    title: str
    note: str | None
    local_time: LocalTime
    weekdays: list[int]
    timezone: str
    ack_window_minutes: int
    active: bool
    created_at: datetime
    updated_at: datetime

    @classmethod
    def of(cls, rule: ReminderRule) -> "ReminderRuleOut":
        return cls(
            id=rule.id,
            elder_user_id=rule.elder_user_id,
            kind=rule.kind,
            title=rule.title,
            note=rule.note,
            local_time=rule.local_time,
            weekdays=list(rule.weekdays),
            timezone=rule.timezone,
            ack_window_minutes=rule.ack_window_minutes,
            active=rule.active,
            created_at=rule.created_at,
            updated_at=rule.updated_at,
        )


class OccurrenceOut(BaseModel):
    id: uuid.UUID
    rule_id: uuid.UUID
    kind: ReminderKind
    title: str
    note: str | None
    local_date: date
    scheduled_at: datetime
    deadline_at: datetime
    status: OccurrenceStatus
    acknowledged_at: datetime | None
    missed_at: datetime | None
    is_late: bool

    @classmethod
    def of(cls, occ: ReminderOccurrence) -> "OccurrenceOut":
        return cls(
            id=occ.id,
            rule_id=occ.rule_id,
            kind=occ.kind,
            title=occ.title,
            note=occ.note,
            local_date=occ.local_date,
            scheduled_at=occ.scheduled_at,
            deadline_at=occ.deadline_at,
            status=occ.status,
            acknowledged_at=occ.acknowledged_at,
            missed_at=occ.missed_at,
            is_late=occ.status == OccurrenceStatus.ACKNOWLEDGED_LATE,
        )


class TodaySummary(BaseModel):
    total: int
    acknowledged: int
    acknowledged_late: int
    missed: int
    pending: int  # Henüz onay bekleyen (`scheduled`)


class TodayOut(BaseModel):
    date: date
    timezone: str
    summary: TodaySummary
    occurrences: list[OccurrenceOut]
