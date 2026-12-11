from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.config import Config
from alembic.migration import MigrationContext
from conftest import register
from fastapi.testclient import TestClient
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
    # As contas não existiam: quem criar a primeira recebe os links, e a segunda não
    assert client.get("/api/links").status_code == 401
    assert client.get("/antigo").status_code == 307
    register(client)
    assert client.get("/api/links/antigo").json()["clicks"] == 2
    second = TestClient(client.app)
    register(second, email="bia@example.com")
    assert second.get("/api/links").json() == []
    assert client.delete("/api/links/antigo").status_code == 204
