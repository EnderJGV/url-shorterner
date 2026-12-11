import csv
import io
import sys
import tarfile
from types import SimpleNamespace

import pytest
from conftest import register
from fastapi.testclient import TestClient

from app import geo, services
from app.config import BASE_DIR, Settings, settings
from app.geo import Location
from app.traffic import add_campaign, describe_visit

URL = "https://example.com/"
SAFARI = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148 Safari/604.1"


def create(client, code, url=URL):
    assert client.post("/api/links", json={"original_url": url, "custom_alias": code}).status_code == 201


def source(referrer=None, params=None, user_agent=SAFARI, destination=URL):
    headers = {"user-agent": user_agent} | ({"referer": referrer} if referrer else {})
    return describe_visit(headers, params or {}, destination, "curto.link")["source"]


@pytest.mark.parametrize(
    "referrer, expected",
    [
        (None, None),
        ("https://l.instagram.com/?u=x", "instagram"),
        ("https://www.google.com.br/", "google"),
        ("https://mail.google.com/mail/u/0", "gmail"),
        ("android-app://com.google.android.gm/", "gmail"),
        ("https://t.co/abc", "x"),
        ("https://www.netflix.com/", "netflix.com"),
        ("https://blog.exemplo.com/post?email=ana@exemplo.com", "blog.exemplo.com"),
        ("https://googlefalso.com/", "googlefalso.com"),
        ("https://curto.link/painel", None),
        ("http://[invalido", None),
        ("texto solto", None),
    ],
)
def test_source_from_referrer_keeps_only_the_site(referrer, expected):
    assert source(referrer) == expected


def test_utm_source_wins_and_is_grouped_with_the_network():
    assert source("https://www.google.com/", {"utm_source": "IG"}) == "instagram"
    assert source(params={"utm_source": "Newsletter"}) == "newsletter"
    assert source(destination=f"{URL}?utm_source=facebook") == "facebook"


def test_in_app_browser_without_referrer():
    assert source(user_agent=f"{SAFARI} Instagram 350.0") == "instagram"


def test_dirty_values_do_not_break_the_insert():
    visit = describe_visit({"user-agent": "a\x00b"}, {"utm_campaign": "\x00" + "x" * 500}, URL, None)
    assert visit["user_agent"] == "ab"
    assert visit["utm_campaign"] == "x" * 100


@pytest.mark.parametrize(
    "destination, params, expected",
    [
        (f"{URL}?a=%20b&c", {"outro": "1"}, f"{URL}?a=%20b&c"),
        (URL, {"utm_source": "ig", "x": "1"}, f"{URL}?utm_source=ig"),
        (f"{URL}?a=%20b&utm_source=site#topo", {"utm_source": "á&b"}, f"{URL}?a=%20b&utm_source=%C3%A1%26b#topo"),
    ],
)
def test_campaign_is_forwarded_without_touching_the_rest(destination, params, expected):
    assert add_campaign(destination, params) == expected


class FakeReader:
    def __init__(self, record):
        self.record = record
        self.asked = []

    def get(self, address):
        self.asked.append(str(address))
        return self.record


def test_locate(monkeypatch):
    reader = FakeReader({
        "country": {"iso_code": "BR"},
        "subdivisions": [{"names": {"en": "Bahia"}}],
        "city": {"names": {"en": "Salvador"}},
    })
    monkeypatch.setattr(geo, "get_reader", lambda: reader)
    assert geo.locate("::ffff:200.1.2.3") == ("BR", "Bahia", "Salvador")
    assert reader.asked == ["200.1.2.3"]
    assert geo.locate("testclient") == geo.locate(None) == Location()

    monkeypatch.setattr(geo, "get_reader", lambda: FakeReader(None))
    assert geo.locate("127.0.0.1") == Location()
    monkeypatch.setattr(geo, "get_reader", lambda: FakeReader({"country": {"iso_code": "ZZ"}}))
    assert geo.locate("10.0.0.1") == Location()
    monkeypatch.setattr(geo, "get_reader", lambda: None)
    assert geo.locate("200.1.2.3") == Location()


def test_prefers_names_in_portuguese(monkeypatch):
    record = {
        "country": {"iso_code": "PT"},
        "subdivisions": [{"names": {"en": "Lisbon", "pt-BR": "Lisboa"}}],
        "city": {"names": {"en": "Sintra"}},
    }
    monkeypatch.setattr(geo, "get_reader", lambda: FakeReader(record))
    assert geo.locate("200.1.2.3") == ("PT", "Lisboa", "Sintra")


