import uuid
from datetime import datetime
from typing import Annotated

from pydantic import BaseModel, ConfigDict, StringConstraints, field_validator

from yaninda_api.models import DevicePlatform, NotificationPermission
from yaninda_api.schemas.auth import DisplayName

InstallationId = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=128)
]


class DeviceUpsert(BaseModel):
    installation_id: InstallationId
    platform: DevicePlatform
    expo_push_token: (
        Annotated[str, StringConstraints(strip_whitespace=True, max_length=255)] | None
    ) = None
    notifications_permission: NotificationPermission
    app_version: Annotated[str, StringConstraints(strip_whitespace=True, max_length=32)] | None = (
        None
    )

    @field_validator("expo_push_token")
    @classmethod
    def _empty_token_is_none(cls, value: str | None) -> str | None:
        return value or None


class DeviceOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    installation_id: str
    platform: DevicePlatform
    expo_push_token: str | None
    notifications_permission: NotificationPermission
    app_version: str | None
    last_seen_at: datetime
    disabled_at: datetime | None


class UpdateMeRequest(BaseModel):
    display_name: DisplayName | None = None
    lock_screen_details: bool | None = None

    @field_validator("display_name", "lock_screen_details")
    @classmethod
    def _not_null(cls, value: object) -> object:
        if value is None:
            raise ValueError("Bu alan boş bırakılamaz.")
        return value
