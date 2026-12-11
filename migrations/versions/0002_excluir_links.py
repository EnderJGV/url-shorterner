"""Apaga os cliques junto com o link e indexa os cliques por link e data."""
from alembic import op

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None

FK = "click_logs_link_id_fkey"


def upgrade() -> None:
    op.drop_constraint(FK, "click_logs", type_="foreignkey")
    op.create_foreign_key(FK, "click_logs", "links", ["link_id"], ["id"], ondelete="CASCADE")
    op.create_index("ix_click_logs_link_id_accessed_at", "click_logs", ["link_id", "accessed_at"])


def downgrade() -> None:
    op.drop_index("ix_click_logs_link_id_accessed_at", "click_logs")
    op.drop_constraint(FK, "click_logs", type_="foreignkey")
    op.create_foreign_key(FK, "click_logs", "links", ["link_id"], ["id"])
