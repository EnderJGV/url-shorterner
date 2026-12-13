from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

import pytest
from sqlalchemy import select, update

from app import mailer, models, worker
from app.database import SessionLocal

CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/158.0 Safari/537.36"
SAFARI_IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1"
EDGE = "Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/158.0 Safari/537.36 Edg/158.0"


def create(client, code, **fields):
    assert client.post("/api/links", json={"original_url": "https://example.com", "custom_alias": code, **fields}).status_code == 201


def test_unique_visitors_without_storing_the_ip(client):
    create(client, "unicos")
    for ip in ("200.1.1.1", "200.1.1.1", "200.2.2.2"):
        client.get("/unicos", headers={"X-Forwarded-For": ip})
    # O TestClient sempre usa o mesmo IP; o hash muda com o user agent
    client.get("/unicos", headers={"User-Agent": SAFARI_IPHONE})
    stats = client.get("/api/links/unicos/stats", params={"days": 7}).json()
    assert stats["period_total"] == 4
    assert stats["unique_visitors"] == 2
    assert stats["by_day"][-1]["visitors"] == 2
    with SessionLocal() as db:
        hashes = db.scalars(select(models.ClickLog.visitor_hash)).all()
        assert all(len(value) == 64 for value in hashes)
        assert "testclient" not in "".join(hashes)


def test_old_salts_are_deleted(client):
    with SessionLocal() as db:
        db.add(models.DailySalt(day=datetime.now(timezone.utc).date() - timedelta(days=5), salt="velho"))
        db.commit()
        worker.cleanup(db)
        assert db.scalar(select(models.DailySalt).where(models.DailySalt.salt == "velho")) is None


def test_browsers_and_systems(client):
    create(client, "nav")
    for agent in (CHROME, CHROME, SAFARI_IPHONE, EDGE):
        client.get("/nav", headers={"User-Agent": agent})
    stats = client.get("/api/links/nav/stats").json()
    assert {row["browser"]: row["clicks"] for row in stats["browsers"]} == {"chrome": 2, "safari": 1, "edge": 1}
    assert {row["system"]: row["clicks"] for row in stats["systems"]} == {"windows": 3, "ios": 1}
    csv = client.get("/api/clicks.csv", params={"code": "nav"}).text
    assert "navegador;sistema" in csv and ";edge;windows;" in csv


def test_compare_links(client):
    create(client, "um-link")
    create(client, "outro")
    client.get("/um-link")
    series = client.get("/api/stats/compare", params={"codes": "um-link,outro", "days": 7}).json()
    assert [(item["code"], item["total"], len(item["by_day"])) for item in series] == [("um-link", 1, 7), ("outro", 0, 7)]
    assert client.get("/api/stats/compare", params={"codes": "um-link"}).status_code == 422
    assert client.get("/api/stats/compare", params={"codes": "um-link,nada"}).status_code == 404


@pytest.fixture
def sent(monkeypatch):
    messages = []
    monkeypatch.setattr(mailer, "send", lambda to, subject, body: messages.append((to, subject, body)))
    return messages


def test_click_alert_fires_once_by_email(client, sent):
    create(client, "meta")
    alert = client.post("/api/links/meta/alerts", json={"kind": "clicks_over", "threshold": 2}).json()
    assert (alert["channel"], alert["fired_at"]) == ("email", None)
    client.get("/meta")
    with SessionLocal() as db:
        worker.evaluate_alerts(db)
    assert sent == []
    client.get("/meta")
    with SessionLocal() as db:
        worker.evaluate_alerts(db)
        worker.evaluate_alerts(db)
    [(to, subject, body)] = sent
    assert (to, subject) == ("ana@example.com", "/meta passou de 2 acessos")
    assert client.get("/api/links/meta/alerts").json()[0]["fired_at"] is not None


def test_expiring_alert_by_webhook(client, monkeypatch):
    from app import webhooks

    monkeypatch.setattr(webhooks, "destination_problem", lambda url: None)
    space = client.get("/api/workspaces").json()[0]["id"]
    client.post(f"/api/workspaces/{space}/webhooks", json={"url": "https://hooks.example.com/x", "events": ["alert.fired"]})
    soon = (datetime.now(timezone.utc) + timedelta(hours=10)).isoformat()
    create(client, "acaba", expires_at=soon)
    client.post("/api/links/acaba/alerts", json={"kind": "expiring_soon", "threshold": 24, "channel": "webhook"})
    with SessionLocal() as db:
        worker.evaluate_alerts(db)
        delivery = db.scalar(select(models.WebhookDelivery))
    assert delivery.event == "alert.fired"
    assert delivery.payload["data"]["code"] == "acaba"


def test_alerts_need_editor_and_can_be_deleted(client, other_client):
    create(client, "alvo")
    alert = client.post("/api/links/alvo/alerts", json={"kind": "clicks_over", "threshold": 10}).json()
    assert other_client.delete(f"/api/alerts/{alert['id']}").status_code == 404
    assert client.delete(f"/api/alerts/{alert['id']}").status_code == 204
    assert client.get("/api/links/alvo/alerts").json() == []


def test_weekly_report_on_monday_morning(client, sent, monkeypatch):
    space = client.get("/api/workspaces").json()[0]["id"]
    assert client.put(f"/api/workspaces/{space}/preferences", json={"weekly_report": True}).json()["weekly_report"] is True
    assert client.patch("/api/auth/me", json={"timezone": "America/Sao_Paulo"}).status_code == 200
    assert client.patch("/api/auth/me", json={"timezone": "Lugar/Nenhum"}).status_code == 422
    create(client, "semana")

    def at(moment):
        class Fixed(datetime):
            @classmethod
            def now(cls, tz=None):
                return moment.astimezone(tz) if tz else moment

        monkeypatch.setattr(worker, "datetime", Fixed)
        with SessionLocal() as db:
            worker.weekly_reports(db)

    sp = ZoneInfo("America/Sao_Paulo")
    at(datetime(2026, 12, 14, 7, 0, tzinfo=sp))  # segunda, cedo demais
    assert sent == []
    at(datetime(2026, 12, 14, 8, 30, tzinfo=sp))
    at(datetime(2026, 12, 14, 9, 30, tzinfo=sp))  # já enviado nesta semana
    [(to, subject, body)] = sent
    assert (to, subject) == ("ana@example.com", "Resumo da semana: Ana")
    assert "Acessos: 0" in body
