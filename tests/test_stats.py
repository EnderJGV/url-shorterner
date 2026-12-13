from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

import pytest
from sqlalchemy import select, update

from app import models
from app.database import SessionLocal

CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/158.0.0.0 Safari/537.36"
SAO_PAULO = ZoneInfo("America/Sao_Paulo")


def create(client, code, **fields):
    response = client.post(
        "/api/links", json={"original_url": "https://example.com", "custom_alias": code, **fields}
    )
    assert response.status_code == 201


def add_clicks(code, *moments, user_agent=CHROME):
    with SessionLocal() as db:
        link_id = db.scalar(select(models.Link.id).where(models.Link.code == code))
        db.add_all(
            models.ClickLog(link_id=link_id, accessed_at=moment, user_agent=user_agent) for moment in moments
        )
        # Como faz o redirecionamento
        db.execute(
            update(models.Link).where(models.Link.id == link_id).values(click_count=models.Link.click_count + len(moments))
        )
        db.commit()


def now():
    return datetime.now(timezone.utc)


def test_lists_all_links_newest_first(client):
    assert client.get("/api/links").json() == []
    create(client, "velho", max_clicks=1)
    create(client, "novo")
    add_clicks("velho", now())

    links = client.get("/api/links").json()
    assert [(link["code"], link["clicks"], link["status"]) for link in links] == [
        ("novo", 0, "active"),
        ("velho", 1, "expired"),
    ]
    assert links[1] == client.get("/api/links/velho").json()


def test_link_stats_only_count_that_link_and_period(client):
    create(client, "primeiro")
    create(client, "dois")
    add_clicks("primeiro", now(), now(), now() - timedelta(days=40))
    add_clicks("dois", now())

    stats = client.get("/api/links/primeiro/stats", params={"days": 7}).json()
    assert (stats["total"], stats["period_total"]) == (3, 2)
    assert len(stats["by_day"]) == 7
    assert [day["clicks"] for day in stats["by_day"]] == [0, 0, 0, 0, 0, 0, 2]
    assert client.get("/api/links/primeiro/stats", params={"days": 90}).json()["period_total"] == 3


def test_compares_with_the_previous_period(client):
    create(client, "antes")
    # Fora: mais velho que o período anterior, e 7 dias atrás porém mais tarde do que agora
    add_clicks("antes", now(), now() - timedelta(days=8), now() - timedelta(days=9), now() - timedelta(days=20))
    add_clicks("antes", now() - timedelta(days=7) + timedelta(seconds=60))
    stats = client.get("/api/links/antes/stats", params={"days": 7}).json()
    assert stats["previous_total"] == 2


def test_custom_period_with_previous_of_same_size(client):
    create(client, "datas")
    day = datetime(2026, 3, 10, 15, tzinfo=timezone.utc)
    add_clicks("datas", day, day, day - timedelta(days=1), day - timedelta(days=4), day - timedelta(days=7))
    stats = client.get("/api/links/datas/stats", params={"start": "2026-03-08", "end": "2026-03-10"}).json()
    assert [entry["date"] for entry in stats["by_day"]] == ["2026-03-08", "2026-03-09", "2026-03-10"]
    assert [entry["clicks"] for entry in stats["by_day"]] == [0, 1, 2]
    # Período anterior: os 3 dias antes, de 5 a 7 de março
    assert (stats["period_total"], stats["previous_total"]) == (3, 1)

    csv_text = client.get("/api/clicks.csv", params={"start": "2026-03-10", "end": "2026-03-10"}).text
    assert len(csv_text.strip().splitlines()) == 3


@pytest.mark.parametrize(
    "params",
    [
        {"start": "2026-03-10"},
        {"end": "2026-03-10"},
        {"start": "2026-03-10", "end": "2026-03-01"},
        {"start": "2024-01-01", "end": "2026-01-01"},
        {"start": "10/03/2026", "end": "2026-03-11"},
    ],
)
def test_invalid_custom_period_returns_422(client, params):
    create(client, "datas")
    assert client.get("/api/links/datas/stats", params=params).status_code == 422
    assert client.get("/api/stats", params=params).status_code == 422


