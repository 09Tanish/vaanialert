"""Verification suite: one test per checklist item (see docs/VERIFICATION_REPORT.md)."""

import asyncio
from datetime import datetime, timedelta, timezone

import pytest

from app.core.config import Settings, get_settings
from app.core.security import limiter
from app.database.session import SessionLocal
from app.models.report import Report
from app.services import pipeline, tts
from app.services.hazard_analysis import AnthropicExtractor, RuleBasedExtractor, get_extractor
from app.services.risk_engine import BASE_SCORES, assess, level_for
from app.services.transcription import DisabledSTT, get_stt
from app.services.verification import verify

X = RuleBasedExtractor()
CULVERT = (17.0640, 79.2700)


@pytest.fixture()
def settings(monkeypatch):
    s = get_settings()

    def set_(**kw):
        for k, v in kw.items():
            monkeypatch.setattr(s, k, v)
        return s
    return set_


# ---------------------------------------------------------------- 1. health / config / seed

def test_health(client):
    r = client.get("/api/health")
    assert r.status_code == 200 and r.json()["status"] == "ok" and "time" in r.json()


def test_config_exposes_no_secrets(client, settings):
    settings(anthropic_api_key="sk-ant-SECRET", stt_api_key="stt-SECRET", tts_api_key="tts-SECRET")
    body = client.get("/api/config").text
    assert "SECRET" not in body


def test_demo_seed_is_complete_and_idempotent(client):
    for _ in range(2):
        assert client.post("/api/demo/reset").status_code == 200
        with SessionLocal() as db:
            assert db.query(Report).filter(Report.is_demo.is_(True)).count() == 8
            assert db.query(Report).filter(Report.is_demo.is_(False)).count() == 0
    alerts = client.get("/api/alerts").json()
    assert sum(a["simulated"] and a["id"].startswith("a") for a in alerts) == 3
    risks = client.get("/api/nearby-risks").json()
    assert len(risks) == 8 and all(r["is_demo"] for r in risks)
    newest = max(datetime.fromisoformat(r["created_at"]) for r in risks)
    assert datetime.now(timezone.utc) - newest < timedelta(minutes=20)  # timestamps refreshed on seed


# ---------------------------------------------------------------- 2. reports: create / retrieve / ownership

def test_report_create_retrieve_and_scope(client):
    h = {"X-Client-Id": "alice"}
    r = client.post("/api/reports", headers=h, json={"transcript": "Tree fell on the school road", "language": "en"})
    assert r.status_code == 201
    rep = r.json()["report"]
    assert rep["hazard_type"] == "fallen_tree" and rep["transcript"] == "Tree fell on the school road"
    got = client.get(f"/api/reports/{rep['id']}").json()
    assert got["id"] == rep["id"] and got["localized"]["te"]["spoken"] and got["is_mine"] is False
    assert client.get(f"/api/reports/{rep['id']}", headers=h).json()["is_mine"] is True
    assert rep["is_mine"] is True
    assert [x["id"] for x in client.get("/api/reports", headers=h).json()] == [rep["id"]]
    assert client.get("/api/reports", headers={"X-Client-Id": "bob"}).json() == []
    assert client.get("/api/reports").json() == []  # no client id -> nobody's reports
    with_demo = client.get("/api/reports", headers=h, params={"include_demo": True}).json()
    assert len(with_demo) == 9


def test_resolve_requires_owner(client):
    rep = client.post("/api/reports", headers={"X-Client-Id": "alice"}, json={"transcript": "Road blocked near market", "language": "en"}).json()["report"]
    assert client.post(f"/api/reports/{rep['id']}/resolve").status_code == 403
    assert client.post(f"/api/reports/{rep['id']}/resolve", headers={"X-Client-Id": "bob"}).status_code == 403
    r = client.post(f"/api/reports/{rep['id']}/resolve", headers={"X-Client-Id": "alice"})
    assert r.status_code == 200 and r.json()["status"] == "resolved"
    demo_id = client.get("/api/nearby-risks").json()[0]["id"]
    assert client.post(f"/api/reports/{demo_id}/resolve", headers={"X-Client-Id": "alice"}).status_code == 403
    # Unowned (no client id at creation) reports cannot be resolved by anyone
    anon = client.post("/api/reports", json={"transcript": "Road blocked near market", "language": "en"}).json()["report"]
    assert client.post(f"/api/reports/{anon['id']}/resolve", headers={"X-Client-Id": "alice"}).status_code == 403


