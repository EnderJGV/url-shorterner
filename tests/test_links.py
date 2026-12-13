from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import func, select, update

from app import models
from app.database import SessionLocal
from app.services import register_click

URL = "https://example.com/"


def create(client, **fields):
    return client.post("/api/links", json={"original_url": URL, **fields})


def test_creates_random_code(client):
    response = create(client)
    assert response.status_code == 201
    assert len(response.json()["code"]) == 6


def test_redirects_to_original_url(client):
    create(client, custom_alias="meu-link")
    response = client.get("/meu-link")
    assert response.status_code == 307
    assert response.headers["location"] == URL


def test_duplicate_alias_returns_409(client):
    assert create(client, custom_alias="meu-link").status_code == 201
    assert create(client, custom_alias="meu-link").status_code == 409


@pytest.mark.parametrize(
    "fields",
    [
        {"original_url": "nao-e-url"},
        {"original_url": "https://example.com/" + "a" * 2048},
        {"custom_alias": "ab"},
        {"custom_alias": "a/bcd"},
        {"custom_alias": "links"},
        {"custom_alias": "DOCS"},
        {"max_clicks": 0},
        {"max_clicks": 2**31},
        {"expires_at": "2020-01-01T00:00:00Z"},
        {"expires_at": "2099-01-01T00:00:00"},
    ],
)
def test_invalid_input_returns_422(client, fields):
    assert create(client, **fields).status_code == 422


def test_unknown_code_returns_404(client):
    assert client.get("/nada").status_code == 404
    assert client.get("/api/links/nada").status_code == 404


def test_expires_after_max_clicks(client):
    create(client, custom_alias="dois", max_clicks=2)
    assert [client.get("/dois").status_code for _ in range(3)] == [307, 307, 410]


@pytest.mark.parametrize("user_agent", ["", "x" * 2000])
def test_counts_clicks_with_unusual_user_agent(client, user_agent):
    create(client, custom_alias="agente")
    client.get("/agente", headers={"user-agent": user_agent})
    assert client.get("/api/links/agente").json()["clicks"] == 1


def test_details_do_not_count_as_click(client):
    create(client, custom_alias="stats", max_clicks=1)
    client.get("/api/links/stats")
    details = client.get("/api/links/stats").json()
    assert (details["clicks"], details["status"]) == (0, "active")

    client.get("/stats")
    details = client.get("/api/links/stats").json()
    assert (details["clicks"], details["status"]) == (1, "expired")


def test_past_date_returns_410(client):
    create(client, custom_alias="velho")
    with SessionLocal() as db:
        db.execute(update(models.Link).values(expires_at=datetime.now(timezone.utc) - timedelta(minutes=1)))
        db.commit()
    assert client.get("/velho").status_code == 410
    assert client.get("/api/links/velho").json()["status"] == "expired"


def test_edits_destination_without_losing_clicks(client):
    create(client, custom_alias="editar", max_clicks=5)
    client.get("/editar")
    response = client.patch("/api/links/editar", json={"original_url": "https://example.com/novo"})
    assert response.status_code == 200
    assert (response.json()["clicks"], response.json()["max_clicks"]) == (1, 5)

    redirect = client.get("/editar")
    assert redirect.headers["location"] == "https://example.com/novo"
    assert redirect.headers["cache-control"] == "no-store"


def test_null_removes_limits(client):
    create(client, custom_alias="limites", max_clicks=1, expires_at="2099-01-01T00:00:00Z")
    client.get("/limites")
    assert client.get("/limites").status_code == 410
    link = client.patch("/api/links/limites", json={"max_clicks": None, "expires_at": None}).json()
    assert (link["max_clicks"], link["expires_at"], link["status"]) == (None, None, "active")
    assert client.get("/limites").status_code == 307


def test_pauses_and_resumes(client):
    create(client, custom_alias="pausa")
    assert client.patch("/api/links/pausa", json={"is_active": False}).json()["status"] == "paused"
    blocked = client.get("/pausa")
    assert (blocked.status_code, blocked.json()["detail"]) == (410, "Este link está pausado.")
    assert blocked.headers["cache-control"] == "no-store"

    assert client.patch("/api/links/pausa", json={"is_active": True}).json()["status"] == "active"
    assert client.get("/pausa").status_code == 307
    assert client.get("/api/links/pausa").json()["clicks"] == 1


@pytest.mark.parametrize(
    "changes",
    [
        {"original_url": None},
        {"original_url": "nao-e-url"},
        {"is_active": None},
        {"max_clicks": 0},
        {"expires_at": "2020-01-01T00:00:00Z"},
        {"code": "outro"},
    ],
)
def test_invalid_edit_returns_422_and_changes_nothing(client, changes):
    create(client, custom_alias="intacto")
    before = client.get("/api/links/intacto").json()
    assert client.patch("/api/links/intacto", json=changes).status_code == 422
    assert client.get("/api/links/intacto").json() == before


def test_deletes_link_and_its_clicks_only(client):
    create(client, custom_alias="apagar")
    create(client, custom_alias="manter")
    client.get("/apagar")
    client.get("/manter")
    assert client.delete("/api/links/apagar").status_code == 204  # vai para a lixeira
    assert client.get("/apagar").status_code == 404
    with SessionLocal() as db:
        assert db.scalar(select(func.count()).select_from(models.ClickLog)) == 2
    assert client.delete("/api/links/apagar", params={"permanent": True}).status_code == 204
    assert client.get("/api/links/manter").json()["clicks"] == 1
    with SessionLocal() as db:
        assert db.scalar(select(func.count()).select_from(models.ClickLog)) == 1


def test_click_on_deleted_link_is_ignored(client):
    register_click(999, None, {"user_agent": "x"})


def test_edit_and_delete_unknown_code_return_404(client):
    assert client.patch("/api/links/nada", json={}).status_code == 404
    assert client.delete("/api/links/nada").status_code == 404


def test_max_clicks_is_exact_with_simultaneous_accesses(client):
    """Antes, acessos simultâneos podiam passar um pouco do limite."""
    from concurrent.futures import ThreadPoolExecutor

    create(client, custom_alias="disputado", max_clicks=5)
    with ThreadPoolExecutor(max_workers=10) as pool:
        codes = list(pool.map(lambda _: client.get("/disputado").status_code, range(20)))
    assert codes.count(307) == 5
    assert codes.count(410) == 15
    assert client.get("/api/links/disputado").json()["clicks"] == 5


def test_click_count_survives_migration_from_existing_logs(client):
    from alembic import command
    from alembic.config import Config

    from app.config import BASE_DIR

    create(client, custom_alias="contado")
    for _ in range(3):
        client.get("/contado")
    config = Config(BASE_DIR / "alembic.ini")
    command.downgrade(config, "0005")
    command.upgrade(config, "head")
    assert client.get("/api/links/contado").json()["clicks"] == 3
