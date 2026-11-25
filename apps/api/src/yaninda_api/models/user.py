import enum

from sqlalchemy import Boolean, CheckConstraint, Enum, String
from sqlalchemy.orm import Mapped, mapped_column

from yaninda_api.db.base import Base
from yaninda_api.models.mixins import CreatedAt, UUIDPrimaryKey


class UserRole(enum.StrEnum):
    FAMILY = "family"  # Aile bireyi: e-posta + parola ile giriş yapar
    ELDER = "elder"  # Yaşlı birey: davet koduyla, parolasız giriş yapar


class User(UUIDPrimaryKey, CreatedAt, Base):
    __tablename__ = "users"
    __table_args__ = (
        # Hesap başına tek rol; giriş bilgileri role göre zorunlu / yasak.
        CheckConstraint(
            "(role = 'family' AND email IS NOT NULL AND password_hash IS NOT NULL)"
            " OR (role = 'elder' AND email IS NULL AND password_hash IS NULL)",
            name="credentials_match_role",
        ),
    )

    role: Mapped[UserRole] = mapped_column(
        Enum(UserRole, name="user_role", values_callable=lambda e: [m.value for m in e]),
        nullable=False,
    )
    display_name: Mapped[str] = mapped_column(String(80), nullable=False)
    # Küçük harfe normalize edilmiş olarak saklanır.
    email: Mapped[str | None] = mapped_column(String(254), unique=True)
    password_hash: Mapped[str | None] = mapped_column(String(255))
    # Kilit ekranında hatırlatma başlığı gösterilsin mi (varsayılan: hayır, genel metin)
    lock_screen_details: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default="false"
    )
