import re

from conftest import register
from fastapi.testclient import TestClient


def token_from(message):
    return re.search(r"/#/convite/([\w-]+)", message.get_content()).group(1)


def workspace_id(client):
    return client.get("/api/workspaces").json()[0]["id"]


def join(owner, outbox, email="bia@example.com", role="editor", name="Bia"):
    """Convida, cria a conta convidada e aceita. Devolve o cliente dela, já no espaço."""
    space = workspace_id(owner)
    assert owner.post(f"/api/workspaces/{space}/invites", json={"email": email, "role": role}).status_code == 201
    token = token_from(outbox[-1])
    guest = TestClient(owner.app)
    register(guest, email=email, name=name)
    accepted = guest.post("/api/invites/accept", json={"token": token})
    assert accepted.status_code == 200, accepted.json()
    guest.headers["X-Workspace-Id"] = str(space)
    return guest


def test_invite_by_email_and_accept(client, outbox):
    space = workspace_id(client)
    response = client.post(f"/api/workspaces/{space}/invites", json={"email": "Bia@Example.com", "role": "editor"})
    assert (response.status_code, response.json()["email"]) == (201, "bia@example.com")
    message = outbox[-1]
    assert (message["To"], message["Subject"]) == ("bia@example.com", "Ana convidou você para o espaço Ana")

    token = token_from(message)
    anonymous = TestClient(client.app)
    preview = anonymous.get(f"/api/invites/{token}").json()
    assert preview == {"workspace": "Ana", "invited_by": "Ana", "email": "bia@example.com", "role": "editor"}

    register(anonymous, email="bia@example.com", name="Bia")
    joined = anonymous.post("/api/invites/accept", json={"token": token}).json()
    assert (joined["id"], joined["role"], joined["members"]) == (space, "editor", 2)
    assert anonymous.get("/api/auth/me").json()["email_verified"] is True
    # Uso único
    assert anonymous.post("/api/invites/accept", json={"token": token}).status_code == 404

    team = client.get(f"/api/workspaces/{space}/members").json()
    assert [(member["name"], member["role"]) for member in team["members"]] == [("Ana", "owner"), ("Bia", "editor")]
    assert team["invites"] == []


def test_invite_only_works_for_the_invited_email(client, outbox):
    space = workspace_id(client)
    client.post(f"/api/workspaces/{space}/invites", json={"email": "bia@example.com"})
    token = token_from(outbox[-1])
    intruder = TestClient(client.app)
    register(intruder, email="caio@example.com", name="Caio")
    response = intruder.post("/api/invites/accept", json={"token": token})
    assert response.status_code == 403
    assert "bia@example.com" in response.json()["detail"]


def test_editor_edits_links_and_viewer_only_reads(client, outbox):
    client.post("/api/links", json={"original_url": "https://example.com", "custom_alias": "comum"})
    editor = join(client, outbox)
    viewer = join(client, outbox, email="caio@example.com", role="viewer", name="Caio")

    assert [link["code"] for link in editor.get("/api/links").json()] == ["comum"]
    assert editor.patch("/api/links/comum", json={"is_active": False}).status_code == 200
    assert editor.post("/api/links", json={"original_url": "https://example.com"}).status_code == 201

    assert viewer.get("/api/links/comum/stats").status_code == 200
    assert viewer.get("/api/stats").status_code == 200
    assert viewer.post("/api/links", json={"original_url": "https://example.com"}).status_code == 403
    assert viewer.patch("/api/links/comum", json={"is_active": True}).status_code == 403
    assert viewer.delete("/api/links/comum").status_code == 403

    space = workspace_id(client)
    # Só quem é dono gerencia a equipe
    assert editor.post(f"/api/workspaces/{space}/invites", json={"email": "x@example.com"}).status_code == 403
    assert editor.patch(f"/api/workspaces/{space}", json={"name": "Meu"}).status_code == 403


def test_owner_manages_roles_and_keeps_one_owner(client, outbox):
    space = workspace_id(client)
    bia = join(client, outbox)
    ana_id = next(m["user_id"] for m in client.get(f"/api/workspaces/{space}/members").json()["members"] if m["name"] == "Ana")
    bia_id = next(m["user_id"] for m in client.get(f"/api/workspaces/{space}/members").json()["members"] if m["name"] == "Bia")

    assert client.patch(f"/api/workspaces/{space}/members/{ana_id}", json={"role": "editor"}).status_code == 409
    assert client.patch(f"/api/workspaces/{space}/members/{bia_id}", json={"role": "owner"}).json()["role"] == "owner"
    # Agora há dois donos: Ana pode deixar de ser
    assert client.patch(f"/api/workspaces/{space}/members/{ana_id}", json={"role": "viewer"}).status_code == 200
    assert client.post("/api/links", json={"original_url": "https://example.com"}).status_code == 403

    assert bia.delete(f"/api/workspaces/{space}/members/{ana_id}").status_code == 409  # o único espaço da Ana
    client.post("/api/workspaces", json={"name": "Outro"})
    assert bia.delete(f"/api/workspaces/{space}/members/{ana_id}").status_code == 204
    assert client.get("/api/links", headers={"X-Workspace-Id": str(space)}).status_code == 403


def test_member_can_leave_but_not_the_last_owner(client, outbox):
    space = workspace_id(client)
    bia = join(client, outbox)
    me = lambda c: next(m["user_id"] for m in c.get(f"/api/workspaces/{space}/members").json()["members"] if m["name"] == "Bia")  # noqa: E731
    bia_id = me(client)
    assert bia.delete(f"/api/workspaces/{space}/members/{bia_id}").status_code == 204
    assert bia.get("/api/links").status_code == 403
    ana_id = client.get(f"/api/workspaces/{space}/members").json()["members"][0]["user_id"]
    client.post("/api/workspaces", json={"name": "Outro"})
    assert client.delete(f"/api/workspaces/{space}/members/{ana_id}").status_code == 409


def test_cannot_invite_existing_member_and_can_revoke(client, outbox):
    space = workspace_id(client)
    assert client.post(f"/api/workspaces/{space}/invites", json={"email": "ana@example.com"}).status_code == 409
    invite = client.post(f"/api/workspaces/{space}/invites", json={"email": "bia@example.com", "role": "viewer"}).json()
    token = token_from(outbox[-1])
    assert client.get(f"/api/workspaces/{space}/members").json()["invites"][0]["role"] == "viewer"
    assert client.delete(f"/api/workspaces/{space}/invites/{invite['id']}").status_code == 204
    assert TestClient(client.app).get(f"/api/invites/{token}").status_code == 404
