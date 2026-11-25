"""add reminder rules and occurrences

Revision ID: 01d162b03c1a
Revises: 49387deb7b46
Create Date: 2026-11-25 17:30:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = "01d162b03c1a"
down_revision: str | Sequence[str] | None = "49387deb7b46"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

reminder_kind = postgresql.ENUM(
    "meal", "medication", "sleep", name="reminder_kind", create_type=False
)
occurrence_status = postgresql.ENUM(
    "scheduled",
    "acknowledged",
    "missed",
    "acknowledged_late",
    "cancelled",
    name="occurrence_status",
    create_type=False,
)


def upgrade() -> None:
    """Upgrade schema."""
    bind = op.get_bind()
    reminder_kind.create(bind, checkfirst=True)
    occurrence_status.create(bind, checkfirst=True)

    op.create_table(
        "reminder_rules",
        sa.Column("elder_user_id", sa.Uuid(), nullable=False),
        sa.Column("created_by_user_id", sa.Uuid(), nullable=True),
        sa.Column("kind", reminder_kind, nullable=False),
        sa.Column("title", sa.String(length=80), nullable=False),
        sa.Column("note", sa.String(length=300), nullable=True),
        sa.Column("local_time", sa.Time(), nullable=False),
        sa.Column("weekdays", postgresql.ARRAY(sa.SmallInteger()), nullable=False),
        sa.Column("timezone", sa.String(length=64), nullable=False),
        sa.Column("ack_window_minutes", sa.Integer(), nullable=False),
        sa.Column("active", sa.Boolean(), server_default="true", nullable=False),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "ack_window_minutes BETWEEN 5 AND 240",
            name=op.f("ck_reminder_rules_ack_window_range"),
        ),
        sa.CheckConstraint(
            "cardinality(weekdays) >= 1 AND weekdays <@ ARRAY[1,2,3,4,5,6,7]::smallint[]",
            name=op.f("ck_reminder_rules_weekdays_valid"),
        ),
        sa.ForeignKeyConstraint(
            ["created_by_user_id"],
            ["users.id"],
            name=op.f("fk_reminder_rules_created_by_user_id_users"),
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["elder_user_id"],
            ["users.id"],
            name=op.f("fk_reminder_rules_elder_user_id_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_reminder_rules")),
    )
    op.create_index(
        op.f("ix_reminder_rules_elder_user_id"), "reminder_rules", ["elder_user_id"], unique=False
    )

    op.create_table(
        "reminder_occurrences",
        sa.Column("rule_id", sa.Uuid(), nullable=False),
        sa.Column("elder_user_id", sa.Uuid(), nullable=False),
        sa.Column("kind", reminder_kind, nullable=False),
        sa.Column("title", sa.String(length=80), nullable=False),
        sa.Column("note", sa.String(length=300), nullable=True),
        sa.Column("local_date", sa.Date(), nullable=False),
        sa.Column("scheduled_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("deadline_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("status", occurrence_status, nullable=False),
        sa.Column("acknowledged_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("missed_at", sa.DateTime(timezone=True), nullable=True),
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
            name=op.f("fk_reminder_occurrences_elder_user_id_users"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["rule_id"],
            ["reminder_rules.id"],
            name=op.f("fk_reminder_occurrences_rule_id_reminder_rules"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_reminder_occurrences")),
        sa.UniqueConstraint("rule_id", "local_date", name="uq_reminder_occurrences_rule_day"),
    )
    op.create_index(
        "ix_reminder_occurrences_elder_scheduled",
        "reminder_occurrences",
        ["elder_user_id", "scheduled_at"],
        unique=False,
    )
    op.create_index(
        "ix_reminder_occurrences_status_deadline",
        "reminder_occurrences",
        ["status", "deadline_at"],
        unique=False,
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_index("ix_reminder_occurrences_status_deadline", table_name="reminder_occurrences")
    op.drop_index("ix_reminder_occurrences_elder_scheduled", table_name="reminder_occurrences")
    op.drop_table("reminder_occurrences")
    op.drop_index(op.f("ix_reminder_rules_elder_user_id"), table_name="reminder_rules")
    op.drop_table("reminder_rules")
    bind = op.get_bind()
    occurrence_status.drop(bind, checkfirst=True)
    reminder_kind.drop(bind, checkfirst=True)
