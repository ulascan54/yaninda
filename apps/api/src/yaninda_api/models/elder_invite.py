import enum
import uuid
from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column

from yaninda_api.db.base import Base
from yaninda_api.models.mixins import CreatedAt, UUIDPrimaryKey, str_enum


class InviteKind(enum.StrEnum):
    NEW_ELDER = "new_elder"  # Yeni yaşlı birey hesabı + aile bağı
    LINK_EXISTING = "link_existing"  # Mevcut yaşlı bireye ikinci aile bireyi bağlanır
    DEVICE_LOGIN = "device_login"  # Mevcut yaşlı birey yeni cihazda oturum açar


class ElderInvite(UUIDPrimaryKey, CreatedAt, Base):
    """Aile bireyinin ürettiği tek kullanımlık kod (davet, bağlantı ya da giriş kodu).

    Kodun kendisi saklanmaz (yalnızca SHA-256 özeti). Yaşlı birey kodu kendi cihazında
    açıkça kabul ettiğinde (`redeemed_at`) hesabı / aile bağı oluşur ya da oturum açılır.
    """

    __tablename__ = "elder_invites"
    __table_args__ = (
        CheckConstraint(
            "kind <> 'new_elder' OR elder_display_name IS NOT NULL",
            name="new_elder_has_name",
        ),
        CheckConstraint(
            "(kind = 'device_login') = (target_elder_user_id IS NOT NULL)",
            name="target_matches_kind",
        ),
    )

    kind: Mapped[InviteKind] = mapped_column(
        str_enum(InviteKind, "invite_kind"),
        default=InviteKind.NEW_ELDER,
        server_default=InviteKind.NEW_ELDER.value,
        nullable=False,
    )
    code_hash: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    created_by_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    # Yalnızca `new_elder` için: aile bireyinin önerdiği ad
    elder_display_name: Mapped[str | None] = mapped_column(String(80))
    # Yalnızca `device_login` için: oturum açılacak yaşlı birey
    target_elder_user_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE")
    )
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    redeemed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # Kodu kabul eden yaşlı birey
    elder_user_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL")
    )
