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
os.environ["LOCAL_ACCESS_IP"] = ""
os.environ["GEOIP_DB_PATH"] = "nao-existe.mmdb"  # os testes não dependem do download
app.config.settings = Settings()

from argon2 import PasswordHasher  # noqa: E402

from app import auth  # noqa: E402
from app.database import Base, engine  # noqa: E402
from app.main import app as fastapi_app  # noqa: E402

assert engine.url.database == TEST_DB
# Argon2 é lento de propósito: nos testes, usa o mínimo
auth._hasher = PasswordHasher(time_cost=1, memory_cost=8, parallelism=1)


@pytest.fixture
def anonymous():
    """Cliente sem login, com o banco vazio."""
    Base.metadata.drop_all(engine)
    with engine.begin() as conn:
        conn.execute(text("DROP TABLE IF EXISTS alembic_version"))
    with TestClient(fastapi_app, follow_redirects=False) as test_client:
        yield test_client


def register(client, email="ana@example.com", password="senha-de-teste", name="Ana"):
    return client.post("/api/auth/register", json={"name": name, "email": email, "password": password})


@pytest.fixture
def client(anonymous):
    """Cliente já conectado."""
    assert register(anonymous).status_code == 201
    return anonymous


@pytest.fixture
def other_client(client):
    """Outra pessoa conectada, no mesmo banco."""
    other = TestClient(fastapi_app, follow_redirects=False)
    assert register(other, email="bia@example.com", name="Bia").status_code == 201
    return other


@pytest.fixture
def outbox(monkeypatch):
    """E-mails enviados durante o teste, em vez de ir para o SMTP."""
    from app import mailer

    sent = []
    monkeypatch.setattr(mailer, "_deliver", sent.append)
    return sent
