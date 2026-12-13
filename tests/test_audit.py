def actions(client, **params):
    return [(item["action"], item["user_name"], item["link_code"]) for item in client.get("/api/audit", params=params).json()["items"]]


def test_records_link_changes_newest_first(client):
    client.post("/api/links", json={"original_url": "https://example.com", "custom_alias": "rastro"})
    client.patch("/api/links/rastro", json={"is_active": False})
    client.patch("/api/links/rastro", json={"is_active": True})
    client.patch("/api/links/rastro", json={"original_url": "https://example.com/novo", "max_clicks": 3})
    client.patch("/api/links/rastro", json={"max_clicks": 3})  # nada muda: nada registra
    client.delete("/api/links/rastro")

    assert actions(client) == [
        ("link.deleted", "Ana", "rastro"),
        ("link.updated", "Ana", "rastro"),
        ("link.resumed", "Ana", "rastro"),
        ("link.paused", "Ana", "rastro"),
        ("link.created", "Ana", "rastro"),
    ]
    updated = client.get("/api/audit").json()["items"][1]
    assert updated["data"] == {"original_url": "https://example.com/novo", "max_clicks": 3}


def test_filters_by_link_and_paginates(client):
    for code in ("uno", "dois", "tres"):
        client.post("/api/links", json={"original_url": "https://example.com", "custom_alias": code})
    assert actions(client, code="dois") == [("link.created", "Ana", "dois")]

    first = client.get("/api/audit", params={"limit": 2}).json()
    assert [item["link_code"] for item in first["items"]] == ["tres", "dois"]
    rest = client.get("/api/audit", params={"limit": 2, "before": first["next_before"]}).json()
    assert ([item["link_code"] for item in rest["items"]], rest["next_before"]) == (["uno"], None)


def test_is_private_to_the_workspace(client, other_client):
    client.post("/api/links", json={"original_url": "https://example.com", "custom_alias": "meu"})
    assert other_client.get("/api/audit").json()["items"] == []


def test_failed_change_is_not_recorded(client):
    client.post("/api/links", json={"original_url": "https://example.com", "custom_alias": "igual"})
    assert client.post("/api/links", json={"original_url": "https://example.com", "custom_alias": "igual"}).status_code == 409
    assert len(actions(client)) == 1


def test_records_team_changes(client, outbox):
    space = client.get("/api/workspaces").json()[0]["id"]
    client.post(f"/api/workspaces/{space}/invites", json={"email": "bia@example.com", "role": "viewer"})
    client.patch(f"/api/workspaces/{space}", json={"name": "Loja"})
    items = client.get("/api/audit").json()["items"]
    assert [(item["action"], item["data"]) for item in items] == [
        ("workspace.renamed", {"name": "Loja"}),
        ("member.invited", {"email": "bia@example.com", "role": "viewer"}),
    ]