def test_people_at_risk_end_to_end(client):
    r = client.post("/api/reports", headers={"X-Client-Id": "a"}, json={"transcript": "Water is flowing over the culvert and people are trapped", "language": "en"}).json()
    assert r["analysis"]["risk_level"] == "CRITICAL"
    assert r["report"]["recommended_actions"][0].startswith("Call 112")


def test_device_location_is_coarsened(client):
    r = client.post("/api/reports", json={"transcript": "Waterlogging on the road", "language": "en",
                                          "location_mode": "device", "latitude": 17.123456, "longitude": 78.987654}).json()
    assert (r["report"]["latitude"], r["report"]["longitude"]) == (17.123, 78.988)
    assert r["analysis"]["location_basis"] == "device_location"


# ---------------------------------------------------------------- 3. extraction in 4 languages

@pytest.mark.parametrize("lang,text,detail,location", [
    ("en", "The stream has crossed the culvert near the village road. Traffic is stuck.", "culvert_overtopped", "village_culvert_road"),
    ("en", "A live wire has fallen into the flood water", "wire_in_water", None),
    ("en", "Heavy rain since morning", "heavy_rain", None),
    ("en", "Landslide on the hill road, rocks everywhere", "landslide", "ghat_road"),
    ("en", "Cracks on the river bridge, it looks damaged", "damaged_structure", "river_bridge"),
    ("te", "నా గ్రామం దగ్గర రోడ్డుపై వరద నీరు నిలిచిపోయింది.", "flooded_road", "main_village_road"),
    ("te", "కల్వర్టు మీదుగా వాగు నీరు ప్రవహిస్తోంది. వాహనాలు ఆగిపోయాయి.", "culvert_overtopped", "village_culvert_road"),
    ("te", "బడి దగ్గర చెట్టు కూలి పడింది", "fallen_tree", "school_road"),
    ("te", "తూర్పు తండాలో కరెంట్ తీగ తెగి నీటిలో పడింది", "wire_in_water", "east_hamlet"),
    ("hi", "पुलिया के ऊपर से पानी बह रहा है, गाड़ियाँ फंसी हैं", "culvert_overtopped", "village_culvert_road"),
    ("hi", "बिजली का तार टूटकर पानी में गिरा है", "wire_in_water", None),
    ("hi", "बाज़ार में जलभराव है", "waterlogging", "market_area"),
    ("hi", "पहाड़ी सड़क पर भूस्खलन हुआ है", "landslide", "ghat_road"),
    ("mr", "मोरीवरून ओढ्याचे पाणी वाहत आहे", "culvert_overtopped", "village_culvert_road"),
    ("mr", "शाळेजवळ झाड पडले आहे", "fallen_tree", "school_road"),
    ("mr", "घाट रस्त्यावर दरड कोसळली", "landslide", "ghat_road"),
    ("mr", "मुसळधार पाऊस सुरू आहे", "heavy_rain", None),
])
def test_extraction_multilingual(lang, text, detail, location):
    e = X.extract(text, lang)
    assert (e.hazard_detail, e.location_key) == (detail, location), (e.hazard_detail, e.location_key)
    assert e.intent == "report" and 0 < e.confidence <= 0.9


def test_unknown_text_is_low_confidence_other():
    e = X.extract("Hello, good morning", "en")
    assert e.hazard_type == "other" and e.confidence < 0.5


@pytest.mark.parametrize("lang,text", [("en", "Is it safe to go to the culvert road?"), ("te", "కల్వర్టు రోడ్డుకు వెళ్ళవచ్చా?"),
                                       ("hi", "क्या पुलिया वाली सड़क सुरक्षित है?"), ("mr", "मोरीचा रस्ता सुरक्षित आहे का?")])
def test_question_intent_multilingual(lang, text):
    assert X.extract(text, lang).intent == "question"


# ---------------------------------------------------------------- 4. risk engine

def test_level_thresholds_exact():
    assert [level_for(s) for s in (0, 29, 30, 54, 55, 79, 80, 100)] == ["LOW", "LOW", "MODERATE", "MODERATE", "HIGH", "HIGH", "CRITICAL", "CRITICAL"]


def test_every_hazard_has_actions_and_valid_score():
    for detail in BASE_SCORES:
        a = assess(hazard_detail=detail)
        assert a.action_keys and 0 <= a.score <= 100 and a.score == sum(f.points for f in a.factors)


def test_score_breakdown_documented_example():
    a = assess(hazard_detail="culvert_overtopped", corroboration_count=3, rain_mm_last_3h=46, rain_simulated=True, distance_km=0.8)
    assert [f.points for f in a.factors] == [62, 9, 5, 3] and (a.score, a.level) == (79, "HIGH")
    assert "79/100 = HIGH" in a.explanation


