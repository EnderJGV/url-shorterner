"""Regras de destino, teste A/B, prévia para redes sociais e tipo de redirecionamento."""
import sqlalchemy as sa
from alembic import op

revision = "0013"
down_revision = "0012"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "link_rules",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("link_id", sa.Integer(), sa.ForeignKey("links.id", ondelete="CASCADE"), nullable=False),
        sa.Column("kind", sa.String(20), nullable=False),
        sa.Column("value", sa.String(100)),
        sa.Column("url", sa.String(2048), nullable=False),
        sa.Column("weight", sa.Integer(), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False),
    )
    op.create_index("ix_link_rules_link_id", "link_rules", ["link_id"])
    op.add_column("links", sa.Column("og_title", sa.String(200)))
    op.add_column("links", sa.Column("og_description", sa.String(500)))
    op.add_column("links", sa.Column("og_image", sa.String(2048)))
    op.add_column("links", sa.Column("redirect_type", sa.Integer(), server_default="307", nullable=False))
    op.add_column("click_logs", sa.Column("target_url", sa.String(2048)))


def downgrade() -> None:
    op.drop_column("click_logs", "target_url")
    for column in ("redirect_type", "og_image", "og_description", "og_title"):
        op.drop_column("links", column)
    op.drop_index("ix_link_rules_link_id", table_name="link_rules")
    op.drop_table("link_rules")
