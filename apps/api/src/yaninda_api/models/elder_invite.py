import uuid
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column

from yaninda_api.db.base import Base
from yaninda_api.models.mixins import CreatedAt, UUIDPrimaryKey


class ElderInvite(UUIDPrimaryKey, CreatedAt, Base):
    """Aile bireyinin yakını için ürettiği tek kullanımlık davet kodu.

    Kodun kendisi saklanmaz (yalnızca SHA-256 özeti). Yaşlı birey daveti kendi cihazında
    açıkça kabul ettiğinde (`redeemed_at`) hesabı oluşur. Kabul, Aşama 2'de aile–yakın
    ilişkisinin rıza kaydı olarak kullanılacaktır.
    """

    __tablename__ = "elder_invites"

    code_hash: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    created_by_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    elder_display_name: Mapped[str] = mapped_column(String(80), nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    redeemed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    elder_user_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL")
    )