def test_modifiers_and_clamping():
    trapped = assess(hazard_detail="culvert_overtopped", people_at_risk=True)
    assert trapped.level == "CRITICAL" and trapped.action_keys[0] == "call_emergency"
    assert assess(hazard_detail="waterlogging", people_at_risk=True).level == "HIGH"
    assert assess(hazard_detail="waterlogging", severity_modifier=-1, age_hours=7).level == "LOW"
    assert assess(hazard_detail="wire_in_water", severity_modifier=1, people_at_risk=True, corroboration_count=9).score == 100
    assert assess(hazard_detail="other", severity_modifier=-1, age_hours=10).score == 7
    assert assess(hazard_detail="corroboration_cap", corroboration_count=50).factors[1].points == 9


# ---------------------------------------------------------------- 5. corroboration / verification

def _add(db, detail, hazard, lat, lon, minutes_ago, is_demo=False):
    r = Report(created_at=datetime.now(timezone.utc) - timedelta(minutes=minutes_ago), transcript="t", hazard_type=hazard,
               hazard_detail=detail, latitude=lat, longitude=lon, action_keys=[], is_demo=is_demo, client_id="x")
    db.add(r)
    db.commit()
    return r


def test_verification_rules(client):
    client.post("/api/demo/reset")
    with SessionLocal() as db:
        db.query(Report).delete()
        db.commit()
        far = (17.20, 79.40)
        v = verify(db, hazard_type="flooding", hazard_detail="flooded_road", latitude=far[0], longitude=far[1])
        assert (v.status, v.corroboration_count) == ("single_report", 0)
        _add(db, "waterlogging", "waterlogging", far[0] + 0.005, far[1], 30)          # ~0.55 km, compatible
        _add(db, "fallen_tree", "fallen_tree", far[0], far[1], 10)                    # incompatible hazard
        _add(db, "flooded_road", "flooding", far[0] + 0.02, far[1], 10)              # ~2.2 km: too far
        _add(db, "flooded_road", "flooding", far[0], far[1], 7 * 60)                 # 7 h: too old
        v = verify(db, hazard_type="flooding", hazard_detail="flooded_road", latitude=far[0], longitude=far[1])
        assert (v.status, v.corroboration_count, v.live_count, v.demo_count) == ("community_corroborated", 1, 1, 0)
        _add(db, "traffic_stuck", "road_block", far[0], far[1] + 0.003, 20)          # stuck traffic supports water
        _add(db, "culvert_overtopped", "stream_overflow", far[0], far[1], 5, is_demo=True)
        v = verify(db, hazard_type="flooding", hazard_detail="flooded_road", latitude=far[0], longitude=far[1])
        assert (v.status, v.corroboration_count, v.live_count, v.demo_count) == ("verified_hotspot", 3, 2, 1)
        assert "not an official" in v.explanation
        _add(db, "damaged_wire", "power_line", far[0], far[1], 5)
        v = verify(db, hazard_type="power_line", hazard_detail="wire_in_water", latitude=far[0], longitude=far[1])
        assert v.corroboration_count == 1  # only the other power-line report


# ---------------------------------------------------------------- 6. missing keys & provider selection

def test_missing_keys_select_safe_providers(settings):
    settings(ai_provider="anthropic", anthropic_api_key="", stt_provider="whisper", stt_api_key="", tts_provider="openai", tts_api_key="")
    s = get_settings()
    assert not s.llm_enabled and isinstance(get_extractor(), RuleBasedExtractor)
    assert not s.stt_enabled and isinstance(get_stt(), DisabledSTT)
    assert s.resolved_tts_provider == "none" and isinstance(tts.get_tts(), tts.DisabledTTS)
    settings(anthropic_api_key="k")
    assert isinstance(get_extractor(), AnthropicExtractor)


def test_missing_keys_api_behaviour(client, settings):
    settings(tts_provider="none")
    cfg = client.get("/api/config").json()
    assert cfg["demo_mode"] and cfg["ai_provider"] == "rules" and not cfg["stt_server_available"] and not cfg["tts_server_available"]
    assert client.post("/api/reports/transcribe", files={"audio": ("a.webm", b"x", "audio/webm")}, data={"language": "te"}).status_code == 503
    assert client.post("/api/tts", json={"text": "హలో", "language": "te"}).status_code == 503
    r = client.post("/api/reports/analyze", json={"transcript": "Flooded road near school", "language": "en"}).json()
    assert r["provenance"]["analysis"] == "rules" and r["risk_level"] == "HIGH"


# ---------------------------------------------------------------- 7. TTS fallback

