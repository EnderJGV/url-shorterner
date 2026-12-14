"""Visitantes únicos, alertas, relatório semanal e fuso das contas."""
import sqlalchemy as sa
from alembic import op

revision = "0014"
down_revision = "0013"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "daily_salts",
        sa.Column("day", sa.Date(), primary_key=True),
        sa.Column("salt", sa.String(64), nullable=False),
    )
    op.add_column("click_logs", sa.Column("visitor_hash", sa.String(64)))
    op.create_table(
        "alerts",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("workspace_id", sa.Integer(), sa.ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False),
        sa.Column("link_id", sa.Integer(), sa.ForeignKey("links.id", ondelete="CASCADE"), nullable=False),
        sa.Column("kind", sa.String(20), nullable=False),
        sa.Column("threshold", sa.Integer(), nullable=False),
        sa.Column("channel", sa.String(20), nullable=False),
        sa.Column("created_by", sa.Integer(), sa.ForeignKey("users.id", ondelete="SET NULL")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("fired_at", sa.DateTime(timezone=True)),
    )
    op.create_index("ix_alerts_workspace_id", "alerts", ["workspace_id"])
    op.create_index("ix_alerts_link_id", "alerts", ["link_id"])
    op.add_column("memberships", sa.Column("weekly_report", sa.Boolean(), server_default="false", nullable=False))
    op.add_column("memberships", sa.Column("last_report_at", sa.DateTime(timezone=True)))
    op.add_column("users", sa.Column("timezone", sa.String(64), server_default="America/Sao_Paulo", nullable=False))


def downgrade() -> None:
    op.drop_column("users", "timezone")
    op.drop_column("memberships", "last_report_at")
    op.drop_column("memberships", "weekly_report")
    op.drop_table("alerts")
    op.drop_column("click_logs", "visitor_hash")
    op.drop_table("daily_salts")
