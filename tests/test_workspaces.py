from conftest import register
from fastapi.testclient import TestClient


def in_space(client, workspace_id):
    client.headers["X-Workspace-Id"] = str(workspace_id)
    return client


def test_every_account_starts_with_one_workspace(client):
    [workspace] = client.get("/api/workspaces").json()
    assert (workspace["name"], workspace["role"], workspace["members"], workspace["links"]) == ("Ana", "owner", 1, 0)


def test_links_belong_to_the_chosen_workspace(client):
    [first] = client.get("/api/workspaces").json()
    second = client.post("/api/workspaces", json={"name": "  Loja  "}).json()
    assert (second["name"], second["role"]) == ("Loja", "owner")

    client.post("/api/links", json={"original_url": "https://example.com", "custom_alias": "pessoal"})
    in_space(client, second["id"]).post("/api/links", json={"original_url": "https://example.com", "custom_alias": "loja"})
    assert [link["code"] for link in client.get("/api/links").json()] == ["loja"]
    assert client.get("/api/links/pessoal").status_code == 404
    assert client.get("/api/stats").json()["links_total"] == 1
    # O CSV é baixado pelo navegador, sem o cabeçalho: o espaço vai na URL
    download = TestClient(client.app, cookies=client.cookies)
    csv = download.get("/api/clicks.csv", params={"workspace": second["id"]})
    assert (csv.status_code, len(csv.text.splitlines())) == (200, 1)

    in_space(client, first["id"])
    assert [link["code"] for link in client.get("/api/links").json()] == ["pessoal"]
    counts = {workspace["name"]: workspace["links"] for workspace in client.get("/api/workspaces").json()}
    assert counts == {"Ana": 1, "Loja": 1}


def test_cannot_use_someone_elses_workspace(client, other_client):
    [theirs] = other_client.get("/api/workspaces").json()
    assert in_space(client, theirs["id"]).get("/api/links").status_code == 403
    assert client.patch(f"/api/workspaces/{theirs['id']}", json={"name": "Meu"}).status_code == 404
    assert client.delete(f"/api/workspaces/{theirs['id']}").status_code == 404


def test_csv_accepts_workspace_in_query(client, other_client):
    [theirs] = other_client.get("/api/workspaces").json()
    assert client.get("/api/clicks.csv", params={"workspace": theirs["id"]}).status_code == 403


def test_rename_and_delete(client):
    [first] = client.get("/api/workspaces").json()
    assert client.delete(f"/api/workspaces/{first['id']}").status_code == 409  # o único

    second = client.post("/api/workspaces", json={"name": "Temporário"}).json()
    assert client.patch(f"/api/workspaces/{second['id']}", json={"name": "Campanhas"}).json()["name"] == "Campanhas"
    in_space(client, second["id"]).post("/api/links", json={"original_url": "https://example.com", "custom_alias": "some"})
    client.get("/some")
    assert client.delete(f"/api/workspaces/{second['id']}").status_code == 204
    assert client.get("/some").status_code == 404
    assert client.get("/api/links").status_code == 403  # o cabeçalho aponta para o espaço excluído
    del client.headers["X-Workspace-Id"]
    assert [workspace["id"] for workspace in client.get("/api/workspaces").json()] == [first["id"]]


def test_new_accounts_do_not_see_other_workspaces(client):
    other = TestClient(client.app)
    register(other, email="caio@example.com", name="Caio")
    assert [workspace["name"] for workspace in other.get("/api/workspaces").json()] == ["Caio"]
