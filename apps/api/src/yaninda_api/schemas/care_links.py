import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict

from yaninda_api.models import NotificationPermission


class UserRef(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    display_name: str


class ElderStatus(BaseModel):
    """Yaşlı bireyin en son görülen (devre dışı olmayan) cihazının durumu."""

    notifications_permission: NotificationPermission
    last_seen_at: datetime


class CareLinkOut(BaseModel):
    id: uuid.UUID
    family_user: UserRef
    elder_user: UserRef
    consented_at: datetime
    created_at: datetime
    # Yalnızca aile bireyi çağırdığında dolu; yaşlı bireyin kayıtlı cihazı yoksa null
    elder_status: ElderStatus | None = None
