<p align="center">
  <img src="frontend/public/assets/vaanialert-logo.png" alt="VaaniAlert" width="420" />
</p>

<p align="center"><strong>Voice-First Hazard Companion</strong> — report local hazards by speaking, and hear clear safety guidance back in Telugu, Hindi, Marathi or English.</p>

---

VaaniAlert helps farmers, commuters, daily-wage workers and rural residents report flooded roads, overflowing streams, fallen power lines, landslides and other local hazards **without typing**. It turns the report into structured data, checks it against nearby community reports, scores the risk with an explainable engine, and speaks back short, practical next steps in the user's language.

```
Speak → Transcribe → Understand → Verify → Assess risk → Respond with voice
```

## Features

| Area | What works |
|---|---|
| **Voice reporting** | Real microphone recording (MediaRecorder) with live waveform, timer, stop/cancel, playback before submitting. Handles denied/unsupported microphones. |
| **Speech-to-text** | Provider abstraction: live browser transcription (Web Speech API), server Whisper-compatible transcription when a key is configured, typed input, and a clearly labelled **"Demo Mode — Sample transcription"**. A sample is never presented as the user's speech. |
| **Hazard extraction** | Deterministic multilingual rules (en/te/hi/mr) that always work, plus an optional Claude provider (structured output validated with Pydantic, falls back to rules on any error or refusal). |
| **Risk engine** | Transparent, deterministic score (base hazard + severity + corroboration + rainfall + proximity − age) → LOW / MODERATE / HIGH / CRITICAL, with every factor shown in the UI. |
| **Verification** | Nearby similar reports within 1 km / 6 h → *single report*, *community corroborated*, or *community hotspot* (3+ reports within 1 km / 3 h). Never labelled as officially verified. |
| **Voice response** | Reviewed safety templates in 4 languages, spoken automatically on the result screen with the device's SpeechSynthesis voice. If the device has no voice for the language, the server speaks it: an OpenAI-compatible TTS when a key is set, otherwise **offline espeak-ng** (no key, robotic but real Telugu/Hindi/Marathi/English, labelled as such). With neither, the app shows text and offers English audio. |
| **Provenance** | Every result has a *How this result was made* card: transcript source (browser / speech service = Live, typed = You, demo sample = Simulated), analysis (Claude AI with model name / rule engine in demo mode / rule engine because AI failed), supporting reports split into real vs demo, and rainfall marked simulated. Confidence is only called "AI" when AI actually ran. The same provenance is stored with each report in SQLite. |
| **Screens** | Splash, language selection, onboarding, home, recording, review, processing, result, safety question answer, nearby risks (Leaflet + OpenStreetMap map and list), live alerts (near you / region), my reports, report detail, safety tips, profile/settings. |
| **Honesty about data** | Rainfall and seeded reports/alerts are marked **"Simulated data for prototype demonstration"** wherever they influence a result. |

## Quick start

Requirements: Python 3.11+, Node 20+.

```bash
# 1. Backend (http://127.0.0.1:8000, docs at /docs)
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt
uvicorn app.main:app --reload --port 8000
```

```bash
# 2. Frontend (http://localhost:5173, proxies /api to the backend)
cd frontend
npm install
npm run dev
```

Open <http://localhost:5173> in Chrome or Edge. **No API keys are needed**: the app starts in demo mode.

> Browsers only allow the microphone on `https://` or `localhost`. To demo on a phone, serve over HTTPS (for example a tunnel such as `cloudflared` or `ngrok` to port 5173 or 8000).

### Docker (single container, port 8000)

```bash
docker compose up --build
# open http://localhost:8000
```

The image builds the React app and serves it from FastAPI. SQLite data lives in the `vaanialert-data` volume.

## Configuration

Copy `backend/.env.example` to `backend/.env`. Every setting is optional; keys stay on the server and are never sent to the browser.

