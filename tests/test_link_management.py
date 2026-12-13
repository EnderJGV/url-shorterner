from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import update

from app import domains, models, worker
from app.database import SessionLocal


def create(client, code, **fields):
    response = client.post("/api/links", json={"original_url": "https://example.com", "custom_alias": code, **fields})
    assert response.status_code == 201, response.json()
    return response.json()


def iso(delta):
    return (datetime.now(timezone.utc) + delta).isoformat()


# ---- Tags ----


def test_tags_are_created_listed_filtered_and_renamed(client):
    assert create(client, "promo", tags=["Black Friday", "instagram", "instagram"])["tags"] == ["Black Friday", "instagram"]
    create(client, "outro", tags=["instagram"])
    create(client, "sem-tag")
    assert [link["code"] for link in client.get("/api/links", params={"tag": "instagram"}).json()] == ["outro", "promo"]

    tags = {tag["name"]: tag for tag in client.get("/api/tags").json()}
    assert (tags["instagram"]["links"], tags["Black Friday"]["links"]) == (2, 1)
    renamed = client.patch(f"/api/tags/{tags['instagram']['id']}", json={"name": "IG", "color": "pink"}).json()
    assert (renamed["name"], renamed["color"]) == ("IG", "pink")
    assert client.get("/api/links/promo").json()["tags"] == ["Black Friday", "IG"]
    assert client.patch(f"/api/tags/{tags['Black Friday']['id']}", json={"name": "IG"}).status_code == 409

    assert client.patch("/api/links/promo", json={"tags": []}).json()["tags"] == []
    assert client.delete(f"/api/tags/{tags['instagram']['id']}").status_code == 204
    assert client.get("/api/links/outro").json()["tags"] == []


def test_tags_are_private_to_the_workspace(client, other_client):
    create(client, "minha", tags=["segredo"])
    [tag] = client.get("/api/tags").json()
    assert other_client.get("/api/tags").json() == []
    assert other_client.delete(f"/api/tags/{tag['id']}").status_code == 404


# ---- Lixeira ----


def test_trash_restore_and_purge(client):
    create(client, "lixo")
    client.get("/lixo")
    client.delete("/api/links/lixo")
    assert client.get("/api/links").json() == []
    [trashed] = client.get("/api/links", params={"trash": True}).json()
    assert trashed["code"] == "lixo" and trashed["deleted_at"]
    assert client.get("/lixo").status_code == 404
    # O código continua reservado
    assert client.post("/api/links", json={"original_url": "https://example.com", "custom_alias": "lixo"}).status_code == 409

    restored = client.post("/api/links/lixo/restore").json()
    assert (restored["deleted_at"], restored["clicks"]) == (None, 1)
    assert client.get("/lixo").status_code == 307

    client.delete("/api/links/lixo")
    assert client.delete("/api/links/lixo", params={"permanent": True}).status_code == 204
    assert client.get("/api/links", params={"trash": True}).json() == []
    assert client.post("/api/links", json={"original_url": "https://example.com", "custom_alias": "lixo"}).status_code == 201


def test_worker_purges_old_trash(client):
    create(client, "velho")
    create(client, "recente")
    client.delete("/api/links/velho")
    client.delete("/api/links/recente")
    with SessionLocal() as db:
        db.execute(update(models.Link).where(models.Link.code == "velho").values(deleted_at=datetime.now(timezone.utc) - timedelta(days=31)))
        db.commit()
        worker.purge_trash(db)
    assert [link["code"] for link in client.get("/api/links", params={"trash": True}).json()] == ["recente"]


# ---- Em massa e em lote ----


def test_bulk_creates_valid_items_and_reports_the_rest(client):
    results = client.post("/api/links/bulk", json={"links": [
        {"original_url": "https://example.com/1", "custom_alias": "massa-1", "tags": ["lote"]},
        {"original_url": "nao-e-url"},
        {"original_url": "https://example.com/3", "custom_alias": "massa-1"},
        {"original_url": "https://example.com/4"},
    ]}).json()
    assert results[0] == {"index": 0, "code": "massa-1", "error": None}
    assert results[1]["error"].startswith("original_url")
    assert results[2] == {"index": 2, "code": None, "error": "Código já está em uso"}
    assert results[3]["code"] and results[3]["error"] is None
    assert len(client.get("/api/links").json()) == 2
    assert client.get("/api/links/massa-1").json()["tags"] == ["lote"]


def test_batch_actions(client, other_client):
    for code in ("lote-a", "lote-b", "lote-c"):
        create(client, code)
    other_client.post("/api/links", json={"original_url": "https://example.com", "custom_alias": "alheio"})

    def batch(action, codes, **extra):
        return client.post("/api/links/batch", json={"codes": codes, "action": action, **extra}).json()["updated"]

    assert batch("pause", ["lote-a", "lote-b", "alheio", "nada"]) == 2
    assert {link["code"]: link["status"] for link in client.get("/api/links").json()} == {
        "lote-c": "active", "lote-b": "paused", "lote-a": "paused",
    }
    assert other_client.get("/api/links/alheio").json()["status"] == "active"
    assert batch("add_tag", ["lote-a", "lote-c"], tag="campanha") == 2
    assert [link["code"] for link in client.get("/api/links", params={"tag": "campanha"}).json()] == ["lote-c", "lote-a"]
    assert batch("remove_tag", ["lote-a"], tag="campanha") == 1
    assert batch("delete", ["lote-a", "lote-b"]) == 2
    assert batch("restore", ["lote-a"]) == 1
    assert batch("purge", ["lote-b"]) == 1
    assert sorted(link["code"] for link in client.get("/api/links").json()) == ["lote-a", "lote-c"]
    assert client.post("/api/links/batch", json={"codes": ["x"], "action": "add_tag"}).status_code == 422


