import uuid
from datetime import date, datetime

from pydantic import BaseModel

from yaninda_api.models import (
    DeliveryStatus,
    DevicePlatform,
    NotificationKind,
    OccurrenceStatus,
    OutboxStatus,
)
from yaninda_api.schemas.care_links import UserRef


class DeliveryOut(BaseModel):
    device_id: uuid.UUID
    platform: DevicePlatform
    status: DeliveryStatus
    error: str | None
    updated_at: datetime


class NotificationOccurrence(BaseModel):
    id: uuid.UUID
    title: str
    local_date: date
    scheduled_at: datetime
    status: OccurrenceStatus


class NotificationOut(BaseModel):
    id: uuid.UUID
    kind: NotificationKind
    status: OutboxStatus
    title: str
    body: str
    attempts: int
    last_error: str | None
    created_at: datetime
    sent_at: datetime | None
    elder_user: UserRef
    occurrence: NotificationOccurrence
    deliveries: list[DeliveryOut]
