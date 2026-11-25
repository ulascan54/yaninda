import enum
import uuid
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column

from yaninda_api.db.base import Base
from yaninda_api.models.mixins import CreatedAt, UUIDPrimaryKey, str_enum


class DevicePlatform(enum.StrEnum):
    IOS = "ios"
    ANDROID = "android"


class NotificationPermission(enum.StrEnum):
    GRANTED = "granted"
    DENIED = "denied"
    UNDETERMINED = "undetermined"


class Device(UUIDPrimaryKey, CreatedAt, Base):
    """Bir kullanıcının uygulama kurulumu (cihaz). `installation_id` ile tekilleşir.

    `disabled_at`: push sağlayıcısı `DeviceNotRegistered` döndürdüğünde doldurulur;
    uygulama yeni bir token ile kaydolunca temizlenir.
    """

    __tablename__ = "devices"

    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    installation_id: Mapped[str] = mapped_column(String(128), unique=True, nullable=False)
    platform: Mapped[DevicePlatform] = mapped_column(
        str_enum(DevicePlatform, "device_platform"), nullable=False
    )
    expo_push_token: Mapped[str | None] = mapped_column(String(255))
    notifications_permission: Mapped[NotificationPermission] = mapped_column(
        str_enum(NotificationPermission, "notification_permission"), nullable=False
    )
    app_version: Mapped[str | None] = mapped_column(String(32))
    last_seen_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    disabled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