# ---- Senha, agendamento e página alternativa ----


def test_password_protected_link(client):
    created = create(client, "secreto", password="abre-te")
    assert created["has_password"] is True
    page = client.get("/secreto", headers={"Accept": "text/html"})
    assert page.status_code == 200 and 'name="password"' in page.text
    assert client.get("/api/links/secreto").json()["clicks"] == 0

    wrong = client.post("/secreto", data={"password": "errada"})
    assert wrong.status_code == 401 and "Senha incorreta" in wrong.text
    right = client.post("/secreto", data={"password": "abre-te"})
    assert (right.status_code, right.headers["location"]) == (303, "https://example.com/")
    assert client.get("/api/links/secreto").json()["clicks"] == 1

    assert client.patch("/api/links/secreto", json={"password": None}).json()["has_password"] is False
    assert client.get("/secreto").status_code == 307


def test_password_attempts_are_limited(client):
    create(client, "trancado", password="certa")
    for _ in range(10):
        client.post("/trancado", data={"password": "errada"})
    assert client.post("/trancado", data={"password": "certa"}).status_code == 429


def test_scheduled_link_waits_for_its_start(client):
    created = client.post("/api/links", json={
        "original_url": "https://example.com", "custom_alias": "depois", "starts_at": iso(timedelta(days=1)),
    }).json()
    assert client.get("/api/links/depois").json()["status"] == "scheduled"
    assert client.get("/depois").json()["detail"] == "Este link ainda não está disponível."
    assert created["starts_at"]
    client.patch("/api/links/depois", json={"starts_at": None})
    assert client.get("/depois").status_code == 307

    response = client.post("/api/links", json={
        "original_url": "https://example.com", "starts_at": iso(timedelta(days=2)), "expires_at": iso(timedelta(days=1)),
    })
    assert response.status_code == 422


def test_unavailable_link_goes_to_fallback_or_friendly_page(client):
    create(client, "fora", fallback_url="https://example.com/acabou")
    client.patch("/api/links/fora", json={"is_active": False})
    response = client.get("/fora")
    assert (response.status_code, response.headers["location"]) == (307, "https://example.com/acabou")
    assert client.get("/api/links/fora").json()["clicks"] == 0

    create(client, "sem-plano")
    client.patch("/api/links/sem-plano", json={"is_active": False})
    page = client.get("/sem-plano", headers={"Accept": "text/html"})
    assert page.status_code == 410 and "Este link está pausado." in page.text
    assert client.get("/sem-plano").json() == {"detail": "Este link está pausado."}


# ---- Domínios próprios ----


@pytest.fixture
def dns(monkeypatch):
    published = set()
    monkeypatch.setattr(domains, "has_txt_record", lambda domain: domain.hostname in published)
    return published


def test_custom_domain_flow(client, dns):
    space = client.get("/api/workspaces").json()[0]["id"]
    domain = client.post(f"/api/workspaces/{space}/domains", json={"hostname": "Go.Exemplo.com"}).json()
    assert (domain["hostname"], domain["verified"], domain["txt_name"]) == ("go.exemplo.com", False, "_url-shortener.go.exemplo.com")
    assert client.post(f"/api/workspaces/{space}/domains", json={"hostname": "go.exemplo.com"}).status_code == 409

    # Antes de verificar: não pode ser usado nem recebe certificado
    assert client.post("/api/links", json={"original_url": "https://example.com", "domain": "go.exemplo.com"}).status_code == 422
    assert client.get("/api/domains/allowed", params={"domain": "go.exemplo.com"}).status_code == 404
    assert client.post(f"/api/workspaces/{space}/domains/{domain['id']}/verify").status_code == 409

    dns.add("go.exemplo.com")
    assert client.post(f"/api/workspaces/{space}/domains/{domain['id']}/verify").json()["verified"] is True
    assert client.get("/api/domains/allowed", params={"domain": "go.exemplo.com"}).status_code == 200

    assert create(client, "marca", domain="go.exemplo.com")["domain"] == "go.exemplo.com"
    create(client, "comum")
    assert client.get("http://go.exemplo.com/marca").status_code == 307
    assert client.get("http://go.exemplo.com/comum").status_code == 404  # o domínio só mostra os links dele
    assert client.get("/marca").status_code == 307  # o domínio principal continua funcionando

    assert client.delete(f"/api/workspaces/{space}/domains/{domain['id']}").status_code == 204
    assert client.get("/api/links/marca").json()["domain"] is None


def test_worker_verifies_domains(client, dns):
    space = client.get("/api/workspaces").json()[0]["id"]
    client.post(f"/api/workspaces/{space}/domains", json={"hostname": "links.exemplo.com"})
    dns.add("links.exemplo.com")
    with SessionLocal() as db:
        worker.verify_domains(db)
    assert client.get(f"/api/workspaces/{space}/domains").json()[0]["verified"] is True


def test_domains_need_owner_and_valid_names(client, outbox):
    from test_team import join

    space = client.get("/api/workspaces").json()[0]["id"]
    assert client.post(f"/api/workspaces/{space}/domains", json={"hostname": "https://x.com/a"}).status_code == 422
    editor = join(client, outbox)
    assert editor.post(f"/api/workspaces/{space}/domains", json={"hostname": "x.exemplo.com"}).status_code == 403
    assert editor.get(f"/api/workspaces/{space}/domains").status_code == 200
