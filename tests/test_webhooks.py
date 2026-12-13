import hashlib
import hmac
import json
from datetime import datetime, timedelta, timezone

import httpx
import pytest
from sqlalchemy import select, update

from app import models, webhooks, worker
from app.database import SessionLocal


@pytest.fixture
def receiver(monkeypatch):
    """Recebe os POSTs no lugar da internet. status pode ser trocado durante o teste."""
    state = {"status": 200, "requests": []}

    def post(url, content, headers, timeout, follow_redirects):
        state["requests"].append({"url": url, "body": json.loads(content), "raw": content, "headers": headers})
        if isinstance(state["status"], Exception):
            raise state["status"]
        return httpx.Response(state["status"], request=httpx.Request("POST", url))

    monkeypatch.setattr(webhooks.httpx, "post", post)
    monkeypatch.setattr(webhooks, "destination_problem", lambda url: None)
    return state


def space(client):
    return client.get("/api/workspaces").json()[0]["id"]


def add_hook(client, events=("link.created", "click.created"), url="https://hooks.example.com/recebe"):
    response = client.post(f"/api/workspaces/{space(client)}/webhooks", json={"url": url, "events": list(events)})
    assert response.status_code == 201, response.json()
    return response.json()


def run_worker():
    with SessionLocal() as db:
        return webhooks.deliver_pending(db)


def test_delivers_signed_events_after_the_change(client, receiver):
    hook = add_hook(client)
    client.post("/api/links", json={"original_url": "https://example.com", "custom_alias": "evento"})
    client.patch("/api/links/evento", json={"is_active": False})  # link.updated não foi escolhido
    assert receiver["requests"] == []  # só o worker envia

    assert run_worker() == 1
    [sent] = receiver["requests"]
    assert sent["body"]["event"] == "link.created"
    assert sent["body"]["data"]["code"] == "evento"
    expected = "sha256=" + hmac.new(hook["secret"].encode(), sent["raw"], hashlib.sha256).hexdigest()
    assert sent["headers"]["X-Signature"] == expected
    assert run_worker() == 0

    [delivery] = client.get(f"/api/workspaces/{space(client)}/webhooks/{hook['id']}/deliveries").json()
    assert (delivery["status"], delivery["attempts"], delivery["last_status_code"]) == ("delivered", 1, 200)


def test_click_event_has_no_ip(client, receiver):
    add_hook(client, events=["click.created"])
    client.post("/api/links", json={"original_url": "https://example.com", "custom_alias": "clicado"})
    client.get("/clicado?utm_source=newsletter")
    run_worker()
    [sent] = receiver["requests"]
    data = sent["body"]["data"]
    assert (data["code"], data["utm_source"]) == ("clicado", "newsletter")
    from app.services import CLICK_FIELDS

    assert set(data) == {"code", "accessed_at", *CLICK_FIELDS}  # nada de IP


def test_retries_with_backoff_and_disables_after_repeated_failures(client, receiver, monkeypatch):
    hook = add_hook(client, events=["link.created"])
    receiver["status"] = 500
    client.post("/api/links", json={"original_url": "https://example.com", "custom_alias": "falha"})
    run_worker()
    with SessionLocal() as db:
        delivery = db.scalar(select(models.WebhookDelivery))
        assert (delivery.status, delivery.attempts, delivery.last_error) == ("pending", 1, "Resposta 500")
        assert delivery.next_attempt_at > datetime.now(timezone.utc) + timedelta(seconds=20)
    assert run_worker() == 0  # ainda não é hora

    monkeypatch.setattr(webhooks, "MAX_FAILURES", 1)
    for _ in range(webhooks.MAX_ATTEMPTS):
        with SessionLocal() as db:
            db.execute(update(models.WebhookDelivery).values(next_attempt_at=datetime.now(timezone.utc)))
            db.commit()
        run_worker()
    [listed] = client.get(f"/api/workspaces/{space(client)}/webhooks").json()
    assert (listed["active"], listed["failures"]) == (False, 1)
    assert client.get(f"/api/workspaces/{space(client)}/webhooks/{hook['id']}/deliveries").json()[0]["status"] == "failed"

    # Desativado: novos eventos não entram na fila. Reativar zera as falhas
    client.post("/api/links", json={"original_url": "https://example.com", "custom_alias": "parado"})
    assert len(client.get(f"/api/workspaces/{space(client)}/webhooks/{hook['id']}/deliveries").json()) == 1
    reactivated = client.patch(f"/api/workspaces/{space(client)}/webhooks/{hook['id']}", json={"active": True}).json()
    assert (reactivated["active"], reactivated["failures"]) == (True, 0)


def test_test_button_sends_a_ping_now(client, receiver):
    hook = add_hook(client)
    result = client.post(f"/api/workspaces/{space(client)}/webhooks/{hook['id']}/test").json()
    assert (result["event"], result["status"]) == ("ping", "delivered")
    receiver["status"] = httpx.ConnectError("recusado")
    failed = client.post(f"/api/workspaces/{space(client)}/webhooks/{hook['id']}/test").json()
    assert failed["status"] == "failed" and "ConnectError" in failed["last_error"]
    [listed] = client.get(f"/api/workspaces/{space(client)}/webhooks").json()
    assert (listed["active"], listed["failures"]) == (True, 0)


def test_refuses_internal_addresses(client):
    for url in ("http://127.0.0.1:8000/x", "http://localhost/x", "http://169.254.169.254/latest", "http://10.0.0.5/"):
        response = client.post(f"/api/workspaces/{space(client)}/webhooks", json={"url": url, "events": ["link.created"]})
        assert response.status_code == 422, url


def test_only_owners_manage_webhooks(client, outbox):
    from test_team import join

    editor = join(client, outbox)
    response = editor.post(f"/api/workspaces/{space(client)}/webhooks", json={"url": "https://a.example.com", "events": ["link.created"]})
    assert response.status_code == 403


def test_worker_cleanup_removes_expired_data(client):
    with SessionLocal() as db:
        db.execute(update(models.UserSession).values(expires_at=datetime.now(timezone.utc) - timedelta(days=1)))
        db.commit()
        worker.cleanup(db)
        assert db.scalar(select(models.UserSession)) is None
