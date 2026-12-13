"""Tags, lixeira, senha, agendamento, página alternativa e domínios próprios."""
import sqlalchemy as sa
from alembic import op

revision = "0012"
down_revision = "0011"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "domains",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("workspace_id", sa.Integer(), sa.ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False),
        sa.Column("hostname", sa.String(253), nullable=False, unique=True),
        sa.Column("verification_token", sa.String(64), nullable=False),
        sa.Column("verified_at", sa.DateTime(timezone=True)),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_domains_workspace_id", "domains", ["workspace_id"])
    op.create_table(
        "tags",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("workspace_id", sa.Integer(), sa.ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False),
        sa.Column("name", sa.String(40), nullable=False),
        sa.Column("color", sa.String(20), nullable=False),
        sa.UniqueConstraint("workspace_id", "name"),
    )
    op.create_table(
        "link_tags",
        sa.Column("link_id", sa.Integer(), sa.ForeignKey("links.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("tag_id", sa.Integer(), sa.ForeignKey("tags.id", ondelete="CASCADE"), primary_key=True),
    )
    op.create_index("ix_link_tags_tag_id", "link_tags", ["tag_id"])
    op.add_column("links", sa.Column("deleted_at", sa.DateTime(timezone=True)))
    op.add_column("links", sa.Column("password_hash", sa.String(255)))
    op.add_column("links", sa.Column("starts_at", sa.DateTime(timezone=True)))
    op.add_column("links", sa.Column("fallback_url", sa.String(2048)))
    op.add_column("links", sa.Column("domain_id", sa.Integer(), sa.ForeignKey("domains.id", ondelete="SET NULL")))


def downgrade() -> None:
    for column in ("domain_id", "fallback_url", "starts_at", "password_hash", "deleted_at"):
        op.drop_column("links", column)
    op.drop_index("ix_link_tags_tag_id", table_name="link_tags")
    op.drop_table("link_tags")
    op.drop_table("tags")
    op.drop_index("ix_domains_workspace_id", table_name="domains")
    op.drop_table("domains")
