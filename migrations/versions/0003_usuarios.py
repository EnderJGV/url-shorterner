"""Usuários, sessões e espaços de trabalho. Cada link passa a pertencer a um espaço."""
import sqlalchemy as sa
from alembic import op

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("email", sa.String(254), nullable=False),
        sa.Column("name", sa.String(80), nullable=False),
        sa.Column("password_hash", sa.String(255), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_users_email", "users", ["email"], unique=True)

    op.create_table(
        "sessions",
        sa.Column("token_hash", sa.String(64), primary_key=True),
        sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_sessions_user_id", "sessions", ["user_id"])

    op.create_table(
        "workspaces",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("name", sa.String(80), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_table(
        "memberships",
        sa.Column(
            "workspace_id", sa.Integer, sa.ForeignKey("workspaces.id", ondelete="CASCADE"), primary_key=True
        ),
        sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("role", sa.String(20), nullable=False),
    )
    op.create_index("ix_memberships_user_id", "memberships", ["user_id"])

    # Links criados antes do login ficam em um espaço sem dono, entregue a quem criar a primeira conta
    op.add_column("links", sa.Column("workspace_id", sa.Integer))
    op.execute("""
        INSERT INTO workspaces (name, created_at)
        SELECT 'Links anteriores', now() WHERE EXISTS (SELECT 1 FROM links)
    """)
    op.execute("UPDATE links SET workspace_id = (SELECT max(id) FROM workspaces)")
    op.alter_column("links", "workspace_id", nullable=False)
    op.create_foreign_key("links_workspace_id_fkey", "links", "workspaces", ["workspace_id"], ["id"])
    op.create_index("ix_links_workspace_id", "links", ["workspace_id"])


def downgrade() -> None:
    op.drop_column("links", "workspace_id")
    op.drop_table("memberships")
    op.drop_table("workspaces")
    op.drop_table("sessions")
    op.drop_table("users")
