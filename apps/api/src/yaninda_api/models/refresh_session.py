import uuid
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column

from yaninda_api.db.base import Base
from yaninda_api.models.mixins import CreatedAt, UUIDPrimaryKey


class RefreshSession(UUIDPrimaryKey, CreatedAt, Base):
    """Bir cihazdaki oturum. Refresh token her kullanımda yenilenir (rotasyon).

    Aynı girişten türeyen tüm tokenlar aynı `family_id`'yi paylaşır. İptal edilmiş bir token
    tekrar kullanılırsa (çalınma belirtisi) o ailedeki tüm oturumlar kapatılır.
    Token'ın kendisi saklanmaz; yalnızca SHA-256 özeti tutulur.
    """

    __tablename__ = "refresh_sessions"

    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    family_id: Mapped[uuid.UUID] = mapped_column(index=True, nullable=False)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
