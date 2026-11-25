"""Outbox'taki aile bildirimlerinin gönderimi ve makbuz kontrolü."""

import logging
import uuid
from datetime import datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from yaninda_api.models import (
    DeliveryStatus,
    Device,
    NotificationDelivery,
    NotificationOutbox,
    NotificationPermission,
    OutboxStatus,
    ReminderOccurrence,
)
from yaninda_api.services.care_links import active_link
from yaninda_api.services.push import (
    DEVICE_NOT_REGISTERED,
    PushMessage,
    PushProvider,
    PushProviderError,
)

logger = logging.getLogger(__name__)

MAX_ATTEMPTS = 5
BASE_BACKOFF = timedelta(seconds=30)
MAX_BACKOFF = timedelta(minutes=30)
RECEIPT_DELAY = timedelta(minutes=15)
# Expo makbuzları ~24 saat saklar; sonrası sorgulanmaz (durum `accepted_by_provider` kalır).
RECEIPT_TTL = timedelta(hours=24)
SEND_BATCH = 50
RECEIPT_BATCH = 300


def backoff(attempts: int) -> timedelta:
    return min(BASE_BACKOFF * (2 ** max(attempts - 1, 0)), MAX_BACKOFF)


def _short(text: str | None) -> str | None:
    return text[:500] if text else text


def _target_devices(db: Session, user_id: uuid.UUID) -> list[Device]:
    return list(
        db.scalars(
            select(Device).where(
                Device.user_id == user_id,
                Device.disabled_at.is_(None),
                Device.expo_push_token.is_not(None),
                Device.notifications_permission != NotificationPermission.DENIED,
            )
        )
    )


def _send_one(
    db: Session, provider: PushProvider, outbox: NotificationOutbox, now: datetime
) -> None:
    occ = db.get(ReminderOccurrence, outbox.occurrence_id)
    if (
        occ is None
        or active_link(db, family_user_id=outbox.recipient_user_id, elder_user_id=occ.elder_user_id)
        is None
    ):
        # Bildirim kuyruğa girdikten sonra aile bağı sona erdi.
        outbox.status = OutboxStatus.CANCELLED
        outbox.last_error = "Aile bağı sona erdi"
        return

    existing = {
        d.device_id: d
        for d in db.scalars(
            select(NotificationDelivery).where(NotificationDelivery.outbox_id == outbox.id)
        )
    }
    devices = [
        device
        for device in _target_devices(db, outbox.recipient_user_id)
        if device.id not in existing or existing[device.id].status == DeliveryStatus.PENDING
    ]
    already_accepted = any(
        d.status in (DeliveryStatus.ACCEPTED_BY_PROVIDER, DeliveryStatus.PROVIDER_CONFIRMED)
        for d in existing.values()
    )
    if not devices:
        outbox.status = OutboxStatus.SENT if already_accepted else OutboxStatus.NO_DEVICES
        return

    deliveries = []
    for device in devices:
        delivery = existing.get(device.id)
        if delivery is None:
            delivery = NotificationDelivery(
                outbox_id=outbox.id,
                device_id=device.id,
                status=DeliveryStatus.PENDING,
                created_at=now,
                updated_at=now,
            )
            db.add(delivery)
        deliveries.append(delivery)
    db.flush()

    messages = [
        PushMessage(
            to=device.expo_push_token or "",
            title=outbox.title,
            body=outbox.body,
            data={
                "type": outbox.kind.value,
                "occurrence_id": str(outbox.occurrence_id),
                "elder_user_id": str(occ.elder_user_id),
                "notification_id": str(outbox.id),
            },
        )
        for device in devices
    ]
    outbox.attempts += 1
    try:
        tickets = provider.send(messages)
        if len(tickets) != len(messages):
            raise PushProviderError("Ticket sayısı mesaj sayısıyla eşleşmiyor")
    except PushProviderError as exc:
        outbox.last_error = _short(str(exc))
        if outbox.attempts >= MAX_ATTEMPTS:
            outbox.status = OutboxStatus.FAILED
            for delivery in deliveries:
                delivery.status = DeliveryStatus.FAILED
                delivery.error = outbox.last_error
                delivery.updated_at = now
        else:
            outbox.next_attempt_at = now + backoff(outbox.attempts)
        return

    accepted = already_accepted
    for device, delivery, ticket in zip(devices, deliveries, tickets, strict=True):
        delivery.updated_at = now
        if ticket.status == "ok" and ticket.id:
            delivery.status = DeliveryStatus.ACCEPTED_BY_PROVIDER
            delivery.expo_ticket_id = ticket.id
            delivery.receipt_check_after = now + RECEIPT_DELAY
            accepted = True
        else:
            delivery.status = DeliveryStatus.FAILED
            delivery.error = _short(ticket.error or ticket.message or "Bilinmeyen hata")
            if ticket.error == DEVICE_NOT_REGISTERED:
                device.disabled_at = now
    if accepted:
        outbox.status = OutboxStatus.SENT
        outbox.sent_at = now
        outbox.last_error = None
    else:
        outbox.status = OutboxStatus.FAILED
        outbox.last_error = "Hiçbir cihaz için gönderim kabul edilmedi"