@pytest.mark.parametrize(
    "database, provider", [("GeoLite2-City", "maxmind"), ("DBIP-City-Lite", "dbip"), (None, None)]
)
def test_provider_for_the_credit(client, monkeypatch, database, provider):
    reader = SimpleNamespace(metadata=lambda: SimpleNamespace(database_type=database)) if database else None
    monkeypatch.setattr(geo, "get_reader", lambda: reader)
    assert client.get("/api/stats").json()["region_provider"] == provider


def test_local_access_uses_the_configured_ip(monkeypatch):
    reader = FakeReader({"country": {"iso_code": "BR"}})
    monkeypatch.setattr(geo, "get_reader", lambda: reader)
    monkeypatch.setattr(settings, "local_access_ip", Settings(local_access_ip="200.1.2.3").local_access_ip)
    for ip in ("127.0.0.1", "::1", "192.168.0.5", "8.8.8.8"):
        assert geo.locate(ip).country == "BR"
    # Quem vem da internet continua com o próprio IP
    assert reader.asked == ["200.1.2.3", "200.1.2.3", "200.1.2.3", "8.8.8.8"]


def test_stats_by_region_source_and_campaign(client, monkeypatch):
    create(client, "promo")
    monkeypatch.setattr(services, "locate", lambda ip: Location("BR", "Bahia", "Salvador"))
    redirect = client.get("/promo?utm_source=ig&utm_medium=story&utm_campaign=natal")
    assert redirect.headers["location"] == f"{URL}?utm_source=ig&utm_medium=story&utm_campaign=natal"
    client.get("/promo", headers={"referer": "https://l.instagram.com/"})
    monkeypatch.setattr(services, "locate", lambda ip: Location())
    client.get("/promo")

    stats = client.get("/api/links/promo/stats").json()
    assert stats["countries"] == [{"country": "BR", "clicks": 2}, {"country": None, "clicks": 1}]
    assert stats["regions"][0] == {"country": "BR", "region": "Bahia", "clicks": 2}
    assert stats["cities"][0] == {"country": "BR", "region": "Bahia", "city": "Salvador", "clicks": 2}
    assert stats["sources"] == [{"source": "instagram", "clicks": 2}, {"source": None, "clicks": 1}]
    assert stats["campaigns"] == [{"campaign": None, "clicks": 2}, {"campaign": "natal", "clicks": 1}]
    assert client.get("/api/stats").json()["sources"] == stats["sources"]


def read_csv(response):
    assert response.status_code == 200
    assert response.content.startswith(b"\xef\xbb\xbf")
    return list(csv.DictReader(io.StringIO(response.content.decode("utf-8-sig")), delimiter=";"))


def test_csv_export(client, monkeypatch):
    create(client, "promo")
    create(client, "outro")
    monkeypatch.setattr(services, "locate", lambda ip: Location("BR", "São Paulo", "São Paulo"))
    client.get("/promo", params={"utm_campaign": '=HYPERLINK("http://mau.com";"x")'}, headers={"user-agent": SAFARI})
    client.get("/outro")

    response = client.get("/api/clicks.csv", params={"code": "promo", "tz": "America/Sao_Paulo"})
    assert 'filename="acessos-promo-30-dias.csv"' in response.headers["content-disposition"]
    [row] = read_csv(response)
    assert (row["link"], row["estado"], row["aparelho"]) == ("promo", "São Paulo", "Celular")
    assert row["utm_campaign"].startswith("'=HYPERLINK")

    assert [row["link"] for row in read_csv(client.get("/api/clicks.csv"))] == ["outro", "promo"]


def test_csv_does_not_leak_other_accounts(client):
    create(client, "da-ana")
    client.get("/da-ana")
    other = TestClient(client.app)
    register(other, email="bia@example.com")
    assert read_csv(other.get("/api/clicks.csv")) == []
    assert other.get("/api/clicks.csv", params={"code": "da-ana"}).status_code == 404


def test_extracts_the_database_from_the_maxmind_package():
    sys.path.insert(0, str(BASE_DIR / "scripts"))
    from download_geoip import extract_mmdb

    package = io.BytesIO()
    with tarfile.open(fileobj=package, mode="w:gz") as tar:
        for name in ("GeoLite2-City_1/LICENSE.txt", "GeoLite2-City_1/GeoLite2-City.mmdb"):
            info = tarfile.TarInfo(name)
            info.size = len(name)
            tar.addfile(info, io.BytesIO(name.encode()))
    package.seek(0)
    output = io.BytesIO()
    extract_mmdb(package, output)
    assert output.getvalue() == b"GeoLite2-City_1/GeoLite2-City.mmdb"
