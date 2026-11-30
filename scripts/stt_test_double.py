"""TEST DOUBLE for a Whisper-compatible /v1/audio/transcriptions endpoint. NOT used by the app.

It exists so the end-to-end test can exercise the real upload path (browser MediaRecorder ->
FastAPI -> STT provider) without an API key. It does not perform speech recognition: it decodes
the uploaded audio with ffmpeg, measures how much of it is voiced, and only if real speech is
present returns the reference transcript for the requested language from REFERENCE_<LANG>.

Run: uvicorn --app-dir scripts stt_test_double:app --port 8090
"""

import os
import struct
import subprocess
import tempfile

from fastapi import FastAPI, File, Form, HTTPException, UploadFile

app = FastAPI(title="STT test double")
last: dict = {}


def analyse(audio: bytes) -> dict:
    with tempfile.NamedTemporaryFile(suffix=".bin") as f:
        f.write(audio)
        f.flush()
        pcm = subprocess.run(
            ["ffmpeg", "-v", "error", "-i", f.name, "-ac", "1", "-ar", "16000", "-f", "s16le", "-"],
            capture_output=True, check=True,
        ).stdout
    samples = struct.unpack(f"<{len(pcm) // 2}h", pcm)
    frame = 320  # 20 ms
    voiced = 0
    for i in range(0, len(samples) - frame, frame):
        chunk = samples[i : i + frame]
        rms = (sum(s * s for s in chunk) / frame) ** 0.5
        voiced += rms > 500
    return {"bytes": len(audio), "duration_s": round(len(samples) / 16000, 2), "voiced_s": round(voiced * 0.02, 2)}


@app.post("/v1/audio/transcriptions")
async def transcriptions(file: UploadFile = File(...), model: str = Form(...), language: str = Form("en")):
    audio = await file.read()
    try:
        info = analyse(audio)
    except subprocess.CalledProcessError as exc:
        raise HTTPException(400, "Could not decode audio") from exc
    last.clear()
    last.update(info, filename=file.filename, content_type=file.content_type, language=language, model=model)
    if info["voiced_s"] < 1.0:
        return {"text": ""}  # no speech -> the app must report a transcription failure
    return {"text": os.environ.get(f"REFERENCE_{language.upper()}", "")}


@app.get("/_last")
def last_request() -> dict:
    return last