def send_pending(
    db: Session, provider: PushProvider, now: datetime, limit: int = SEND_BATCH
) -> int:
    """Bekleyen outbox satırlarını tek tek (`FOR UPDATE SKIP LOCKED`) alıp gönderir.
    Her satır kendi işleminde commit edilir. İşlenen satır sayısını döndürür."""
    processed = 0
    for _ in range(limit):
        outbox = db.scalars(
            select(NotificationOutbox)
            .where(
                NotificationOutbox.status == OutboxStatus.PENDING,
                NotificationOutbox.next_attempt_at <= now,
            )
            .order_by(NotificationOutbox.next_attempt_at)
            .limit(1)
            .with_for_update(skip_locked=True)
        ).first()
        if outbox is None:
            break
        _send_one(db, provider, outbox, now)
        db.commit()
        processed += 1
    return processed


def check_receipts(
    db: Session, provider: PushProvider, now: datetime, limit: int = RECEIPT_BATCH
) -> int:
    """Sağlayıcının kabul ettiği gönderimlerin makbuzlarını sorgular. Güncellenen sayısı."""
    deliveries = list(
        db.scalars(
            select(NotificationDelivery)
            .where(
                NotificationDelivery.status == DeliveryStatus.ACCEPTED_BY_PROVIDER,
                NotificationDelivery.expo_ticket_id.is_not(None),
                NotificationDelivery.receipt_check_after <= now,
            )
            .order_by(NotificationDelivery.receipt_check_after)
            .limit(limit)
            .with_for_update(skip_locked=True)
        )
    )
    if not deliveries:
        return 0
    try:
        receipts = provider.get_receipts([d.expo_ticket_id for d in deliveries if d.expo_ticket_id])
    except PushProviderError:
        logger.warning("Makbuzlar alınamadı; sonraki turda yeniden denenecek", exc_info=True)
        return 0

    updated = 0
    for delivery in deliveries:
        receipt = receipts.get(delivery.expo_ticket_id or "")
        if receipt is None:
            # Henüz hazır değil; çok eskiyse artık sorgulanmaz.
            expired = now - delivery.created_at > RECEIPT_TTL
            delivery.receipt_check_after = None if expired else now + RECEIPT_DELAY
            continue
        delivery.updated_at = now
        delivery.receipt_check_after = None
        delivery.expo_receipt_id = (
            delivery.expo_ticket_id
        )  # Expo'da makbuz kimliği = ticket kimliği
        if receipt.status == "ok":
            delivery.status = DeliveryStatus.PROVIDER_CONFIRMED
        else:
            delivery.status = DeliveryStatus.FAILED
            delivery.error = _short(receipt.error or receipt.message or "Bilinmeyen hata")
            if receipt.error == DEVICE_NOT_REGISTERED:
                device = db.get(Device, delivery.device_id)
                if device is not None:
                    device.disabled_at = now
        updated += 1
    return updated
