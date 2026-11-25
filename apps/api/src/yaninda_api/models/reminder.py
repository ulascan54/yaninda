import enum
import uuid
from datetime import date, datetime, time

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    SmallInteger,
    String,
    Time,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import ARRAY
from sqlalchemy.orm import Mapped, mapped_column

from yaninda_api.db.base import Base
from yaninda_api.models.mixins import CreatedAt, UUIDPrimaryKey, str_enum


class ReminderKind(enum.StrEnum):
    MEAL = "meal"
    MEDICATION = "medication"
    SLEEP = "sleep"


class OccurrenceStatus(enum.StrEnum):
    SCHEDULED = "scheduled"  # Bekleniyor
    ACKNOWLEDGED = "acknowledged"  # Süre içinde onaylandı
    MISSED = "missed"  # Süre doldu, onay yok
    ACKNOWLEDGED_LATE = "acknowledged_late"  # Süre dolduktan sonra onaylandı
    CANCELLED = "cancelled"  # Kural silindi/değiştirildi


class ReminderRule(UUIDPrimaryKey, CreatedAt, Base):
    """Yaşlı birey için günde tek saatlik tekrarlayan hatırlatma tanımı."""

    __tablename__ = "reminder_rules"
    __table_args__ = (
        CheckConstraint("ack_window_minutes BETWEEN 5 AND 240", name="ack_window_range"),
        CheckConstraint(
            "cardinality(weekdays) >= 1 AND weekdays <@ ARRAY[1,2,3,4,5,6,7]::smallint[]",
            name="weekdays_valid",
        ),
    )

    elder_user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    created_by_user_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL")
    )
    kind: Mapped[ReminderKind] = mapped_column(
        str_enum(ReminderKind, "reminder_kind"), nullable=False
    )
    title: Mapped[str] = mapped_column(String(80), nullable=False)
    note: Mapped[str | None] = mapped_column(String(300))
    local_time: Mapped[time] = mapped_column(Time, nullable=False)
    # ISO hafta günleri: 1 = Pazartesi … 7 = Pazar (sıralı, tekrarsız)
    weekdays: Mapped[list[int]] = mapped_column(ARRAY(SmallInteger), nullable=False)
    timezone: Mapped[str] = mapped_column(String(64), nullable=False)
    ack_window_minutes: Mapped[int] = mapped_column(Integer, nullable=False, default=30)
    active: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default="true"
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class ReminderOccurrence(UUIDPrimaryKey, CreatedAt, Base):
    """Bir kuralın belirli bir yerel gündeki tek oluşumu.

    (rule_id, local_date) benzersizdir: aynı gün için asla ikinci kayıt oluşmaz.
    Tür, başlık ve not oluşum anındaki kuraldan kopyalanır; kural sonradan değişse de
    geçmiş kayıtlar değişmez.
    """

    __tablename__ = "reminder_occurrences"
    __table_args__ = (
        UniqueConstraint("rule_id", "local_date", name="uq_reminder_occurrences_rule_day"),
        Index("ix_reminder_occurrences_elder_scheduled", "elder_user_id", "scheduled_at"),
        Index("ix_reminder_occurrences_status_deadline", "status", "deadline_at"),
    )

    rule_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("reminder_rules.id", ondelete="CASCADE"), nullable=False
    )
    elder_user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    kind: Mapped[ReminderKind] = mapped_column(
        str_enum(ReminderKind, "reminder_kind"), nullable=False
    )
    title: Mapped[str] = mapped_column(String(80), nullable=False)
    note: Mapped[str | None] = mapped_column(String(300))
    local_date: Mapped[date] = mapped_column(Date, nullable=False)
    scheduled_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    deadline_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    status: Mapped[OccurrenceStatus] = mapped_column(
        str_enum(OccurrenceStatus, "occurrence_status"),
        default=OccurrenceStatus.SCHEDULED,
        nullable=False,
    )
    acknowledged_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    missed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
