"""Região e origem de cada acesso. Acessos antigos ficam sem esses dados."""
import sqlalchemy as sa
from alembic import op

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None

COLUMNS = {
    "country": 2,
    "region": 100,
    "city": 100,
    "source": 100,
    "utm_source": 100,
    "utm_medium": 100,
    "utm_campaign": 100,
}


def upgrade() -> None:
    for name, size in COLUMNS.items():
        op.add_column("click_logs", sa.Column(name, sa.String(size)))


def downgrade() -> None:
    for name in COLUMNS:
        op.drop_column("click_logs", name)
