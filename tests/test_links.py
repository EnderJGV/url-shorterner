from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import update

from app import models
from app.database import SessionLocal

URL = "https://example.com/"


def create(client, **fields):
    return client.post("/links", json={"original_url": URL, **fields})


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
    assert client.get("/links/nada").status_code == 404


def test_expires_after_max_clicks(client):
    create(client, custom_alias="dois", max_clicks=2)
    assert [client.get("/dois").status_code for _ in range(3)] == [307, 307, 410]


@pytest.mark.parametrize("user_agent", ["", "x" * 2000])
def test_counts_clicks_with_unusual_user_agent(client, user_agent):
    create(client, custom_alias="agente")
    client.get("/agente", headers={"user-agent": user_agent})
    assert client.get("/links/agente").json()["clicks"] == 1


def test_details_do_not_count_as_click(client):
    create(client, custom_alias="stats", max_clicks=1)
    client.get("/links/stats")
    details = client.get("/links/stats").json()
    assert (details["clicks"], details["status"]) == (0, "active")

    client.get("/stats")
    details = client.get("/links/stats").json()
    assert (details["clicks"], details["status"]) == (1, "expired")


@pytest.mark.parametrize(
    "values",
    [{"is_active": False}, {"expires_at": datetime.now(timezone.utc) - timedelta(minutes=1)}],
)
def test_inactive_or_past_date_returns_410(client, values):
    create(client, custom_alias="velho")
    with SessionLocal() as db:
        db.execute(update(models.Link).values(**values))
        db.commit()
    assert client.get("/velho").status_code == 410
    assert client.get("/links/velho").json()["status"] == "expired"
