"""Os testes usam um banco próprio (<DB_NAME>_test), criado e limpo automaticamente."""
import os

import psycopg
import pytest
from fastapi.testclient import TestClient
from psycopg import sql
from sqlalchemy import text

from app.config import Settings

base = Settings()
TEST_DB = base.db_name if base.db_name.endswith("_test") else f"{base.db_name}_test"

with psycopg.connect(
    host=base.db_host,
    port=base.db_port,
    user=base.db_user,
    password=base.db_password,
    dbname="postgres",
    autocommit=True,
) as conn:
    if not conn.execute("SELECT 1 FROM pg_database WHERE datname = %s", (TEST_DB,)).fetchone():
        conn.execute(sql.SQL("CREATE DATABASE {}").format(sql.Identifier(TEST_DB)))

# app.config já foi importado com o banco real: troca antes de criar a engine
import app.config  # noqa: E402

os.environ["DB_NAME"] = TEST_DB
app.config.settings = Settings()

from app.database import Base, engine  # noqa: E402
from app.main import app as fastapi_app  # noqa: E402

assert engine.url.database == TEST_DB


@pytest.fixture
def client():
    Base.metadata.drop_all(engine)
    with engine.begin() as conn:
        conn.execute(text("DROP TABLE IF EXISTS alembic_version"))
    with TestClient(fastapi_app, follow_redirects=False) as test_client:
        yield test_client
