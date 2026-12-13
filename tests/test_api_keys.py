from fastapi.testclient import TestClient


def space(client):
    return client.get("/api/workspaces").json()[0]["id"]


def new_key(client, role="editor", name="Automação"):
    response = client.post(f"/api/workspaces/{space(client)}/api-keys", json={"name": name, "role": role})
    assert response.status_code == 201
    return response.json()


def bearer(client, token):
    api = TestClient(client.app)
    api.headers["Authorization"] = f"Bearer {token}"
    return api


def test_uses_the_api_with_a_key_and_no_cookie(client):
    created = new_key(client)
    assert created["token"].startswith(created["prefix"] + "_")
    api = bearer(client, created["token"])
    assert api.post("/api/links", json={"original_url": "https://example.com", "custom_alias": "via-api"}).status_code == 201
    assert [link["code"] for link in api.get("/api/links").json()] == ["via-api"]
    assert api.get("/api/stats").status_code == 200
    # Registrado em nome de quem criou a chave
    assert client.get("/api/audit").json()["items"][0]["user_name"] == "Ana"

    [listed] = client.get(f"/api/workspaces/{space(client)}/api-keys").json()
    assert "token" not in listed and listed["last_used_at"] is not None


def test_key_cannot_manage_account_or_workspaces(client):
    api = bearer(client, new_key(client)["token"])
    assert api.get("/api/auth/me").status_code == 401
    assert api.get("/api/workspaces").status_code == 401
    assert api.post("/api/workspaces", json={"name": "Novo"}).status_code == 401


def test_viewer_key_only_reads(client):
    api = bearer(client, new_key(client, role="viewer")["token"])
    assert api.get("/api/links").status_code == 200
    assert api.post("/api/links", json={"original_url": "https://example.com"}).status_code == 403


def test_key_is_tied_to_its_workspace(client):
    created = new_key(client)
    other = client.post("/api/workspaces", json={"name": "Outro"}).json()
    api = bearer(client, created["token"])
    api.headers["X-Workspace-Id"] = str(other["id"])  # ignorado: vale o espaço da chave
    api.post("/api/links", json={"original_url": "https://example.com", "custom_alias": "fixo"})
    client.headers["X-Workspace-Id"] = str(other["id"])
    assert client.get("/api/links").json() == []


def test_revoked_or_wrong_key_is_refused(client):
    created = new_key(client)
    assert bearer(client, "us_errado_xxxxxxxxxxxxxxxx").get("/api/links").status_code == 401
    assert client.delete(f"/api/workspaces/{space(client)}/api-keys/{created['id']}").status_code == 204
    assert bearer(client, created["token"]).get("/api/links").status_code == 401
    assert client.get(f"/api/workspaces/{space(client)}/api-keys").json() == []


def test_only_owners_manage_keys(client, outbox):
    from test_team import join

    editor = join(client, outbox)
    assert editor.post(f"/api/workspaces/{space(client)}/api-keys", json={"name": "x"}).status_code == 403
    assert editor.get(f"/api/workspaces/{space(client)}/api-keys").status_code == 403


def test_key_loses_power_with_its_creator(client, outbox):
    from test_team import join

    bia = join(client, outbox, role="owner")
    created = bia.post(f"/api/workspaces/{space(client)}/api-keys", json={"name": "Bia", "role": "editor"}).json()
    api = bearer(client, created["token"])
    members = client.get(f"/api/workspaces/{space(client)}/members").json()["members"]
    bia_id = next(member["user_id"] for member in members if member["name"] == "Bia")
    client.patch(f"/api/workspaces/{space(client)}/members/{bia_id}", json={"role": "viewer"})
    assert api.post("/api/links", json={"original_url": "https://example.com"}).status_code == 403
