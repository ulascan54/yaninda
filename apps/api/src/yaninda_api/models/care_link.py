import enum
import uuid
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Index, text
from sqlalchemy.orm import Mapped, mapped_column

from yaninda_api.db.base import Base
from yaninda_api.models.mixins import CreatedAt, UUIDPrimaryKey, str_enum


class CareLinkStatus(enum.StrEnum):
    ACTIVE = "active"
    REVOKED = "revoked"


class CareLink(UUIDPrimaryKey, CreatedAt, Base):
    """Aile bireyi ile yaşlı birey arasındaki rızaya dayalı ilişki.

    Aile bireyi, yaşlı bireyin verisine yalnızca aktif bir kayıt varken erişebilir.
    `consented_at`, yaşlı bireyin kodu kendi cihazında açıkça kabul ettiği andır.
    Taraflardan biri ilişkiyi sonlandırdığında kayıt silinmez, `revoked` olur.
    """

    __tablename__ = "care_links"
    __table_args__ = (
        # Aynı çift için en fazla bir aktif ilişki
        Index(
            "uq_care_links_active_pair",
            "family_user_id",
            "elder_user_id",
            unique=True,
            postgresql_where=text("status = 'active'"),
        ),
    )

    family_user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    elder_user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    status: Mapped[CareLinkStatus] = mapped_column(
        str_enum(CareLinkStatus, "care_link_status"),
        default=CareLinkStatus.ACTIVE,
        nullable=False,
    )
    consented_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    revoked_by_user_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL")
    )