def test_tts_auto_prefers_key_then_espeak(settings, monkeypatch):
    monkeypatch.setattr("shutil.which", lambda name: "/usr/bin/espeak-ng")
    assert settings(tts_provider="auto", tts_api_key="").resolved_tts_provider == "espeak"
    assert settings(tts_provider="auto", tts_api_key="k").resolved_tts_provider == "openai"
    assert settings(tts_provider="espeak", tts_api_key="k").resolved_tts_provider == "espeak"
    monkeypatch.setattr("shutil.which", lambda name: None)
    assert settings(tts_provider="auto", tts_api_key="").resolved_tts_provider == "none"


def test_tts_espeak_failure_returns_502_without_details(client, settings, monkeypatch):
    settings(tts_provider="espeak")
    monkeypatch.setattr("shutil.which", lambda name: "/usr/bin/espeak-ng")

    async def boom(*a, **k):
        raise OSError("/secret/path not found")
    monkeypatch.setattr(asyncio, "create_subprocess_exec", boom)
    r = client.post("/api/tts", json={"text": "hello", "language": "en"})
    assert r.status_code == 502 and "/secret/path" not in r.text


def test_tts_validation(client):
    assert client.post("/api/tts", json={"text": "", "language": "te"}).status_code == 422
    assert client.post("/api/tts", json={"text": "x" * 1501, "language": "te"}).status_code == 422
    assert client.post("/api/tts", json={"text": "hi", "language": "fr"}).status_code == 422


# ---------------------------------------------------------------- 8. security

def test_demo_reset_locked_in_production(client, settings):
    settings(app_env="production", admin_token="")
    assert client.post("/api/demo/reset").status_code == 403
    assert client.get("/api/config").json()["demo_reset_enabled"] is False
    settings(admin_token="t0ken")
    assert client.post("/api/demo/reset").status_code == 403
    assert client.post("/api/demo/reset", headers={"X-Admin-Token": "wrong"}).status_code == 403
    assert client.post("/api/demo/reset", headers={"X-Admin-Token": "t0ken"}).status_code == 200
    settings(app_env="development", admin_token="t0ken")
    assert client.post("/api/demo/reset").status_code == 403  # a configured token always applies


def test_rate_limit(client, settings):
    settings(rate_limit_per_minute=3)
    limiter.reset()
    codes = [client.post("/api/reports/analyze", json={"transcript": "Flooded road", "language": "en"}).status_code for _ in range(4)]
    assert codes == [200, 200, 200, 429]
    assert client.get("/api/health").status_code == 200  # reads are not limited
    limiter.reset()


def test_security_headers_and_cors(client):
    r = client.get("/api/health", headers={"Origin": "https://evil.example"})
    assert r.headers["x-content-type-options"] == "nosniff" and r.headers["x-frame-options"] == "DENY"
    assert "microphone=(self)" in r.headers["permissions-policy"]
    assert "access-control-allow-origin" not in r.headers
    ok = client.options("/api/reports", headers={"Origin": "http://localhost:5173", "Access-Control-Request-Method": "POST",
                                                   "Access-Control-Request-Headers": "content-type,x-client-id"})
    assert ok.headers["access-control-allow-origin"] == "http://localhost:5173"
    bad = client.options("/api/reports", headers={"Origin": "https://evil.example", "Access-Control-Request-Method": "POST"})
    assert bad.headers.get("access-control-allow-origin") is None


def test_unhandled_errors_do_not_leak(monkeypatch):
    from fastapi.testclient import TestClient

    from app.main import app

    def boom(*a, **k):
        raise RuntimeError("database at /srv/secret.db password=hunter2 sk-ant-LEAK")
    monkeypatch.setattr(pipeline, "analyze", boom)
    with TestClient(app, raise_server_exceptions=False) as c:
        r = c.post("/api/reports/analyze", json={"transcript": "flooded road", "language": "en"})
    assert r.status_code == 500 and "hunter2" not in r.text and "sk-ant" not in r.text and "/srv" not in r.text


def test_stored_fields_minimal(client):
    client.post("/api/reports", headers={"X-Client-Id": "alice"}, json={"transcript": "Waterlogging", "language": "en"})
    cols = set(Report.__table__.columns.keys())
    assert not cols & {"name", "phone", "email", "ip", "user_agent", "address"}
    assert "client_id" not in client.get("/api/reports", headers={"X-Client-Id": "alice"}).json()[0]


def test_settings_defaults_are_safe():
    s = Settings(_env_file=None)
    assert s.ai_provider == "rules" and s.anthropic_api_key == "" and s.stt_api_key == "" and s.tts_api_key == ""
