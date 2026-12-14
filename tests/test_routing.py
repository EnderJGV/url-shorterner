import pytest

from app import main, routing
from app.geo import Location

IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148"
ANDROID = "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/158.0 Mobile Safari/537.36"
WINDOWS = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/158.0 Safari/537.36"
WHATSAPP = "WhatsApp/2.24.1 A"


def create(client, code, **fields):
    response = client.post("/api/links", json={"original_url": "https://example.com/", "custom_alias": code, **fields})
    assert response.status_code == 201, response.json()
    return response.json()


def go(client, code, user_agent=WINDOWS, **headers):
    return client.get(f"/{code}", headers={"User-Agent": user_agent, **headers}).headers.get("location")


def test_app_store_by_system(client):
    create(client, "loja-app", rules=[
        {"kind": "os", "value": "iOS", "url": "https://apps.apple.com/app"},
        {"kind": "os", "value": "android", "url": "https://play.google.com/app"},
    ])
    assert go(client, "loja-app", IPHONE) == "https://apps.apple.com/app"
    assert go(client, "loja-app", ANDROID) == "https://play.google.com/app"
    assert go(client, "loja-app", WINDOWS) == "https://example.com/"


def test_by_device_and_language_in_order(client):
    create(client, "lingua", rules=[
        {"kind": "device", "value": "mobile", "url": "https://m.example.com/"},
        {"kind": "language", "value": "en", "url": "https://example.com/en"},
    ])
    assert go(client, "lingua", IPHONE, **{"Accept-Language": "en-US"}) == "https://m.example.com/"  # a primeira que bate
    assert go(client, "lingua", WINDOWS, **{"Accept-Language": "en-GB,en;q=0.8"}) == "https://example.com/en"
    assert go(client, "lingua", WINDOWS, **{"Accept-Language": "pt-BR"}) == "https://example.com/"


def test_by_country(client, monkeypatch):
    lookups = []

    def locate(ip):
        lookups.append(ip)
        return Location(country="PT")

    monkeypatch.setattr(main, "locate", locate)
    create(client, "pais", rules=[{"kind": "country", "value": "pt", "url": "https://example.pt/"}])
    assert go(client, "pais") == "https://example.pt/"
    create(client, "sem-pais", rules=[{"kind": "os", "value": "ios", "url": "https://a.example.com/"}])
    lookups.clear()
    go(client, "sem-pais")
    assert lookups == []  # sem regra de país, a região não é consultada antes do redirecionamento


def test_ab_split_follows_weights_and_is_recorded(client):
    create(client, "teste-ab", rules=[{"kind": "ab", "url": "https://example.com/b", "weight": 30}])
    link = client.get("/api/links/teste-ab").json()
    assert link["rules"] == [{"kind": "ab", "value": None, "url": "https://example.com/b", "weight": 30}]

    class Fake:
        rules = [type("R", (), {"kind": "ab", "weight": 30, "url": "B"})()]
        original_url = "A"

    pick = lambda value: routing.choose_target(Fake, "", None, lambda: None, pick=lambda: value)  # noqa: E731
    assert (pick(0.0), pick(0.29), pick(0.30), pick(0.99)) == ("B", "B", "A", "A")

    for _ in range(40):
        go(client, "teste-ab")
    targets = {row["target"]: row["clicks"] for row in client.get("/api/links/teste-ab/stats").json()["targets"]}
    assert sum(targets.values()) == 40 and set(targets) <= {"https://example.com/", "https://example.com/b"}
    assert len(targets) == 2  # com 40 acessos e 30%, sair um só destino é quase impossível


@pytest.mark.parametrize("rules", [
    [{"kind": "ab", "url": "https://a.com", "weight": 60}, {"kind": "ab", "url": "https://b.com", "weight": 50}],
    [{"kind": "os", "value": "symbian", "url": "https://a.com"}],
    [{"kind": "country", "value": "Brasil", "url": "https://a.com"}],
    [{"kind": "language", "url": "https://a.com"}],
])
def test_invalid_rules(client, rules):
    response = client.post("/api/links", json={"original_url": "https://example.com", "rules": rules})
    assert response.status_code == 422


def test_rules_are_replaced_on_edit(client):
    create(client, "trocar", rules=[{"kind": "os", "value": "ios", "url": "https://a.example.com/"}])
    edited = client.patch("/api/links/trocar", json={"rules": [{"kind": "device", "value": "desktop", "url": "https://d.example.com/"}]}).json()
    assert [rule["kind"] for rule in edited["rules"]] == ["device"]
    assert go(client, "trocar") == "https://d.example.com/"
    assert client.patch("/api/links/trocar", json={"rules": []}).json()["rules"] == []


def test_preview_for_social_bots(client):
    create(client, "previa", og_title="Promoção de Natal", og_description="Até 50% off", og_image="https://example.com/capa.png")
    page = client.get("/previa", headers={"User-Agent": WHATSAPP})
    assert page.status_code == 200
    assert '<meta property="og:title" content="Promoção de Natal">' in page.text
    assert 'og:image" content="https://example.com/capa.png"' in page.text
    assert client.get("/api/links/previa").json()["clicks"] == 0
    assert client.get("/previa", headers={"User-Agent": IPHONE}).status_code == 307
    create(client, "sem-previa")
    assert client.get("/sem-previa", headers={"User-Agent": WHATSAPP}).status_code == 307


def test_redirect_type(client):
    create(client, "permanente", redirect_type=301)
    assert client.get("/permanente").status_code == 301
    assert client.patch("/api/links/permanente", json={"redirect_type": 302}).json()["redirect_type"] == 302
    assert client.get("/permanente").status_code == 302
    assert client.post("/api/links", json={"original_url": "https://example.com", "redirect_type": 303}).status_code == 422
