from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.config import Config
from alembic.migration import MigrationContext
from sqlalchemy import text

from app.config import BASE_DIR
from app.database import Base, engine

CONFIG = Config(BASE_DIR / "alembic.ini")


def test_migrations_match_models(client):
    with engine.connect() as conn:
        assert compare_metadata(MigrationContext.configure(conn), Base.metadata) == []


def test_adopts_database_created_before_alembic_without_losing_data(client):
    client.post("/api/links", json={"original_url": "https://example.com", "custom_alias": "antigo"})
    client.get("/antigo")
    # Volta ao formato antigo, que não tinha controle de versão
    command.downgrade(CONFIG, "0001")
    with engine.begin() as conn:
        conn.execute(text("DROP TABLE alembic_version"))

    command.upgrade(CONFIG, "head")
    assert client.get("/api/links/antigo").json()["clicks"] == 1
    assert client.delete("/api/links/antigo").status_code == 204
