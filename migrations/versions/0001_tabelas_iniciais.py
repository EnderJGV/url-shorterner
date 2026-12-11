"""Tabelas iniciais.

IF NOT EXISTS: bancos criados antes do Alembic já têm estas tabelas e só passam a ser versionados.
"""
from alembic import op

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        CREATE TABLE IF NOT EXISTS links (
            id SERIAL PRIMARY KEY,
            code VARCHAR(20) NOT NULL,
            original_url VARCHAR(2048) NOT NULL,
            expires_at TIMESTAMP WITH TIME ZONE,
            max_clicks INTEGER,
            is_active BOOLEAN NOT NULL,
            created_at TIMESTAMP WITH TIME ZONE NOT NULL
        )
    """)
    op.execute("CREATE UNIQUE INDEX IF NOT EXISTS ix_links_code ON links (code)")
    op.execute("""
        CREATE TABLE IF NOT EXISTS click_logs (
            id SERIAL PRIMARY KEY,
            link_id INTEGER NOT NULL REFERENCES links (id),
            accessed_at TIMESTAMP WITH TIME ZONE NOT NULL,
            user_agent VARCHAR(512) NOT NULL
        )
    """)


def downgrade() -> None:
    op.drop_table("click_logs")
    op.drop_table("links")
