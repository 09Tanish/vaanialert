"""Text-to-speech provider abstraction (server side).

The browser's SpeechSynthesis is the primary voice output. When a device has no voice for the
chosen language, the client can request audio from this server provider if one is configured.
"""

from __future__ import annotations

import asyncio
from typing import Protocol

import httpx

from app.core.config import get_settings


class TTSUnavailable(Exception):
    pass


class TTSFailed(Exception):
    pass


class TextToSpeech(Protocol):
    name: str
    available: bool

    async def synthesize(self, text: str, language: str) -> tuple[bytes, str]: ...


class DisabledTTS:
    name = "none"
    available = False

    async def synthesize(self, text: str, language: str) -> tuple[bytes, str]:
        raise TTSUnavailable("Server text-to-speech is not configured.")


class OpenAICompatibleTTS:
    name = "openai"
    available = True

    def __init__(self, base_url: str, api_key: str, model: str, voice: str):
        self._url = base_url.rstrip("/") + "/audio/speech"
        self._key, self._model, self._voice = api_key, model, voice

    async def synthesize(self, text: str, language: str) -> tuple[bytes, str]:
        payload = {"model": self._model, "voice": self._voice, "input": text, "response_format": "mp3"}
        try:
            async with httpx.AsyncClient(timeout=60) as client:
                resp = await client.post(self._url, headers={"Authorization": f"Bearer {self._key}"}, json=payload)
        except httpx.HTTPError as exc:
            raise TTSFailed(f"Could not reach the speech service ({type(exc).__name__}).") from exc
        if resp.status_code >= 400:
            raise TTSFailed(f"Speech service error ({resp.status_code}).")
        return resp.content, "audio/mpeg"


class EspeakTTS:
    """Offline, key-free synthesis with espeak-ng. Robotic but real speech, including Telugu,
    for devices that have no voice installed for the chosen language."""

    name = "espeak"
    available = True
    VOICES = {"en": "en-us", "te": "te", "hi": "hi", "mr": "mr"}

    async def synthesize(self, text: str, language: str) -> tuple[bytes, str]:
        try:
            proc = await asyncio.create_subprocess_exec(
                "espeak-ng", "-v", self.VOICES.get(language, "en-us"), "-s", "135", "--stdout",
                stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE,
            )
            # Text goes through stdin, never the command line.
            out, err = await asyncio.wait_for(proc.communicate(text.encode("utf-8")), timeout=20)
        except (OSError, asyncio.TimeoutError) as exc:
            raise TTSFailed(f"Offline speech synthesis failed ({type(exc).__name__}).") from exc
        if proc.returncode != 0 or not out:
            raise TTSFailed("Offline speech synthesis produced no audio.")
        return out, "audio/wav"


def get_tts() -> TextToSpeech:
    s = get_settings()
    provider = s.resolved_tts_provider
    if provider == "openai":
        return OpenAICompatibleTTS(s.tts_base_url, s.tts_api_key, s.tts_model, s.tts_voice)
    if provider == "espeak":
        return EspeakTTS()
    return DisabledTTS()
