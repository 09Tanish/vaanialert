"""Speech-to-text provider abstraction.

- WhisperCompatibleSTT: posts audio to an OpenAI-compatible /audio/transcriptions endpoint.
- DisabledSTT: no server provider configured. The client then uses the browser's Web Speech API,
  manual entry, or a clearly-labelled demo sample. Nothing is ever faked as a real transcript.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass
from typing import Protocol

import httpx

from app.core.config import get_settings

log = logging.getLogger("vaanialert.stt")


class TranscriptionUnavailable(Exception):
    pass


class TranscriptionFailed(Exception):
    pass


@dataclass
class TranscriptionResult:
    text: str
    language: str
    provider: str


class SpeechToText(Protocol):
    name: str
    available: bool

    async def transcribe(self, audio: bytes, filename: str, content_type: str, language: str) -> TranscriptionResult: ...


class DisabledSTT:
    name = "none"
    available = False

    async def transcribe(self, audio: bytes, filename: str, content_type: str, language: str) -> TranscriptionResult:
        raise TranscriptionUnavailable(
            "Server speech-to-text is not configured. Use browser transcription, type the report, or the demo sample."
        )


class WhisperCompatibleSTT:
    name = "whisper"
    available = True

    def __init__(self, base_url: str, api_key: str, model: str):
        self._url = base_url.rstrip("/") + "/audio/transcriptions"
        self._key = api_key
        self._model = model

    async def transcribe(self, audio: bytes, filename: str, content_type: str, language: str) -> TranscriptionResult:
        files = {"file": (filename, audio, content_type or "application/octet-stream")}
        data = {"model": self._model, "language": language}
        try:
            async with httpx.AsyncClient(timeout=60) as client:
                resp = await client.post(self._url, headers={"Authorization": f"Bearer {self._key}"}, files=files, data=data)
        except httpx.HTTPError as exc:
            raise TranscriptionFailed(f"Could not reach the transcription service ({type(exc).__name__}).") from exc
        if resp.status_code >= 400:
            log.warning("STT provider returned %s", resp.status_code)
            raise TranscriptionFailed(f"Transcription service error ({resp.status_code}).")
        text = (resp.json().get("text") or "").strip()
        if not text:
            raise TranscriptionFailed("No speech was detected in the recording.")
        return TranscriptionResult(text=text, language=language, provider=self.name)


def get_stt() -> SpeechToText:
    s = get_settings()
    if s.stt_enabled:
        return WhisperCompatibleSTT(s.stt_base_url, s.stt_api_key, s.stt_model)
    return DisabledSTT()