def test_hours_follow_the_timezone(client):
    create(client, "horas")
    # Uma segunda-feira recente, às 9h em São Paulo
    local = datetime.now(SAO_PAULO)
    monday = (local - timedelta(days=local.weekday() + 7)).replace(hour=9, minute=15)
    add_clicks("horas", monday, monday)
    stats = client.get("/api/links/horas/stats", params={"tz": "America/Sao_Paulo"}).json()
    assert stats["by_hour"] == [{"weekday": 1, "hour": 9, "clicks": 2}]
    assert client.get("/api/links/horas/stats").json()["by_hour"][0]["hour"] == 12


def test_days_follow_the_timezone(client):
    create(client, "fuso")
    # 23h30 de ontem em São Paulo já é hoje em UTC
    today = datetime.now(SAO_PAULO).replace(hour=0, minute=0, second=0, microsecond=0)
    moment = today - timedelta(minutes=30)
    add_clicks("fuso", moment)

    def day_of_click(tz):
        days = client.get("/api/links/fuso/stats", params={"days": 7, "tz": tz}).json()["by_day"]
        return [day["date"] for day in days if day["clicks"]]

    assert day_of_click("America/Sao_Paulo") == [moment.date().isoformat()]
    assert day_of_click("UTC") == [moment.astimezone(timezone.utc).date().isoformat()]
    assert day_of_click("UTC") != day_of_click("America/Sao_Paulo")


@pytest.mark.parametrize(
    "user_agent, device",
    [
        (CHROME, "desktop"),
        ("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15", "desktop"),
        ("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148 Safari/604.1", "mobile"),
        ("Mozilla/5.0 (Linux; Android 15; Pixel 9) Chrome/158.0 Mobile Safari/537.36", "mobile"),
        ("Mozilla/5.0 (Linux; Android 15; SM-X910) Chrome/158.0 Safari/537.36", "tablet"),
        ("Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) Mobile/15E148 Safari/604.1", "tablet"),
        ("WhatsApp/2.24.1 A", "bot"),
        ("Mozilla/5.0 (Linux; Android 6.0.1) Mobile Safari/537.36 (compatible; Googlebot/2.1)", "bot"),
        ("", "unknown"),
    ],
)
def test_detects_device(client, user_agent, device):
    create(client, "agente")
    add_clicks("agente", now(), user_agent=user_agent)
    assert client.get("/api/links/agente/stats").json()["devices"] == [{"device": device, "clicks": 1}]


def test_overview_sums_all_links(client):
    empty = client.get("/api/stats").json()
    assert (empty["total"], empty["last_access"], empty["links_total"], empty["top_links"]) == (0, None, 0, [])

    create(client, "primeiro", max_clicks=1)
    create(client, "dois")
    create(client, "parado")
    add_clicks("primeiro", now())
    add_clicks("dois", now(), now(), now() - timedelta(days=40))

    overview = client.get("/api/stats", params={"days": 30}).json()
    assert (overview["total"], overview["period_total"]) == (4, 3)
    assert (overview["links_total"], overview["links_active"]) == (3, 2)
    assert [(link["code"], link["clicks"]) for link in overview["top_links"]] == [("dois", 2), ("primeiro", 1)]


@pytest.mark.parametrize("params", [{"days": 5}, {"days": "abc"}, {"tz": "Marte/Base"}, {"tz": "../etc"}, {"tz": ""}])
def test_invalid_filters_return_422(client, params):
    create(client, "filtro")
    assert client.get("/api/links/filtro/stats", params=params).status_code == 422
    assert client.get("/api/stats", params=params).status_code == 422


def test_stats_of_unknown_link_return_404(client):
    assert client.get("/api/links/nada/stats").status_code == 404
