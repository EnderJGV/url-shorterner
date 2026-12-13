"""Total de acessos guardado no próprio link, para o max_clicks ser exato e a lista não contar os acessos toda vez."""
import sqlalchemy as sa
from alembic import op

revision = "0006"
down_revision = "0005"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("links", sa.Column("click_count", sa.Integer(), server_default="0", nullable=False))
    op.execute(
        "UPDATE links SET click_count = counts.total"
        " FROM (SELECT link_id, count(*) AS total FROM click_logs GROUP BY link_id) AS counts"
        " WHERE links.id = counts.link_id"
    )


def downgrade() -> None:
    op.drop_column("links", "click_count")