| Variable | Default | Purpose |
|---|---|---|
| `AI_PROVIDER` | `rules` | `anthropic` enables Claude extraction (needs `ANTHROPIC_API_KEY`). |
| `ANTHROPIC_MODEL` | `claude-opus-5-5` | Model used for structured hazard extraction. |
| `STT_PROVIDER` / `STT_API_KEY` | `none` | `whisper` + key enables server transcription via an OpenAI-compatible `/audio/transcriptions` endpoint (`STT_BASE_URL`, `STT_MODEL`). |
| `TTS_PROVIDER` / `TTS_API_KEY` | `auto` | Server speech, used only when the device lacks a voice. `auto`: OpenAI-compatible `/audio/speech` if `TTS_API_KEY` is set, else offline `espeak-ng` if installed (`apt install espeak-ng`; included in the Docker image). `espeak` or `none` to force. |
| `DEMO_LAT` / `DEMO_LON` | Lakshmipuram, Nalgonda | Demo location used unless the user switches to device location. |
| `SEED_DEMO_DATA` | `true` | Re-creates seeded demo reports/alerts with fresh timestamps on each start. |
| `DATABASE_URL` | `sqlite:///./vaanialert.db` | SQLAlchemy URL. |
| `APP_ENV` | `development` (`production` in Docker) | In `production` the destructive `POST /api/demo/reset` is disabled unless `ADMIN_TOKEN` is set. |
| `ADMIN_TOKEN` | empty | If set, demo reset requires the header `X-Admin-Token: <token>` (and the Profile reset button is hidden). |
| `RATE_LIMIT_PER_MINUTE` | `30` | Per-client-IP limit on report, transcription, speech and reset requests (`0` disables). |
| `CORS_ORIGINS` | `http://localhost:5173,…` | Allowed browser origins. |

## Demo mode

With no keys configured:

- **Transcription:** Chrome/Edge transcribe live with the Web Speech API (Chrome sends audio to its own speech service). If that is unavailable or hears nothing, the user can type, or tap **Use demo sample**. The sample is labelled *"Demo Mode — Sample transcription — this text did not come from your recording"* on the review screen, the result, and in the database (`transcript_source = demo_sample`).
- **Analysis:** deterministic rules engine (`analysis_provider = rules`), shown as *Rule-based engine (demo mode — no AI key)*. With `AI_PROVIDER=anthropic`, Claude extracts the hazard; if that call fails or is refused, the result says *Rule-based engine — AI was unavailable* (`rules_fallback`). AI results are never simulated.
- **Voice:** device voice if available, otherwise offline espeak-ng, labelled *Offline synthesized voice — may sound robotic*.
- **Data:** 8 seeded community reports and 3 simulated advisories around the demo village, refreshed on every start. Reset any time from **Profile → Reset demo data** (also removes reports submitted during a demo).

## 3-minute demo script

| # | Action | What to point out |
|---|---|---|
| 1 | Open the app | Splash with logo and tagline |
| 2 | Choose **తెలుగు** → Continue → 3 onboarding slides | Whole UI switches to Telugu |
| 3 | Home → tap the big **ఇప్పుడు మాట్లాడండి (Speak Now)** | Current local risk card, alerts badge |
| 4 | Speak: *"గ్రామ రోడ్డు దగ్గర కల్వర్టు మీదుగా వాగు నీరు ప్రవహిస్తోంది. వాహనాలు ఆగిపోయాయి."* → **Stop** | Live waveform, timer, live transcript |
| 5 | Review: play back the recording, check the transcript (or **Use demo sample**, clearly labelled) | Honest transcript source label |
| 6 | **Analyze & Submit** | Processing steps: transcribe → extract → verify → respond |
| 7 | Result: **Stream Overflow Risk – HIGH**, Village Culvert Road, 0.8 km | Community hotspot: 3 nearby reports, confidence bar, "why this level" factors |
| 8 | Telugu voice response plays (or **Listen**); switch voice language chips | Fallback message if the device has no Telugu voice |
| 9 | **View on map** → Nearby Risks | Map pins + list; power line damage CRITICAL in East Hamlet |
| 10 | Alerts → Near you / Region; My Reports | Saved report with transcript, risk and status |

The seeded scenario is deterministic: the culvert report always scores **HIGH (79/100)** with 3 corroborating reports, independent of any external API. For an English run, say *"The stream has crossed the culvert near the village road. Traffic is stuck."*

Try a question too: *"కల్వర్టు రోడ్డుకు వెళ్ళవచ్చా?"* ("Can I go to the culvert road?") → VaaniAlert answers with the nearest risk instead of filing a report.

## API

Interactive docs: <http://127.0.0.1:8000/docs>.

