def test_health_reports_database_and_geoip(anonymous):
    response = anonymous.get("/api/health")
    assert response.status_code == 200
    # Os testes rodam sem a base de regiões
    assert response.json() == {"status": "ok", "database": True, "geoip": False}
