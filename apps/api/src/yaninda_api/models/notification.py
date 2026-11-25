import enum
import uuid
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Index, Integer, String, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column

from yaninda_api.db.base import Base
from yaninda_api.models.mixins import CreatedAt, UUIDPrimaryKey, str_enum


class NotificationKind(enum.StrEnum):
    MISSED = "missed"  # Süre doldu, onay yok
    LATE_ACK = "late_ack"  # Kaçırılan hatırlatma sonradan onaylandı


class OutboxStatus(enum.StrEnum):
    PENDING = "pending"  # Gönderilecek (ya da yeniden denenecek)
    SENT = "sent"  # En az bir cihaz için sağlayıcı kabul etti
    NO_DEVICES = "no_devices"  # Alıcının bildirim alabilecek cihazı yok
    CANCELLED = "cancelled"  # Gönderimden önce aile bağı sona erdi
    FAILED = "failed"  # Denemeler tükendi ya da hiçbir cihaz kabul edilmedi


class DeliveryStatus(enum.StrEnum):
    """Cihaz başına durum. "Cihaza teslim edildi" durumu bilerek yoktur."""

    PENDING = "pending"
    ACCEPTED_BY_PROVIDER = "accepted_by_provider"  # Expo ticket ok
    PROVIDER_CONFIRMED = "provider_confirmed"  # Expo receipt ok (APNs/FCM'e iletildi)
    FAILED = "failed"


class NotificationOutbox(UUIDPrimaryKey, CreatedAt, Base):
    """Aileye gidecek bildirimler. (occurrence, alıcı, tür) benzersizdir: tekrar denemeler
    ve birden fazla worker çift bildirim üretmez."""

    __tablename__ = "notification_outbox"
    __table_args__ = (
        UniqueConstraint(
            "occurrence_id",
            "recipient_user_id",
            "kind",
            name="uq_notification_outbox_occurrence_recipient_kind",
        ),
        Index("ix_notification_outbox_status_next_attempt", "status", "next_attempt_at"),
        Index("ix_notification_outbox_recipient_created", "recipient_user_id", "created_at"),
    )

    occurrence_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("reminder_occurrences.id", ondelete="CASCADE"), nullable=False
    )
    recipient_user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    kind: Mapped[NotificationKind] = mapped_column(
        str_enum(NotificationKind, "notification_kind"), nullable=False
    )
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    body: Mapped[str] = mapped_column(String(500), nullable=False)
    status: Mapped[OutboxStatus] = mapped_column(
        str_enum(OutboxStatus, "outbox_status"), default=OutboxStatus.PENDING, nullable=False
    )
    attempts: Mapped[int] = mapped_column(Integer, default=0, server_default="0", nullable=False)
    next_attempt_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    last_error: Mapped[str | None] = mapped_column(String(500))
    sent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class NotificationDelivery(UUIDPrimaryKey, CreatedAt, Base):
    """Bir outbox kaydının belirli bir cihaza gönderimi."""

    __tablename__ = "notification_deliveries"
    __table_args__ = (
        UniqueConstraint("outbox_id", "device_id", name="uq_notification_deliveries_outbox_device"),
        Index("ix_notification_deliveries_status_receipt", "status", "receipt_check_after"),
    )

    outbox_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("notification_outbox.id", ondelete="CASCADE"), nullable=False
    )
    device_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("devices.id", ondelete="CASCADE"), nullable=False
    )
    status: Mapped[DeliveryStatus] = mapped_column(
        str_enum(DeliveryStatus, "delivery_status"), default=DeliveryStatus.PENDING, nullable=False
    )
    expo_ticket_id: Mapped[str | None] = mapped_column(String(100))
    expo_receipt_id: Mapped[str | None] = mapped_column(String(100))
    error: Mapped[str | None] = mapped_column(String(500))
    # Makbuz bu zamandan sonra sorgulanır; null = sorgulanmayacak
    receipt_check_after: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
