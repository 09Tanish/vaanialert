DEMO_TE = "కల్వర్టు మీదుగా వాగు నీరు ప్రవహిస్తోంది. వాహనాలు ఆగిపోయాయి."


def test_health_and_config(client):
    assert client.get("/api/health").json()["status"] == "ok"
    cfg = client.get("/api/config").json()
    assert cfg["demo_mode"] is True and cfg["stt_server_available"] is False


def test_demo_scenario_is_high_and_corroborated(client):
    r = client.post("/api/reports", json={"transcript": DEMO_TE, "language": "te", "transcript_source": "demo_sample"},
                    headers={"X-Client-Id": "t1"})
    assert r.status_code == 201
    body = r.json()
    a = body["analysis"]
    assert a["risk_level"] == "HIGH"
    assert a["corroboration_count"] == 3
    assert a["verification_status"] == "verified_hotspot"
    assert a["uses_simulated_data"] and a["data_notice"]
    assert "కల్వర్టు" in a["localized"]["te"]["spoken"]
    assert body["saved"] and body["report"]["id"]

    mine = client.get("/api/reports", headers={"X-Client-Id": "t1"}).json()
    assert [m["id"] for m in mine] == [body["report"]["id"]]
    assert client.get("/api/reports", headers={"X-Client-Id": "other"}).json() == []
    assert client.get(f"/api/reports/{body['report']['id']}").json()["transcript"] == DEMO_TE


def test_question_is_not_saved(client):
    r = client.post("/api/reports", json={"transcript": "Is it safe to go to the culvert road?", "language": "en"})
    assert r.status_code == 200 and r.json()["saved"] is False
    assert r.json()["analysis"]["intent"] == "question"


def test_validation_and_errors(client):
    assert client.post("/api/reports", json={"transcript": "", "language": "te"}).status_code == 422
    assert client.post("/api/reports", json={"transcript": "flood", "language": "xx"}).status_code == 422
    assert client.get("/api/reports/99999").status_code == 404
    r = client.post("/api/reports/transcribe", files={"audio": ("a.webm", b"123", "audio/webm")}, data={"language": "te"})
    assert r.status_code == 503


def test_alerts_and_nearby(client):
    near = client.get("/api/alerts", params={"scope": "near"}).json()
    assert near and all(a["scope"] == "near" for a in near)
    region = client.get("/api/alerts", params={"scope": "region"}).json()
    assert region and all(a["scope"] == "region" for a in region)
    risks = client.get("/api/nearby-risks").json()
    assert any(r["hazard_type"] == "power_line" and r["risk_level"] == "CRITICAL" for r in risks)
    assert all(r["is_demo"] for r in risks)
