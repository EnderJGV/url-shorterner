import re
from datetime import datetime, timedelta, timezone

from conftest import register
from fastapi.testclient import TestClient
from sqlalchemy import update

from app.database import SessionLocal
from app.models import UserToken


def link_token(message, path):
    return re.search(rf"/#/{path}/([\w-]+)", message.get_content()).group(1)


def forgot(client, email="ana@example.com"):
    return client.post("/api/auth/forgot-password", json={"email": email})


def test_register_sends_verification_email(anonymous, outbox):
    user = register(anonymous).json()
    assert user["email_verified"] is False
    assert outbox[0]["To"] == "ana@example.com"
    token = link_token(outbox[0], "verificar-email")

    # Pode ser aberto em outro aparelho, sem login
    other = TestClient(anonymous.app)
    assert other.post("/api/auth/verify-email", json={"token": token}).json()["email_verified"] is True
    assert anonymous.get("/api/auth/me").json()["email_verified"] is True
    # Uso único
    assert other.post("/api/auth/verify-email", json={"token": token}).status_code == 400


def test_resend_verification_replaces_old_link(outbox, client):
    first = link_token(outbox[0], "verificar-email")
    assert client.post("/api/auth/resend-verification").status_code == 204
    second = link_token(outbox[1], "verificar-email")
    assert client.post("/api/auth/verify-email", json={"token": first}).status_code == 400
    assert client.post("/api/auth/verify-email", json={"token": second}).status_code == 200
    # Já confirmado: não envia de novo
    client.post("/api/auth/resend-verification")
    assert len(outbox) == 2


def test_resets_password_and_ends_other_sessions(client, outbox):
    outbox.clear()
    other_device = TestClient(client.app)
    assert other_device.post("/api/auth/login", json={"email": "ana@example.com", "password": "senha-de-teste"}).status_code == 200

    stranger = TestClient(client.app)
    assert forgot(stranger).status_code == 204
    token = link_token(outbox[0], "nova-senha")
    response = stranger.post("/api/auth/reset-password", json={"token": token, "password": "nova-senha-123"})
    assert response.status_code == 200
    assert response.json()["email_verified"] is True

    # Quem pediu já entra; os aparelhos antigos saem
    assert stranger.get("/api/auth/me").status_code == 200
    assert client.get("/api/auth/me").status_code == 401
    assert other_device.get("/api/auth/me").status_code == 401
    login = lambda password: stranger.post(  # noqa: E731
        "/api/auth/login", json={"email": "ana@example.com", "password": password}
    ).status_code
    assert (login("senha-de-teste"), login("nova-senha-123")) == (401, 200)
    # Uso único
    again = stranger.post("/api/auth/reset-password", json={"token": token, "password": "outra-senha-123"})
    assert again.status_code == 400


def test_forgot_password_does_not_reveal_accounts(client, outbox):
    outbox.clear()
    assert forgot(client, "ninguem@example.com").status_code == 204
    assert outbox == []


def test_reset_link_expires(client, outbox):
    forgot(client)
    token = link_token(outbox[-1], "nova-senha")
    with SessionLocal() as db:
        db.execute(update(UserToken).values(expires_at=datetime.now(timezone.utc) - timedelta(seconds=1)))
        db.commit()
    response = client.post("/api/auth/reset-password", json={"token": token, "password": "nova-senha-123"})
    assert response.status_code == 400


def test_verification_token_cannot_reset_password(anonymous, outbox):
    register(anonymous)
    token = link_token(outbox[0], "verificar-email")
    response = anonymous.post("/api/auth/reset-password", json={"token": token, "password": "nova-senha-123"})
    assert response.status_code == 400


def test_limits_reset_emails(client, outbox):
    for _ in range(3):
        assert forgot(client).status_code == 204
    assert forgot(client).status_code == 429


def test_email_failure_does_not_break_signup(anonymous, monkeypatch):
    from app import mailer

    def broken(message):
        raise OSError("SMTP fora do ar")

    monkeypatch.setattr(mailer, "_deliver", broken)
    assert register(anonymous).status_code == 201
