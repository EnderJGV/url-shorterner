import httpx
import pytest

from app import safety


@pytest.fixture
def blocklist(tmp_path, monkeypatch):
    path = tmp_path / "blocklist.txt"
    path.write_text("# golpes conhecidos\ngolpe.com\nphishing.net  # visto em 2026\n", encoding="utf-8")
    monkeypatch.setattr(safety.settings, "blocklist_path", path)
    return path


def create(client, url, **fields):
    return client.post("/api/links", json={"original_url": url, **fields})


def field_error(response):
    assert response.status_code == 422
    [error] = response.json()["detail"]
    assert error["loc"] == ["body", "original_url"]
    return error["msg"].removeprefix("Value error, ")


def test_refuses_links_to_the_shortener_itself(client):
    assert field_error(create(client, "http://testserver/outro")) == "O destino não pode ser outro link deste encurtador."
    # Outra porta do mesmo computador é outro serviço
    assert create(client, "http://testserver:3000/app").status_code == 201


def test_refuses_blocked_domains_and_subdomains(client, blocklist):
    assert field_error(create(client, "https://golpe.com/premio")) == "Este domínio não é permitido."
    assert create(client, "https://login.phishing.net/").status_code == 422
    assert create(client, "https://naogolpe.com/").status_code == 201


def test_blocklist_is_reloaded_when_the_file_changes(client, blocklist):
    assert create(client, "https://novo-golpe.com/").status_code == 201
    blocklist.write_text("novo-golpe.com\n", encoding="utf-8")
    import os

    os.utime(blocklist, (1, 1))  # garante outra data de modificação
    assert create(client, "https://novo-golpe.com/").status_code == 422


def test_editing_the_destination_is_checked_too(client, blocklist):
    create(client, "https://example.com", custom_alias="trocar")
    response = client.patch("/api/links/trocar", json={"original_url": "https://golpe.com/"})
    assert field_error(response) == "Este domínio não é permitido."
    assert client.get("/api/links/trocar").json()["original_url"] == "https://example.com/"
    # Pausar sem mudar o destino não consulta nada
    assert client.patch("/api/links/trocar", json={"is_active": False}).status_code == 200


def fake_google(monkeypatch, *, flagged=(), error=None):
    calls = []

    def post(url, params, json, timeout):
        calls.append(json["threatInfo"]["threatEntries"])
        if error:
            raise error
        matches = [{"threat": {"url": entry["url"]}} for entry in json["threatInfo"]["threatEntries"] if entry["url"] in flagged]
        return httpx.Response(200, json={"matches": matches} if matches else {}, request=httpx.Request("POST", url))

    monkeypatch.setattr(safety.settings, "safe_browsing_api_key", "chave-de-teste")
    monkeypatch.setattr(safety.httpx, "post", post)
    return calls


def test_refuses_urls_flagged_by_safe_browsing(client, monkeypatch):
    calls = fake_google(monkeypatch, flagged={"https://malware.example/"})
    assert "Google Safe Browsing" in field_error(create(client, "https://malware.example/"))
    assert create(client, "https://example.com/").status_code == 201
    assert len(calls) == 2


def test_accepts_when_safe_browsing_is_down(client, monkeypatch):
    fake_google(monkeypatch, error=httpx.ConnectTimeout("fora do ar"))
    assert create(client, "https://example.com/").status_code == 201


def test_skips_safe_browsing_without_a_key(client, monkeypatch):
    def fail(*args, **kwargs):
        raise AssertionError("não deveria consultar o Google")

    monkeypatch.setattr(safety.httpx, "post", fail)
    assert create(client, "https://example.com/").status_code == 201


def test_finds_existing_links_that_became_unsafe(client, blocklist, monkeypatch):
    from app.database import SessionLocal

    blocklist.write_text("", encoding="utf-8")
    for code, url in [("bom", "https://example.com/"), ("golpe", "https://sub.golpe.com/"), ("virus", "https://malware.example/")]:
        create(client, url, custom_alias=code)
    create(client, "https://golpe.com/", custom_alias="pausado")
    client.patch("/api/links/pausado", json={"is_active": False})

    blocklist.write_text("golpe.com\n", encoding="utf-8")
    import os

    os.utime(blocklist, (2, 2))
    fake_google(monkeypatch, flagged={"https://malware.example/"})
    with SessionLocal() as db:
        found = {link.code: reason for link, reason in safety.find_unsafe_links(db)}
    assert found == {"golpe": "domínio bloqueado", "virus": "marcado pelo Google Safe Browsing"}
