import enum
import uuid
from datetime import datetime

from sqlalchemy import DateTime, Enum, func
from sqlalchemy.orm import Mapped, mapped_column


class UUIDPrimaryKey:
    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)


class CreatedAt:
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


def str_enum(enum_cls: type[enum.StrEnum], name: str) -> Enum:
    """PostgreSQL enum tipi; veritabanında üye adları değil değerleri ('active' vb.) saklanır."""
    return Enum(enum_cls, name=name, values_callable=lambda e: [m.value for m in e])
