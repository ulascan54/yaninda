"""add devices and lock screen details

Revision ID: 396349eba6bb
Revises: 01d162b03c1a
Create Date: 2026-11-25 18:00:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "396349eba6bb"
down_revision: str | Sequence[str] | None = "01d162b03c1a"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Upgrade schema."""
    op.add_column(
        "users",
        sa.Column("lock_screen_details", sa.Boolean(), server_default="false", nullable=False),
    )
    op.create_table(
        "devices",
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("installation_id", sa.String(length=128), nullable=False),
        sa.Column("platform", sa.Enum("ios", "android", name="device_platform"), nullable=False),
        sa.Column("expo_push_token", sa.String(length=255), nullable=True),
        sa.Column(
            "notifications_permission",
            sa.Enum("granted", "denied", "undetermined", name="notification_permission"),
            nullable=False,
        ),
        sa.Column("app_version", sa.String(length=32), nullable=True),
        sa.Column("last_seen_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("disabled_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["user_id"], ["users.id"], name=op.f("fk_devices_user_id_users"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_devices")),
        sa.UniqueConstraint("installation_id", name=op.f("uq_devices_installation_id")),
    )
    op.create_index(op.f("ix_devices_user_id"), "devices", ["user_id"], unique=False)


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_index(op.f("ix_devices_user_id"), table_name="devices")
    op.drop_table("devices")
    bind = op.get_bind()
    sa.Enum(name="notification_permission").drop(bind, checkfirst=True)
    sa.Enum(name="device_platform").drop(bind, checkfirst=True)
    op.drop_column("users", "lock_screen_details")
