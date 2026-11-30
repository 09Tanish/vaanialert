"""Provider paths that need credentials in production, exercised here with mocked clients.

These tests verify wiring, validation and fallbacks. They never run in the app itself.
"""

import shutil
from types import SimpleNamespace

import anthropic
import httpx
import pytest
from pydantic import ValidationError

from app.services import hazard_analysis, pipeline, transcription
from app.services.hazard_analysis import AnthropicExtractor, LLMHazardExtraction
from app.services.transcription import TranscriptionFailed, WhisperCompatibleSTT

TE = "కల్వర్టు మీదుగా వాగు నీరు ప్రవహిస్తోంది."


class FakeMessages:
    def __init__(self, result=None, exc=None):
        self.result, self.exc, self.calls = result, exc, []

    def parse(self, **kwargs):
        self.calls.append(kwargs)
        if self.exc:
            raise self.exc
        return self.result


def extractor_with(messages: FakeMessages) -> AnthropicExtractor:
    ex = AnthropicExtractor(api_key="test-key", model="claude-opus-5-5")
    ex._client = SimpleNamespace(messages=messages)
    return ex


def good_output(**over):
    data = dict(intent="report", hazard_detail="culvert_overtopped", description="Water over the culvert",
                severity_hint="higher", location_key="village_culvert_road", location_text="Village culvert road",
                people_at_risk=False, confidence=0.91)
    data.update(over)
    return LLMHazardExtraction(**data)


def test_claude_structured_output_is_used():
    msgs = FakeMessages(SimpleNamespace(stop_reason="end_turn", parsed_output=good_output()))
    e = extractor_with(msgs).extract(TE, "te")
    assert (e.provider, e.hazard_type, e.hazard_detail, e.severity_modifier) == ("anthropic", "stream_overflow", "culvert_overtopped", 1)
    assert e.model == "claude-opus-5-5" and e.location_key == "village_culvert_road"
    call = msgs.calls[0]
    assert call["output_format"] is LLMHazardExtraction and call["model"] == "claude-opus-5-5"
    assert TE in call["messages"][0]["content"]


def test_schema_rejects_out_of_range_values():
    with pytest.raises(ValidationError):
        good_output(confidence=1.7)
    with pytest.raises(ValidationError):
        good_output(hazard_detail="alien_invasion")


@pytest.mark.parametrize("make_exc", [
    lambda: anthropic.APIConnectionError(request=httpx.Request("POST", "https://api.anthropic.com/v1/messages")),
    lambda: ValueError("bad json"),
])
def test_claude_errors_fall_back_to_rules(make_exc):
    e = extractor_with(FakeMessages(exc=make_exc())).extract(TE, "te")
    assert e.provider == "rules_fallback" and e.hazard_detail == "culvert_overtopped"
    assert e.provider_note.startswith("AI unavailable")


def test_claude_refusal_falls_back_to_rules():
    e = extractor_with(FakeMessages(SimpleNamespace(stop_reason="refusal", parsed_output=None))).extract(TE, "te")
    assert e.provider == "rules_fallback" and "refusal" in e.provider_note


def test_ai_provenance_is_reported_and_saved(client, monkeypatch):
    msgs = FakeMessages(SimpleNamespace(stop_reason="end_turn", parsed_output=good_output()))
    monkeypatch.setattr(pipeline, "get_extractor", lambda: extractor_with(msgs))
    r = client.post("/api/reports", json={"transcript": TE, "language": "te", "transcript_source": "browser"}).json()
    p = r["analysis"]["provenance"]
    assert p == {**p, "analysis": "ai", "analysis_model": "claude-opus-5-5", "transcript_source": "browser",
                 "live_reports": 0, "demo_reports": 3, "rainfall": "simulated"}
    saved = client.get(f"/api/reports/{r['report']['id']}").json()
    assert saved["analysis_provider"] == "anthropic" and saved["provenance"]["analysis_model"] == "claude-opus-5-5"


def test_rules_provenance_and_live_corroboration(client):
    body = {"transcript": TE, "language": "te", "transcript_source": "manual"}
    first = client.post("/api/reports", json=body).json()["analysis"]["provenance"]
    assert (first["analysis"], first["live_reports"], first["demo_reports"]) == ("rules", 0, 3)
    second = client.post("/api/reports", json=body).json()["analysis"]["provenance"]
    assert (second["live_reports"], second["demo_reports"]) == (1, 3)  # the first real report now counts as live


# ---------------------------------------------------------------- speech-to-text

def _patch_httpx(monkeypatch, handler):
    real = httpx.AsyncClient
    monkeypatch.setattr(transcription.httpx, "AsyncClient", lambda **kw: real(transport=httpx.MockTransport(handler), **kw))


async def test_whisper_compatible_request(monkeypatch):
    seen = {}

    def handler(req: httpx.Request):
        seen["auth"] = req.headers["authorization"]
        seen["body"] = req.content
        return httpx.Response(200, json={"text": " వరద నీరు "})

    _patch_httpx(monkeypatch, handler)
    res = await WhisperCompatibleSTT("https://stt.example/v1", "k", "whisper-1").transcribe(b"AUDIO", "r.webm", "audio/webm", "te")
    assert res.text == "వరద నీరు" and res.provider == "whisper"
    assert seen["auth"] == "Bearer k" and b'name="language"\r\n\r\nte' in seen["body"] and b"AUDIO" in seen["body"]


@pytest.mark.parametrize("resp", [httpx.Response(500, json={}), httpx.Response(200, json={"text": "  "})])
async def test_whisper_failures(monkeypatch, resp):
    _patch_httpx(monkeypatch, lambda req: resp)
    with pytest.raises(TranscriptionFailed):
        await WhisperCompatibleSTT("https://stt.example/v1", "k", "m").transcribe(b"A", "r.webm", "audio/webm", "te")


def test_transcribe_endpoint_with_provider(client, monkeypatch):
    class Stub:
        name, available = "whisper", True

        async def transcribe(self, audio, filename, content_type, language):
            assert audio == b"webm-bytes" and language == "te"
            return transcription.TranscriptionResult(text="వరద", language=language, provider="whisper")

    monkeypatch.setattr("app.api.routes.get_stt", lambda: Stub())
    r = client.post("/api/reports/transcribe", files={"audio": ("a.webm", b"webm-bytes", "audio/webm")}, data={"language": "te"})
    assert r.status_code == 200 and r.json() == {"text": "వరద", "language": "te", "provider": "whisper"}
    assert client.post("/api/reports/transcribe", files={"audio": ("a.webm", b"", "audio/webm")}, data={"language": "te"}).status_code == 422


# ---------------------------------------------------------------- text-to-speech

@pytest.mark.skipif(not shutil.which("espeak-ng"), reason="espeak-ng not installed")
@pytest.mark.parametrize("lang,text", [("te", "కల్వర్టును దాటవద్దు."), ("en", "Avoid crossing the culvert.")])
def test_offline_tts(client, lang, text):
    r = client.post("/api/tts", json={"text": text, "language": lang})
    assert r.status_code == 200 and r.headers["content-type"] == "audio/wav"
    assert r.content[:4] == b"RIFF" and len(r.content) > 8000
