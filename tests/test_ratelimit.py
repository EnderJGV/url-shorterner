from conftest import register
from sqlalchemy import text

from app import auth, main
from app.database import engine


def login(client, password="senha-errada", email="ana@example.com"):
    return client.post("/api/auth/login", json={"email": email, "password": password})


def expire_windows():
    """Faz as janelas atuais parecerem antigas, como se o tempo tivesse passado."""
    with engine.begin() as conn:
        conn.execute(text("UPDATE rate_limits SET window_start = window_start - interval '1 day'"))


def test_blocks_login_after_five_wrong_passwords(anonymous):
    register(anonymous)
    for _ in range(5):
        assert login(anonymous).status_code == 401
    blocked = login(anonymous, password="senha-de-teste")
    assert blocked.status_code == 429
    assert 0 < int(blocked.headers["Retry-After"]) <= 15 * 60
    # Outro e-mail do mesmo IP ainda pode tentar
    assert login(anonymous, email="bia@example.com").status_code == 401


def test_login_limit_resets_after_the_window(anonymous):
    register(anonymous)
    for _ in range(6):
        login(anonymous)
    assert login(anonymous, password="senha-de-teste").status_code == 429
    expire_windows()
    assert login(anonymous, password="senha-de-teste").status_code == 200


def test_correct_password_clears_wrong_attempts(anonymous):
    register(anonymous)
    for _ in range(4):
        login(anonymous)
    assert login(anonymous, password="senha-de-teste").status_code == 200
    for _ in range(5):
        assert login(anonymous).status_code == 401


def test_limits_logins_per_ip_across_emails(anonymous):
    for number in range(20):
        assert login(anonymous, email=f"pessoa{number}@example.com").status_code == 401
    assert login(anonymous, email="outra@example.com").status_code == 429


def test_limits_signups_per_ip(anonymous):
    for number in range(5):
        assert register(anonymous, email=f"pessoa{number}@example.com").status_code == 201
    assert register(anonymous, email="sexta@example.com").status_code == 429


def test_limits_redirects_per_ip(client, monkeypatch):
    monkeypatch.setattr(main, "REDIRECT_LIMIT_PER_MINUTE", 3)
    client.post("/api/links", json={"original_url": "https://example.com", "custom_alias": "limite"})
    for _ in range(3):
        assert client.get("/limite").status_code == 307
    assert client.get("/limite").status_code == 429
    # O acesso recusado não conta como clique
    assert client.get("/api/links/limite").json()["clicks"] == 3


def test_limits_panel_requests_per_account(client, monkeypatch):
    monkeypatch.setattr(auth, "API_LIMIT_PER_MINUTE", 3)
    for _ in range(3):
        assert client.get("/api/links").status_code == 200
    assert client.get("/api/links").status_code == 429
    expire_windows()
    assert client.get("/api/links").status_code == 200


def test_can_be_disabled(anonymous, monkeypatch):
    from app import ratelimit

    monkeypatch.setattr(ratelimit.settings, "rate_limit_enabled", False)
    register(anonymous)
    for _ in range(10):
        assert login(anonymous).status_code == 401
