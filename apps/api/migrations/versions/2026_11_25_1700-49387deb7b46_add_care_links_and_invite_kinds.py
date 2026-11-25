"""add care links and invite kinds

Revision ID: 49387deb7b46
Revises: dbff22bba884
Create Date: 2026-11-25 17:00:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = "49387deb7b46"
down_revision: str | Sequence[str] | None = "dbff22bba884"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

invite_kind = postgresql.ENUM(
    "new_elder", "link_existing", "device_login", name="invite_kind", create_type=False
)


def upgrade() -> None:
    """Upgrade schema."""
    op.create_table(
        "care_links",
        sa.Column("family_user_id", sa.Uuid(), nullable=False),
        sa.Column("elder_user_id", sa.Uuid(), nullable=False),
        sa.Column(
            "status", sa.Enum("active", "revoked", name="care_link_status"), nullable=False
        ),
        sa.Column("consented_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("revoked_by_user_id", sa.Uuid(), nullable=True),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["elder_user_id"],
            ["users.id"],
            name=op.f("fk_care_links_elder_user_id_users"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["family_user_id"],
            ["users.id"],
            name=op.f("fk_care_links_family_user_id_users"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["revoked_by_user_id"],
            ["users.id"],
            name=op.f("fk_care_links_revoked_by_user_id_users"),
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_care_links")),
    )
    op.create_index(
        op.f("ix_care_links_elder_user_id"), "care_links", ["elder_user_id"], unique=False
    )
    op.create_index(
        op.f("ix_care_links_family_user_id"), "care_links", ["family_user_id"], unique=False
    )
    op.create_index(
        "uq_care_links_active_pair",
        "care_links",
        ["family_user_id", "elder_user_id"],
        unique=True,
        postgresql_where=sa.text("status = 'active'"),
    )

    invite_kind.create(op.get_bind(), checkfirst=True)
    op.add_column(
        "elder_invites",
        sa.Column("kind", invite_kind, server_default="new_elder", nullable=False),
    )
    op.add_column("elder_invites", sa.Column("target_elder_user_id", sa.Uuid(), nullable=True))
    op.create_foreign_key(
        op.f("fk_elder_invites_target_elder_user_id_users"),
        "elder_invites",
        "users",
        ["target_elder_user_id"],
        ["id"],
        ondelete="CASCADE",
    )
    op.alter_column(
        "elder_invites", "elder_display_name", existing_type=sa.String(length=80), nullable=True
    )
    op.create_check_constraint(
        op.f("ck_elder_invites_new_elder_has_name"),
        "elder_invites",
        "kind <> 'new_elder' OR elder_display_name IS NOT NULL",
    )
    op.create_check_constraint(
        op.f("ck_elder_invites_target_matches_kind"),
        "elder_invites",
        "(kind = 'device_login') = (target_elder_user_id IS NOT NULL)",
    )

    # Aşama 1'de kabul edilmiş davetler için aile bağını geriye dönük oluştur.
    op.execute(
        """
        INSERT INTO care_links (id, family_user_id, elder_user_id, status, consented_at, created_at)
        SELECT gen_random_uuid(), created_by_id, elder_user_id, 'active', redeemed_at, redeemed_at
        FROM elder_invites
        WHERE elder_user_id IS NOT NULL AND redeemed_at IS NOT NULL
        ON CONFLICT DO NOTHING
        """
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_constraint(
        op.f("ck_elder_invites_target_matches_kind"), "elder_invites", type_="check"
    )
    op.drop_constraint(op.f("ck_elder_invites_new_elder_has_name"), "elder_invites", type_="check")
    op.execute("DELETE FROM elder_invites WHERE elder_display_name IS NULL")
    op.alter_column(
        "elder_invites", "elder_display_name", existing_type=sa.String(length=80), nullable=False
    )
    op.drop_constraint(
        op.f("fk_elder_invites_target_elder_user_id_users"), "elder_invites", type_="foreignkey"
    )
    op.drop_column("elder_invites", "target_elder_user_id")
    op.drop_column("elder_invites", "kind")
    invite_kind.drop(op.get_bind(), checkfirst=True)

    op.drop_index(
        "uq_care_links_active_pair",
        table_name="care_links",
        postgresql_where=sa.text("status = 'active'"),
    )
    op.drop_index(op.f("ix_care_links_family_user_id"), table_name="care_links")
    op.drop_index(op.f("ix_care_links_elder_user_id"), table_name="care_links")
    op.drop_table("care_links")
    sa.Enum(name="care_link_status").drop(op.get_bind(), checkfirst=True)
