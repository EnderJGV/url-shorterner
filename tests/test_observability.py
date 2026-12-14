import json
import logging

from app import observability


def test_request_id_header(anonymous):
    response = anonymous.get("/api/health", headers={"X-Request-Id": "abc123"})
    assert response.headers["X-Request-Id"] == "abc123"
    assert len(anonymous.get("/api/health").headers["X-Request-Id"]) == 16


def test_metrics_need_the_token(client, monkeypatch):
    assert client.get("/metrics").status_code == 404
    monkeypatch.setattr(observability.settings, "metrics_token", "segredo")
    assert client.get("/metrics", headers={"Authorization": "Bearer errado"}).status_code == 404
    client.post("/api/links", json={"original_url": "https://example.com", "custom_alias": "medido"})
    client.get("/medido")
    client.get("/nao-existe")
    text = client.get("/metrics", headers={"Authorization": "Bearer segredo"}).text
    assert 'shortener_redirects_total{result="redirect"}' in text
    assert 'shortener_redirects_total{result="not_found"}' in text
    assert "shortener_webhook_queue 0.0" in text
    assert 'route="/{code}"' in text


def test_json_log_line():
    record = logging.LogRecord("uvicorn.error", logging.INFO, __file__, 1, "Olá %s", ("mundo",), None)
    token = observability.request_id.set("r1")
    entry = json.loads(observability.JsonFormatter().format(record))
    observability.request_id.reset(token)
    assert (entry["message"], entry["request_id"], entry["level"]) == ("Olá mundo", "r1", "INFO")
