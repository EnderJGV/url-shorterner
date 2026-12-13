from datetime import datetime, timedelta, timezone

import pytest
from conftest import register
from fastapi.testclient import TestClient
from pydantic import ValidationError
from sqlalchemy import select, update

from app.config import Settings, settings
from app.database import SessionLocal
from app.models import User, UserSession

URL = "https://example.com/"


def login(client, email="ana@example.com", password="senha-de-teste"):
    return client.post("/api/auth/login", json={"email": email, "password": password})


def test_register_logs_in_and_hides_the_password(anonymous):
    response = register(anonymous, email="Ana@Example.com", name="  Ana  ")
    assert (response.status_code, response.json()) == (201, {"name": "Ana", "email": "ana@example.com", "email_verified": False, "timezone": "America/Sao_Paulo"})
    assert anonymous.get("/api/auth/me").json()["email"] == "ana@example.com"

    cookie = response.headers["set-cookie"]
    assert "HttpOnly" in cookie and "SameSite=lax" in cookie and "Path=/api" in cookie
    with SessionLocal() as db:
        assert db.scalar(select(User.password_hash)).startswith("$argon2id$")
        assert db.scalar(select(UserSession.token_hash)) not in cookie


def test_cookie_is_secure_when_configured(anonymous, monkeypatch):
    monkeypatch.setattr(settings, "cookie_secure", True)
    assert "Secure" in register(anonymous).headers["set-cookie"]


def test_email_is_unique_ignoring_case(client):
    response = register(client, email="ANA@example.com")
    assert (response.status_code, response.json()["detail"]) == (409, "Já existe uma conta com este e-mail.")


@pytest.mark.parametrize(
    "fields", [{"email": "nao-e-email"}, {"password": "curta"}, {"password": "x" * 129}, {"name": "  "}]
)
def test_invalid_registration_returns_422(anonymous, fields):
    assert register(anonymous, **fields).status_code == 422


def test_signup_can_be_disabled(anonymous, monkeypatch):
    monkeypatch.setattr(settings, "allow_signup", False)
    assert register(anonymous).status_code == 403


def test_login_and_logout(client):
    other_device = TestClient(client.app)
    assert login(other_device, email="ANA@example.com").json()["name"] == "Ana"
    token = other_device.cookies["session"]

    assert other_device.post("/api/auth/logout").status_code == 204
    assert other_device.get("/api/auth/me").status_code == 401
    # O token deixa de valer no servidor, não só no navegador
    assert other_device.get("/api/auth/me", headers={"cookie": f"session={token}"}).status_code == 401
    assert client.get("/api/auth/me").status_code == 200


def test_wrong_email_and_wrong_password_look_the_same(client):
    wrong_password = login(client, password="outra-senha")
    wrong_email = login(client, email="ninguem@example.com")
    assert wrong_password.status_code == wrong_email.status_code == 401
    assert wrong_password.json() == wrong_email.json()


def test_expired_session_is_rejected(client):
    with SessionLocal() as db:
        db.execute(update(UserSession).values(expires_at=datetime.now(timezone.utc) - timedelta(seconds=1)))
        db.commit()
    assert client.get("/api/auth/me").status_code == 401


def test_every_admin_route_requires_login(anonymous):
    """Percorre as rotas de verdade, para uma nova não ficar aberta por descuido."""
    public = {
        "/api/auth/register", "/api/auth/login", "/api/auth/logout", "/api/health",
        "/api/auth/forgot-password", "/api/auth/reset-password", "/api/auth/verify-email", "/api/invites/{token}",
    }
    checked = 0
    for path, methods in anonymous.get("/openapi.json").json()["paths"].items():
        if not path.startswith("/api/") or path in public:
            continue
        for method in methods:
            response = anonymous.request(method, path.replace("{code}", "algum"), json={})
            assert response.status_code == 401, f"{method} {path}"
            checked += 1
    assert checked >= 8


def test_short_links_stay_public(client):
    client.post("/api/links", json={"original_url": URL, "custom_alias": "aberto"})
    assert TestClient(client.app, follow_redirects=False).get("/aberto").status_code == 307


def test_users_cannot_reach_each_others_links(client, other_client):
    client.post("/api/links", json={"original_url": URL, "custom_alias": "da-ana"})
    client.get("/da-ana")

    assert other_client.get("/api/links").json() == []
    assert other_client.get("/api/links/da-ana").status_code == 404
    assert other_client.get("/api/links/da-ana/stats").status_code == 404
    assert other_client.patch("/api/links/da-ana", json={"is_active": False}).status_code == 404
    assert other_client.delete("/api/links/da-ana").status_code == 404
    overview = other_client.get("/api/stats").json()
    assert (overview["total"], overview["links_total"], overview["top_links"]) == (0, 0, [])

    # O código continua único para todos, pois o domínio é o mesmo
    taken = other_client.post("/api/links", json={"original_url": URL, "custom_alias": "da-ana"})
    assert taken.status_code == 409

    link = client.get("/api/links/da-ana").json()
    assert (link["status"], link["clicks"]) == ("active", 1)
    assert client.get("/api/stats").json()["total"] == 1


def test_cors_does_not_accept_wildcard():
    with pytest.raises(ValidationError):
        Settings(cors_origins="*")