| Method | Path | Description |
|---|---|---|
| GET | `/api/health` | Liveness check |
| GET | `/api/config` | Which providers are active, demo location, languages |
| POST | `/api/reports/transcribe` | Multipart `audio` + `language` → `{text, provider}`. `503` if no server STT is configured |
| POST | `/api/reports/analyze` | Transcript → full analysis (extraction, verification, risk, localized response). Does not save |
| POST | `/api/reports` | Analyze **and save** a report (`201`). Safety questions return `200` with `saved: false` |
| GET | `/api/reports` | This device's reports (`X-Client-Id` header). `include_demo=true` lists all |
| GET | `/api/reports/{id}` | One report with localized response and distance |
| POST | `/api/reports/{id}/resolve` | Mark your own report resolved |
| GET | `/api/nearby-risks` | Active reports near the user, sorted by distance |
| GET | `/api/alerts?scope=near\|region` | Simulated advisories + community alerts (HIGH+ or hotspots) |
| POST | `/api/tts` | `{text, language}` → audio (`audio/wav` from espeak-ng or `audio/mpeg` from an OpenAI-compatible service). `503` if none is available |
| POST | `/api/demo/reset` | Restore the seeded demo scenario |

Location parameters on the read endpoints: `location_mode=demo|device` plus `lat`/`lon`.

Example:

```bash
curl -s localhost:8000/api/reports/analyze -H 'Content-Type: application/json' \
  -d '{"transcript":"The stream has crossed the culvert near the village road. Traffic is stuck.","language":"en"}'
```

```json
{
  "intent": "report",
  "hazard_type": "stream_overflow",
  "hazard_detail": "culvert_overtopped",
  "severity": "high",
  "location_text": "Village Road",
  "location_key": "village_culvert_road",
  "distance_km": 0.8,
  "confidence": 0.95,
  "verification_status": "verified_hotspot",
  "corroboration_count": 3,
  "risk_level": "HIGH",
  "risk_score": 79,
  "risk_factors": [{"label": "Water flowing over a culvert", "points": 62}, "…"],
  "recommended_actions": ["Avoid crossing the flooded culvert or road now.", "…"],
  "localized": {"te": {"spoken": "గ్రామ కల్వర్టు రోడ్డు దగ్గర వాగు పొంగడం ప్రమాదం ఎక్కువగా ఉంది. …"}, "…": {}},
  "uses_simulated_data": true,
  "data_notice": "Rainfall and seeded community reports are simulated data for prototype demonstration."
}
```

## Risk engine

| Hazard detail | Base | Level alone |
|---|---|---|
| Waterlogging | 35 | MODERATE |
| Flooded road / stream overflow / water over culvert | 60–62 | HIGH |
| Dangerous fast-flowing water | 85 | CRITICAL |
| Damaged electrical wire / fallen pole | 65 / 70 | HIGH |
| Live wire lying in water | 92 | CRITICAL |
| Road blocked / fallen tree | 38–42 | MODERATE |
| Landslide | 72 | HIGH |
| Collapsed bridge or culvert | 88 | CRITICAL |

Adjustments: speaker stresses severity ±8, people at risk +15, corroborating reports +3 each (max +9), heavy rain +5 (simulated feed), within 1 km of the user +3, report age −4 / −10. Thresholds: ≥80 CRITICAL, ≥55 HIGH, ≥30 MODERATE.

Recommended actions come from a fixed, reviewed playbook per hazard rather than free-form AI text, so the safety guidance stays consistent in every language.

## Project structure

```
VaaniAlert/
├── backend/
│   ├── app/
│   │   ├── api/routes.py            REST endpoints
│   │   ├── core/config.py           settings (.env)
│   │   ├── database/                engine/session, demo seed
│   │   ├── models/report.py         Report, Alert (SQLAlchemy)
│   │   ├── schemas/api.py           Pydantic request/response models
│   │   ├── services/
│   │   │   ├── transcription.py     STT providers (Whisper-compatible / disabled)
│   │   │   ├── hazard_analysis.py   rules + Claude extractors
│   │   │   ├── risk_engine.py       deterministic scoring + action playbook
│   │   │   ├── verification.py      corroboration / hotspot logic
│   │   │   ├── tts.py               server TTS provider
│   │   │   ├── i18n.py              4-language safety vocabulary & templates
│   │   │   ├── pipeline.py          end-to-end analysis
│   │   │   ├── geo.py, weather.py   gazetteer, distance, simulated rainfall
│   │   └── main.py
│   ├── tests/                       pytest (engine + API)
│   ├── requirements.txt / requirements-dev.txt
│   └── .env.example
├── frontend/
│   ├── public/assets/vaanialert-logo.png   (replace to rebrand; no code changes needed)
│   └── src/
│       ├── components/  features/{voice,reports,alerts,risks}/  pages/
│       ├── services/ (api, stt, tts)  hooks/ (useApp, useRecorder)
│       ├── localization/ (strings, safety tips)  types/  utils/
│       └── App.tsx, main.tsx
├── scripts/e2e-demo.cjs             Playwright run of the demo flow (fake mic)
├── Dockerfile, docker-compose.yml
└── README.md
```

