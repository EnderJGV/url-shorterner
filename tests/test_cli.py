import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "cli"))
import shorten  # noqa: E402


@pytest.fixture
def api(client):
    space = client.get("/api/workspaces").json()[0]["id"]
    token = client.post(f"/api/workspaces/{space}/api-keys", json={"name": "CLI"}).json()["token"]
    http = TestClient(client.app, base_url="http://encurta.test")
    http.headers["Authorization"] = f"Bearer {token}"
    return http


def test_creates_lists_and_shows_stats(api, capsys):
    shorten.main(["exemplo.com/pagina", "--alias", "via-cli", "--tag", "natal", "--max-clicks", "5"], client=api)
    assert capsys.readouterr().out.strip() == "http://encurta.test/via-cli"
    api.get("/via-cli")

    shorten.main(["list", "--tag", "natal"], client=api)
    line = capsys.readouterr().out
    assert "http://encurta.test/via-cli" in line and "https://exemplo.com/pagina" in line

    shorten.main(["stats", "via-cli", "--days", "7"], client=api)
    assert "Acessos nos últimos 7 dias: 1" in capsys.readouterr().out


def test_shows_api_errors(api):
    shorten.main(["https://exemplo.com", "--alias", "repetido"], client=api)
    with pytest.raises(SystemExit) as error:
        shorten.main(["https://exemplo.com", "--alias", "repetido"], client=api)
    assert "409" in str(error.value)


def test_saves_config(tmp_path, monkeypatch, capsys):
    monkeypatch.setattr(shorten, "CONFIG", tmp_path / "shorten.toml")
    monkeypatch.delenv("SHORTEN_URL", raising=False)
    monkeypatch.delenv("SHORTEN_API_KEY", raising=False)
    shorten.main(["config", "--url", "https://encurta.exemplo.com/", "--key", "us_x_y"])
    assert shorten.load_config() == {"url": "https://encurta.exemplo.com", "key": "us_x_y"}