## Testing

```bash
cd backend && pytest -q                     # 70 tests: engine, extraction (en/te/hi/mr), API, providers (mocked), TTS, security
cd frontend && npm run build                # type-check + production build
node scripts/e2e-demo.cjs                   # UI walkthrough in headless Chromium (servers running)
AUDIO_DIR=./audio node scripts/e2e-verify.cjs   # routes, every button, languages, responsive, states, core flow, failure scenarios
```

**Core voice flow with real speech audio** (`scripts/e2e-core-flow.cjs`): spoken Telugu and English reports (e.g. generated with `espeak-ng`) are fed into Chromium's microphone, recorded by MediaRecorder, uploaded, transcribed, analysed, verified, scored, saved and spoken back — 48 checks, including provenance labels and a silent recording that must fail honestly.

```bash
# spoken test audio
echo "గ్రామ రోడ్డు దగ్గర కల్వర్టు మీదుగా వాగు నీరు ప్రవహిస్తోంది. వాహనాలు ఆగిపోయాయి." | espeak-ng -v te --stdin -w te.wav
# optional: server-STT path against the test double (no key needed)
REFERENCE_TE="…" REFERENCE_EN="…" uvicorn --app-dir scripts stt_test_double:app --port 8090
STT_PROVIDER=whisper STT_BASE_URL=http://127.0.0.1:8090/v1 STT_API_KEY=test uvicorn app.main:app --port 8002
AUDIO_DIR=./audio STT_URL=http://localhost:8002 STT_DOUBLE_URL=http://localhost:8090 node scripts/e2e-core-flow.cjs
```

`scripts/stt_test_double.py` is test infrastructure only: it does **not** recognise speech. It decodes the uploaded recording, checks that real voiced audio arrived, and only then returns the reference text, so the upload path can be verified without an API key. Real transcription requires a Whisper-compatible key (or Chrome's built-in speech recognition).

## Security and privacy

- API keys live only in the backend environment (`backend/.env` locally, the platform's secret settings in production). The browser never sees them; the frontend bundle contains no keys.
- `.env`, SQLite files (`*.db`, `*.sqlite`, journals/WAL), `.venv`, `node_modules` and `dist` are git-ignored.
- No accounts and no personal data: a report stores the transcript, hazard analysis, a random per-device ID (never returned by the API) and the hazard location. When device location is used, coordinates are rounded to ~110 m.
- *My Reports* returns only the caller's own reports; only the creator can mark a report resolved.
- CORS is limited to `CORS_ORIGINS`; security headers (`nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy: microphone=(self)`) are set on every response; unexpected errors return a generic message.
- Costly endpoints are rate-limited per IP. Demo reset is disabled in production unless an admin token is configured:

```bash
curl -X POST https://<your-host>/api/demo/reset -H "X-Admin-Token: $ADMIN_TOKEN"
```

## Limitations and safety

- VaaniAlert provides community-based hazard awareness. Information may be incomplete or delayed. Always follow official emergency instructions and avoid entering dangerous areas. In danger, call **112**.
- Rainfall data and seeded reports are simulated for the prototype. No live government or weather feed is connected yet.
- The rule-based extractor covers common phrasings; unusual wording is classified as *Local Hazard* with low confidence and can be corrected by editing the transcript.
- Telugu/Hindi/Marathi voice output depends on voices installed on the device (Android Chrome usually has them; many desktops do not). The app shows text when no voice is available.
- Reports are anonymous and tied to a random per-device ID; there are no user accounts.
