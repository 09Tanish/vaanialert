# VaaniAlert — Verification Report

**Date:** 2026-11-30  
**Code verified:** branch `verification-hardening` of https://github.com/09Tanish/vaanialert (starting point: `7614489` on `main`)  
**Environment:** Linux container, Python 3.13.18, Node 22.23.5, Vite 8.4.0, headless Chromium (Playwright), eSpeak NG 1.51.  
**Keys configured:** none — every run used demo mode (rule-based analysis, no server speech-to-text key, offline espeak voice). Real Claude / Whisper / OpenAI calls were **not** made; see *Limitations*.

Every PASS/FAIL below comes from a test that was actually executed; the appendix is generated from the raw result files (`pytest -v`, `scripts/e2e-verify.cjs`, `scripts/e2e-core-flow.cjs`).

## Summary

| Area | Checks | Result |
|---|---|---|
| Backend install (`pip install -r requirements-dev.txt` in a fresh venv) | 1 | PASS |
| Backend tests (`pytest`) | 70 | **70 PASS** |
| Live API endpoints (curl against running server) | 15 | **15 PASS** |
| Production-mode protections (live server, `APP_ENV=production`) | 10 | **10 PASS** |
| Frontend install (`npm install`), type-check, production build | 3 | PASS |
| Frontend lint (`npm run lint`, oxlint) | 1 | PASS — 0 errors, 10 warnings |
| Browser suite: routes, every button, languages, responsive, states, core flow, scenarios | 146 | **146 PASS** |
| Server speech-to-text path with recorded speech (test double) | 31 | **31 PASS** |
| Security scans (git history, ignores, bundle, logs) | 6 | PASS (after fixes) |

## Bugs found and fixed

| # | Severity | Bug | Fix | Verified by |
|---|---|---|---|---|
| 1 | **Critical (security)** | `POST /api/demo/reset` was unauthenticated and deletes every real report — any visitor of a public deployment could wipe all data. | Locked when `APP_ENV=production` (default in Docker); with `ADMIN_TOKEN` set it requires `X-Admin-Token` (constant-time compare). Profile hides the button when disabled. | `test_demo_reset_locked_in_production`; live server: no token 403, wrong token 403, right token 200 |
| 2 | **High (privacy)** | `GET /api/reports` without `X-Client-Id` returned **all** users' reports and transcripts. | Always scoped to the caller; no client id → empty list. | `test_report_create_retrieve_and_scope` |
| 3 | High (privacy) | When browser storage was blocked, every such user shared the client id `anonymous` (could see/resolve each other's reports). | Random per-session id fallback. | type-check + code review; browser suite uses isolated ids |
| 4 | Medium | Reports created without a client id could be marked resolved by anyone; the UI showed "Mark as resolved" on other people's reports. | Only the creator can resolve; API returns `is_mine`; button shown only to the owner. | `test_resolve_requires_owner`; core flow step 14 |
| 5 | Medium (privacy) | Exact device GPS of reporters was stored and shown to every visitor. | Device coordinates rounded to 3 decimals (~110 m) before storage. | `test_device_location_is_coarsened` |
| 6 | Medium (abuse) | No rate limiting on report/AI/speech endpoints (speech spawns a process per request). | Per-IP sliding-window limit (`RATE_LIMIT_PER_MINUTE`, default 60), `429` + `Retry-After`; Docker trusts proxy headers for the real IP. UI shows a readable message. | `test_rate_limit`; live server 200,200,429…; UI scenario "API 429" |
| 7 | Low (hardening) | No security headers. | `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy: microphone=(self)` on every response. | `test_security_headers_and_cors`; live `curl -D -` |
| 8 | **High (safety)** | A report of water over a culvert *with people trapped* scored 77 = HIGH, and did not advise calling 112. | People-at-risk weight 15 → 20 (→ CRITICAL); "Call 112" becomes the first action whenever people are at risk. | `test_modifiers_and_clamping`, `test_people_at_risk_end_to_end` |
| 9 | Medium (UX) | Back on a page opened from a link (e.g. shared report) left the app to a blank tab (`window.history.length` counts pre-app pages). Same flaw on the language screen. | Use React Router's in-app history index; fall back to Home. | Playwright: 6 Back/Continue paths stay in-app; audit now fails any click that leaves the app |
| 10 | Low (accessibility) | 404 page had no `<h1>` (no page title for screen readers). | Heading added. | Routes check `GET /does-not-exist` |
| 11 | Low (UX) | Tapping the active bottom-nav tab did nothing. | Re-tapping scrolls to top (native-app behaviour). | Button audit "active tab: scrolled back to top" |
| 12 | Low (repo hygiene) | `.gitignore` did not cover SQLite journals/WAL (`*.sqlite`, `*-wal`, `*-shm`) or key files. | Added. | `git check-ignore` |
| 13 | Low (ops) | Rate limit of 30/min would throttle many users behind one shared IP (event Wi-Fi, carrier NAT). | Default raised to 60/min, documented. | config + README |

Issues found in the **test scripts** (not the app) and fixed: WAV duration parsing (ffmpeg LIST chunk), recognizer stub only replaced the prefixed `webkitSpeechRecognition` (Chromium exposes the standard name), several checks read content before it loaded, and the button audit counted "navigated to blank" as a pass.

## Phase 1 — Backend

| Check | Result | Actual |
|---|---|---|
| Install per README (`python -m venv .venv && pip install -r requirements-dev.txt`) | PASS | fresh venv, exit 0 |
| All pytest tests | PASS | 70 passed (25 before this verification) |
| API endpoints (live) | PASS | 12 routes in OpenAPI; all called: health 200, config 200, transcribe 503 (no STT key, by design), analyze 200, create 201, list 200, get 200, resolve 200, nearby 200, alerts 200, tts 200 `audio/wav`, reset 200 (dev); 404 for missing report; 422 for invalid language; `/docs` 200 |
| Health endpoint | PASS | `{"status":"ok","time":…}` |
| Demo data initialization | PASS | 8 seeded reports + 3 simulated advisories; idempotent across resets; timestamps refreshed |
| Report creation and retrieval | PASS | create 201 → get by id → listed only for its owner |
| Hazard extraction en/te/hi/mr | PASS | 17 sentences across 4 languages (type + location), 4 question sentences, unknown text → low-confidence "other" |
| Risk engine levels and scoring | PASS | exact thresholds 29/30/54/55/79/80; score = sum of factors for every hazard; documented example 62+9+5+3 = 79 HIGH; clamping 0–100 |
| Corroboration / verification | PASS | radius 1 km, window 6 h, incompatible hazards ignored, stuck traffic supports water, hotspot at 3, real vs demo counts |
| TTS fallback | PASS | auto → OpenAI-compatible if key, else espeak, else none (503); espeak failure → 502 without internal paths; validation 422 |
| Missing API keys | PASS | `AI_PROVIDER=anthropic` without key → rules; `whisper` without key → disabled (503); config reports demo mode; config never returns key values |
| Provider failures | PASS | Claude connection error / bad JSON / refusal → rule engine, labelled `rules_fallback`; Whisper 500 / empty text → error |

## Phase 2 — Frontend

| Check | Result | Actual |
|---|---|---|
| `npm install` | PASS | exit 0 |
| Production build (`tsc -b && vite build`) | PASS | 0 TypeScript errors |
| Lint (`npm run lint`) | PASS | 0 errors, 10 warnings (React "setState in effect" / fast-refresh style hints; not defects) |
| Routes and navigation | PASS (14/14) | see appendix B |
| Every visible button | PASS (86/86) — 74 buttons/links, no dead buttons | see appendix C |
| Language selection | PASS (4/4) | te / hi / mr / en switch UI text, `<html lang>`, persist across reload |
| Responsive layout | PASS (6/6) | 320, 360, 390, 768, 1280, 1920 px: no horizontal overflow, tap targets ≥ 36 px |
| Loading / empty / error states | PASS (9/9) | spinners while pending; empty My Reports / Nearby / Alerts; network error + Retry recovery on 4 screens |

## Phase 3 — End-to-end

| Check | Result | Actual |
|---|---|---|
| Core flow (launch → Telugu → record real Telugu speech → honest no-transcription message → labelled demo sample → submit → extraction → corroboration → HIGH 79 → Telugu voice (offline) → saved → My Reports) | PASS (15/15) | see appendix B, 15 numbered steps |
| Server speech-to-text with recorded Telugu and English speech | PASS (31/31) | recording uploaded (Opus/WebM, ~10 s, 5.6 s voiced), transcript labelled "speech service", HIGH, voice response |
| Safety-question intent | PASS | spoken answer about nearest risk; nothing saved |
| Microphone permission denied | PASS | explanation + Try again + Type instead |
| Browser cannot record (no MediaRecorder) | PASS | unsupported message |
| Browser speech recognition unavailable | PASS | "not available" message, empty transcript, no server call |
| Browser speech recognition error | PASS | specific "could not transcribe Telugu here" message |
| Browser speech recognition result | PASS | live transcript + "Transcribed by your browser" (recognizer stubbed) |
| Empty / silent recording | PASS | no transcript invented; submit blocked; server STT path → "Could not transcribe" |
| Network / API failure | PASS | message shown, transcript kept, retry succeeds; 500 and 429 readable |
| No AI key / no STT key | PASS | rule engine labelled; no server transcription attempted |
| Offline TTS fallback | PASS | result auto-play, Profile test voice, Safety Tips listen → `audio/wav` |
| Reset demo data | PASS | Profile reset → My Reports empty, 8 demo reports restored |

## Phase 4 — Security

| Check | Result | Actual |
|---|---|---|
| No API keys or secrets in GitHub | PASS | regex scan of every file in every commit (Anthropic/OpenAI/GitHub/AWS/Google/Slack keys, private keys, `*_KEY=`/`TOKEN=` values): none |
| `.env` files ignored | PASS | `.env`, `.env.local`, `.env.production` ignored; `.env.example` tracked with empty values |
| Keys only on the server | PASS | built frontend bundle contains no key names or values; only `VITE_API_BASE_URL` is read by the frontend; `/api/config` never returns keys (tested with dummy keys) |
| CORS | PASS | allowed origin gets `Access-Control-Allow-Origin`; foreign origin gets none (test + live) |
| Error messages don't expose secrets | PASS | forced exception containing a path, password and key → generic 500; espeak failure hides paths; server log contains no keys/tokens |
| Database files excluded | PASS | no `*.db`/`*.sqlite` ever committed; journals/WAL now ignored |
| Minimal personal data | PASS (after fixes 2, 3, 5) | stored: transcript, analysis, random device id (never returned), rounded location; no names, phones, emails, IPs or user agents |
| Demo reset / rate limit / headers in production mode | PASS | live server checks listed under fixes 1, 6, 7 |

## Remaining limitations (not verified or not fixed)

1. **Real AI and speech services were not called** — no API keys in this environment. Claude extraction, Whisper transcription and OpenAI-compatible TTS are verified only with mocked clients (`tests/test_providers.py`) and, for speech-to-text, a test double that checks real audio arrived but does not recognise speech. Run one real request per provider before the demo.
2. **Chrome's built-in Telugu speech recognition** cannot run in headless Chromium; its code path was exercised with a stubbed recognizer. Test once on the presenting device.
3. **Device voices**: headless Chromium has none, so the on-device `SpeechSynthesis` path for Telugu was not exercised; the offline espeak fallback was. espeak sounds robotic.
4. **Map tiles** (OpenStreetMap) are blocked in this sandbox; markers, list and selection were tested, tile imagery was not.
5. **Docker image was not built** (no Docker daemon here). The single-port mode the image runs was tested directly with uvicorn.
6. **Rate limiting is in-memory per process** — it resets on restart and is not shared across multiple workers/instances.
7. **SQLite on one instance**: fine for a demo; use a persistent volume (the Docker image uses `/data`) and back it up; not suitable for horizontal scaling.
8. **No Content-Security-Policy header** (the app loads Google Fonts and OSM tiles; a CSP should list them).
9. **Transcripts are kept indefinitely** and may contain whatever the user said; there is no delete endpoint (only "resolved").
10. **Rainfall is simulated**; the rule-based extractor covers common phrasings only.
11. Lint reports 10 style warnings (no errors).

## Appendix — every executed check

### A. Backend pytest (`pytest -v`)

| # | Test | Result |
|---|---|---|
| 1 | `test_api.py::test_health_and_config` | PASS |
| 2 | `test_api.py::test_demo_scenario_is_high_and_corroborated` | PASS |
| 3 | `test_api.py::test_question_is_not_saved` | PASS |
| 4 | `test_api.py::test_validation_and_errors` | PASS |
| 5 | `test_api.py::test_alerts_and_nearby` | PASS |
| 6 | `test_engine.py::test_levels` | PASS |
| 7 | `test_engine.py::test_risk_rules_from_spec` | PASS |
| 8 | `test_engine.py::test_risk_is_deterministic_and_explained` | PASS |
| 9 | `test_engine.py::test_extract_english` | PASS |
| 10 | `test_engine.py::test_extract_telugu` | PASS |
| 11 | `test_engine.py::test_extract_hindi_marathi` | PASS |
| 12 | `test_engine.py::test_question_intent` | PASS |
| 13 | `test_providers.py::test_claude_structured_output_is_used` | PASS |
| 14 | `test_providers.py::test_schema_rejects_out_of_range_values` | PASS |
| 15 | `test_providers.py::test_claude_errors_fall_back_to_rules[<lambda>0]` | PASS |
| 16 | `test_providers.py::test_claude_errors_fall_back_to_rules[<lambda>1]` | PASS |
| 17 | `test_providers.py::test_claude_refusal_falls_back_to_rules` | PASS |
| 18 | `test_providers.py::test_ai_provenance_is_reported_and_saved` | PASS |
| 19 | `test_providers.py::test_rules_provenance_and_live_corroboration` | PASS |
| 20 | `test_providers.py::test_whisper_compatible_request` | PASS |
| 21 | `test_providers.py::test_whisper_failures[resp0]` | PASS |
| 22 | `test_providers.py::test_whisper_failures[resp1]` | PASS |
| 23 | `test_providers.py::test_transcribe_endpoint_with_provider` | PASS |
| 24 | `test_providers.py::test_offline_tts[te-\u0c15\u0c32\u0c4d\u0c35\u0c30\u0c4d\u0c1f\u0c41\u0c28\u0c41 \u0c26\u0c3e\u0c1f\u0c35\u0c26\u0c4d\u0c26\u0c41.]` | PASS |
| 25 | `test_providers.py::test_offline_tts[en-Avoid crossing the culvert.]` | PASS |
| 26 | `test_verification.py::test_health` | PASS |
| 27 | `test_verification.py::test_config_exposes_no_secrets` | PASS |
| 28 | `test_verification.py::test_demo_seed_is_complete_and_idempotent` | PASS |
| 29 | `test_verification.py::test_report_create_retrieve_and_scope` | PASS |
| 30 | `test_verification.py::test_resolve_requires_owner` | PASS |
| 31 | `test_verification.py::test_people_at_risk_end_to_end` | PASS |
| 32 | `test_verification.py::test_device_location_is_coarsened` | PASS |
| 33 | `test_verification.py::test_extraction_multilingual[en-The stream has crossed the culvert near the village road. Traffic is stuck.-culvert_overtopped-village_culvert_road]` | PASS |
| 34 | `test_verification.py::test_extraction_multilingual[en-A live wire has fallen into the flood water-wire_in_water-None]` | PASS |
| 35 | `test_verification.py::test_extraction_multilingual[en-Heavy rain since morning-heavy_rain-None]` | PASS |
| 36 | `test_verification.py::test_extraction_multilingual[en-Landslide on the hill road, rocks everywhere-landslide-ghat_road]` | PASS |
| 37 | `test_verification.py::test_extraction_multilingual[en-Cracks on the river bridge, it looks damaged-damaged_structure-river_bridge]` | PASS |
| 38 | `test_verification.py::test_extraction_multilingual[te-\u0c28\u0c3e \u0c17\u0c4d\u0c30\u0c3e\u0c2e\u0c02 \u0c26\u0c17\u0c4d\u0c17\u0c30 \u0c30\u0c4b\u0c21\u0c4d\u0c21\u0c41\u0c2a\u0c48 \u0c35\u0c30\u0c26 \u0c28\u0c40\u0c30\u0c41 \u0c28\u0c3f\u0c32\u0c3f\u0c1a\u0c3f\u0c2a\u0c4b\u0c2f\u0c3f\u0c02\u0c26\u0c3f.-flooded_road-main_village_road]` | PASS |
| 39 | `test_verification.py::test_extraction_multilingual[te-\u0c15\u0c32\u0c4d\u0c35\u0c30\u0c4d\u0c1f\u0c41 \u0c2e\u0c40\u0c26\u0c41\u0c17\u0c3e \u0c35\u0c3e\u0c17\u0c41 \u0c28\u0c40\u0c30\u0c41 \u0c2a\u0c4d\u0c30\u0c35\u0c39\u0c3f\u0c38\u0c4d\u0c24\u0c4b\u0c02\u0c26\u0c3f. \u0c35\u0c3e\u0c39\u0c28\u0c3e\u0c32\u0c41 \u0c06\u0c17\u0c3f\u0c2a\u0c4b\u0c2f\u0c3e\u0c2f\u0c3f.-culvert_overtopped-village_culvert_road]` | PASS |
| 40 | `test_verification.py::test_extraction_multilingual[te-\u0c2c\u0c21\u0c3f \u0c26\u0c17\u0c4d\u0c17\u0c30 \u0c1a\u0c46\u0c1f\u0c4d\u0c1f\u0c41 \u0c15\u0c42\u0c32\u0c3f \u0c2a\u0c21\u0c3f\u0c02\u0c26\u0c3f-fallen_tree-school_road]` | PASS |
| 41 | `test_verification.py::test_extraction_multilingual[te-\u0c24\u0c42\u0c30\u0c4d\u0c2a\u0c41 \u0c24\u0c02\u0c21\u0c3e\u0c32\u0c4b \u0c15\u0c30\u0c46\u0c02\u0c1f\u0c4d \u0c24\u0c40\u0c17 \u0c24\u0c46\u0c17\u0c3f \u0c28\u0c40\u0c1f\u0c3f\u0c32\u0c4b \u0c2a\u0c21\u0c3f\u0c02\u0c26\u0c3f-wire_in_water-east_hamlet]` | PASS |
| 42 | `test_verification.py::test_extraction_multilingual[hi-\u092a\u0941\u0932\u093f\u092f\u093e \u0915\u0947 \u090a\u092a\u0930 \u0938\u0947 \u092a\u093e\u0928\u0940 \u092c\u0939 \u0930\u0939\u093e \u0939\u0948, \u0917\u093e\u0921\u093c\u093f\u092f\u093e\u0901 \u092b\u0902\u0938\u0940 \u0939\u0948\u0902-culvert_overtopped-village_culvert_road]` | PASS |
| 43 | `test_verification.py::test_extraction_multilingual[hi-\u092c\u093f\u091c\u0932\u0940 \u0915\u093e \u0924\u093e\u0930 \u091f\u0942\u091f\u0915\u0930 \u092a\u093e\u0928\u0940 \u092e\u0947\u0902 \u0917\u093f\u0930\u093e \u0939\u0948-wire_in_water-None]` | PASS |
| 44 | `test_verification.py::test_extraction_multilingual[hi-\u092c\u093e\u091c\u093c\u093e\u0930 \u092e\u0947\u0902 \u091c\u0932\u092d\u0930\u093e\u0935 \u0939\u0948-waterlogging-market_area]` | PASS |
| 45 | `test_verification.py::test_extraction_multilingual[hi-\u092a\u0939\u093e\u0921\u093c\u0940 \u0938\u0921\u093c\u0915 \u092a\u0930 \u092d\u0942\u0938\u094d\u0916\u0932\u0928 \u0939\u0941\u0906 \u0939\u0948-landslide-ghat_road]` | PASS |
| 46 | `test_verification.py::test_extraction_multilingual[mr-\u092e\u094b\u0930\u0940\u0935\u0930\u0942\u0928 \u0913\u0922\u094d\u092f\u093e\u091a\u0947 \u092a\u093e\u0923\u0940 \u0935\u093e\u0939\u0924 \u0906\u0939\u0947-culvert_overtopped-village_culvert_road]` | PASS |
| 47 | `test_verification.py::test_extraction_multilingual[mr-\u0936\u093e\u0933\u0947\u091c\u0935\u0933 \u091d\u093e\u0921 \u092a\u0921\u0932\u0947 \u0906\u0939\u0947-fallen_tree-school_road]` | PASS |
| 48 | `test_verification.py::test_extraction_multilingual[mr-\u0918\u093e\u091f \u0930\u0938\u094d\u0924\u094d\u092f\u093e\u0935\u0930 \u0926\u0930\u0921 \u0915\u094b\u0938\u0933\u0932\u0940-landslide-ghat_road]` | PASS |
| 49 | `test_verification.py::test_extraction_multilingual[mr-\u092e\u0941\u0938\u0933\u0927\u093e\u0930 \u092a\u093e\u090a\u0938 \u0938\u0941\u0930\u0942 \u0906\u0939\u0947-heavy_rain-None]` | PASS |
| 50 | `test_verification.py::test_unknown_text_is_low_confidence_other` | PASS |
| 51 | `test_verification.py::test_question_intent_multilingual[en-Is it safe to go to the culvert road?]` | PASS |
| 52 | `test_verification.py::test_question_intent_multilingual[te-\u0c15\u0c32\u0c4d\u0c35\u0c30\u0c4d\u0c1f\u0c41 \u0c30\u0c4b\u0c21\u0c4d\u0c21\u0c41\u0c15\u0c41 \u0c35\u0c46\u0c33\u0c4d\u0c33\u0c35\u0c1a\u0c4d\u0c1a\u0c3e?]` | PASS |
| 53 | `test_verification.py::test_question_intent_multilingual[hi-\u0915\u094d\u092f\u093e \u092a\u0941\u0932\u093f\u092f\u093e \u0935\u093e\u0932\u0940 \u0938\u0921\u093c\u0915 \u0938\u0941\u0930\u0915\u094d\u0937\u093f\u0924 \u0939\u0948?]` | PASS |
| 54 | `test_verification.py::test_question_intent_multilingual[mr-\u092e\u094b\u0930\u0940\u091a\u093e \u0930\u0938\u094d\u0924\u093e \u0938\u0941\u0930\u0915\u094d\u0937\u093f\u0924 \u0906\u0939\u0947 \u0915\u093e?]` | PASS |
| 55 | `test_verification.py::test_level_thresholds_exact` | PASS |
| 56 | `test_verification.py::test_every_hazard_has_actions_and_valid_score` | PASS |
| 57 | `test_verification.py::test_score_breakdown_documented_example` | PASS |
| 58 | `test_verification.py::test_modifiers_and_clamping` | PASS |
| 59 | `test_verification.py::test_verification_rules` | PASS |
| 60 | `test_verification.py::test_missing_keys_select_safe_providers` | PASS |
| 61 | `test_verification.py::test_missing_keys_api_behaviour` | PASS |
| 62 | `test_verification.py::test_tts_auto_prefers_key_then_espeak` | PASS |
| 63 | `test_verification.py::test_tts_espeak_failure_returns_502_without_details` | PASS |
| 64 | `test_verification.py::test_tts_validation` | PASS |
| 65 | `test_verification.py::test_demo_reset_locked_in_production` | PASS |
| 66 | `test_verification.py::test_rate_limit` | PASS |
| 67 | `test_verification.py::test_security_headers_and_cors` | PASS |
| 68 | `test_verification.py::test_unhandled_errors_do_not_leak` | PASS |
| 69 | `test_verification.py::test_stored_fields_minimal` | PASS |
| 70 | `test_verification.py::test_settings_defaults_are_safe` | PASS |

### B. Browser suite (`scripts/e2e-verify.cjs`, final run)

| # | Section | Check | Result | Actual |
|---|---|---|---|---|
| 1 | Routes | GET / | PASS | heading "VaaniAlert" at / |
| 2 | Routes | GET /language | PASS | heading "మీ భాషను ఎంచుకోండి" at /language |
| 3 | Routes | GET /welcome | PASS | heading "మీ గొంతుతో ప్రమాదాలను తెలియజేయండి" at /welcome |
| 4 | Routes | GET /home | PASS | heading "నమస్తే! 👋" at /home |
| 5 | Routes | GET /report | PASS | heading "ప్రమాదాన్ని తెలియజేయండి" at /report |
| 6 | Routes | GET /report?mode=type | PASS | heading "మీ నివేదికను సరిచూడండి" at /report?mode=type |
| 7 | Routes | GET /map | PASS | heading "సమీప ప్రమాదాలు" at /map |
| 8 | Routes | GET /alerts | PASS | heading "తాజా హెచ్చరికలు" at /alerts |
| 9 | Routes | GET /reports | PASS | heading "నా నివేదికలు" at /reports |
| 10 | Routes | GET /reports/9 | PASS | heading "చెట్టు కూలడం" at /reports/9 |
| 11 | Routes | GET /tips | PASS | heading "భద్రతా సూచనలు" at /tips |
| 12 | Routes | GET /profile | PASS | heading "నా ప్రొఫైల్" at /profile |
| 13 | Routes | GET /answer | PASS | heading "నమస్తే! 👋" at /home |
| 14 | Routes | GET /does-not-exist | PASS | heading "పేజీ కనబడలేదు" at /does-not-exist |
| 15 | Buttons | /home › తాజా హెచ్చరికలు | PASS | navigated to /alerts |
| 16 | Buttons | /home › ఇప్పుడు మాట్లాడండిప్రమాదాన్ని తెలియజేయండ | PASS | navigated to /report |
| 17 | Buttons | /home › టైప్ చేయండి | PASS | navigated to /report?mode=type |
| 18 | Buttons | /home › ప్రస్తుత స్థానిక ప్రమాదంతెగిన విద్యుత్ త | PASS | navigated to /map |
| 19 | Buttons | /home › తాజా హెచ్చరికలు4 | PASS | navigated to /alerts |
| 20 | Buttons | /home › సమీప ప్రమాదాలు | PASS | navigated to /map |
| 21 | Buttons | /home › నా నివేదికలు | PASS | navigated to /reports |
| 22 | Buttons | /home › భద్రతా సూచనలు | PASS | navigated to /tips |
| 23 | Buttons | /home › ప్రమాదంలో ఉన్నారా? 112కు కాల్ చేయండి | PASS | link to tel:112 |
| 24 | Buttons | /home › హోమ్ | PASS | active tab: scrolled back to top |
| 25 | Buttons | /home › మ్యాప్ | PASS | navigated to /map |
| 26 | Buttons | /home › నివేదికలు | PASS | navigated to /reports |
| 27 | Buttons | /home › హెచ్చరికలు | PASS | navigated to /alerts |
| 28 | Buttons | /home › ప్రొఫైల్ | PASS | navigated to /profile |
| 29 | Buttons | /home: no page errors | PASS | none |
| 30 | Buttons | /map › Leaflet | PASS | link to https://leafletjs.com |
| 31 | Buttons | /map › హోమ్ | PASS | navigated to /home |
| 32 | Buttons | /map › మ్యాప్ | PASS | active tab: scrolled back to top |
| 33 | Buttons | /map › నివేదికలు | PASS | navigated to /reports |
| 34 | Buttons | /map › హెచ్చరికలు | PASS | navigated to /alerts |
| 35 | Buttons | /map › ప్రొఫైల్ | PASS | navigated to /profile |
| 36 | Buttons | /map: no page errors | PASS | none |
| 37 | Buttons | /alerts › మీ దగ్గర(4) | PASS | already-selected option (aria-selected/checked); re-selecting is a no-op by design |
| 38 | Buttons | /alerts › ప్రాంతం(3) | PASS | updated the screen |
| 39 | Buttons | /alerts › హోమ్ | PASS | navigated to /home |
| 40 | Buttons | /alerts › మ్యాప్ | PASS | navigated to /map |
| 41 | Buttons | /alerts › నివేదికలు | PASS | navigated to /reports |
| 42 | Buttons | /alerts › హెచ్చరికలు | PASS | active tab: scrolled back to top |
| 43 | Buttons | /alerts › ప్రొఫైల్ | PASS | navigated to /profile |
| 44 | Buttons | /alerts: no page errors | PASS | none |
| 45 | Buttons | /reports › ప్రమాదాన్ని తెలియజేయండి | PASS | navigated to /report |
| 46 | Buttons | /reports › హోమ్ | PASS | navigated to /home |
| 47 | Buttons | /reports › మ్యాప్ | PASS | navigated to /map |
| 48 | Buttons | /reports › నివేదికలు | PASS | active tab (page not scrollable) |
| 49 | Buttons | /reports › హెచ్చరికలు | PASS | navigated to /alerts |
| 50 | Buttons | /reports › ప్రొఫైల్ | PASS | navigated to /profile |
| 51 | Buttons | /reports: no page errors | PASS | none |
| 52 | Buttons | OWN_REPORT › వెనుకకు | PASS | navigated to /home |
| 53 | Buttons | OWN_REPORT › వినండి | PASS | updated the screen |
| 54 | Buttons | OWN_REPORT › తెలుగు | PASS | already-selected option (aria-selected/checked); re-selecting is a no-op by design |
| 55 | Buttons | OWN_REPORT › हिन्दी | PASS | updated the screen |
| 56 | Buttons | OWN_REPORT › मराठी | PASS | updated the screen |
| 57 | Buttons | OWN_REPORT › English | PASS | updated the screen |
| 58 | Buttons | OWN_REPORT › మ్యాప్‌లో చూడండి | PASS | navigated to /map?focus=16 |
| 59 | Buttons | OWN_REPORT › షేర్ | PASS | updated the screen |
| 60 | Buttons | OWN_REPORT › పరిష్కారమైనట్లు గుర్తించండి | PASS | updated the screen |
| 61 | Buttons | OWN_REPORT › ప్రమాదంలో ఉన్నారా? 112కు కాల్ చేయండి | PASS | link to tel:112 |
| 62 | Buttons | OWN_REPORT: no page errors | PASS | none |
| 63 | Buttons | /tips › వెనుకకు | PASS | navigated to /home |
| 64 | Buttons | /tips › ప్రమాదంలో ఉన్నారా? 112కు కాల్ చేయండి | PASS | link to tel:112 |
| 65 | Buttons | /tips › వినండి | PASS | requested speech audio |
| 66 | Buttons | /tips: no page errors | PASS | none |
| 67 | Buttons | /profile › నా నివేదికలు | PASS | navigated to /reports |
| 68 | Buttons | /profile › భాషతెలుగు | PASS | navigated to /language |
| 69 | Buttons | /profile › భద్రతా సూచనలు | PASS | navigated to /tips |
| 70 | Buttons | /profile › డెమో గ్రామం (లక్ష్మీపురం) | PASS | already-selected option (aria-selected/checked); re-selecting is a no-op by design |
| 71 | Buttons | /profile › నా పరికర ప్రదేశం | PASS | updated the screen |
| 72 | Buttons | /profile › నెమ్మదిగా | PASS | updated the screen |
| 73 | Buttons | /profile › సాధారణం | PASS | updated the screen |
| 74 | Buttons | /profile › వేగంగా | PASS | updated the screen |
| 75 | Buttons | /profile › వాయిస్ పరీక్షించండి | PASS | disabled in this state |
| 76 | Buttons | /profile › VaaniAlert గురించి | PASS | updated the screen |
| 77 | Buttons | /profile › డెమో డేటాను రీసెట్ చేయండి | PASS | updated the screen |
| 78 | Buttons | /profile › హోమ్ | PASS | navigated to /home |
| 79 | Buttons | /profile › మ్యాప్ | PASS | navigated to /map |
| 80 | Buttons | /profile › నివేదికలు | PASS | navigated to /reports |
| 81 | Buttons | /profile › హెచ్చరికలు | PASS | navigated to /alerts |
| 82 | Buttons | /profile › ప్రొఫైల్ | PASS | active tab: scrolled back to top |
| 83 | Buttons | /profile: no page errors | PASS | none |
| 84 | Buttons | /language › తెలుగుTelugu | PASS | already-selected option (aria-selected/checked); re-selecting is a no-op by design |
| 85 | Buttons | /language › हिन्दीHindi | PASS | updated the screen |
| 86 | Buttons | /language › मराठीMarathi | PASS | updated the screen |
| 87 | Buttons | /language › EnglishEnglish | PASS | updated the screen |
| 88 | Buttons | /language › కొనసాగించండి | PASS | navigated to /home |
| 89 | Buttons | /language: no page errors | PASS | none |
| 90 | Buttons | /welcome › దాటవేయి | PASS | navigated to /home |
| 91 | Buttons | /welcome › తదుపరి | PASS | updated the screen |
| 92 | Buttons | /welcome: no page errors | PASS | none |
| 93 | Buttons | /report?mode=type › వెనుకకు | PASS | navigated to /home |
| 94 | Buttons | /report?mode=type › డెమో నమూనా వాడండి | PASS | updated the screen |
| 95 | Buttons | /report?mode=type › మళ్ళీ రికార్డ్ చేయండి | PASS | updated the screen |
| 96 | Buttons | /report?mode=type › విశ్లేషించి పంపండి | PASS | updated the screen |
| 97 | Buttons | /report?mode=type: no page errors | PASS | none |
| 98 | Buttons | /does-not-exist › హోమ్‌కు వెళ్ళండి | PASS | navigated to /home |
| 99 | Buttons | /does-not-exist: no page errors | PASS | none |
| 100 | Buttons | summary | PASS | 74 buttons/links exercised; no-ops: none |
| 101 | Language | select తెలుగు → UI, persistence, <html lang> | PASS | h1 "నమస్తే! 👋", lang="te", nav "హోమ్ మ్యాప్ నివేదికలు హెచ్చరికలు ప్రొఫైల్" |
| 102 | Language | select हिन्दी → UI, persistence, <html lang> | PASS | h1 "नमस्ते! 👋", lang="hi", nav "होम मैप रिपोर्टें चेतावनी प्रोफ़ाइल" |
| 103 | Language | select मराठी → UI, persistence, <html lang> | PASS | h1 "नमस्कार! 👋", lang="mr", nav "होम नकाशा अहवाल इशारे प्रोफाइल" |
| 104 | Language | select English → UI, persistence, <html lang> | PASS | h1 "Namaste! 👋", lang="en", nav "Home Map Reports Alerts Profile" |
| 105 | Responsive | 320×640 (11 screens) | PASS | no overflow, all tap targets ≥36px |
| 106 | Responsive | 360×740 (11 screens) | PASS | no overflow, all tap targets ≥36px |
| 107 | Responsive | 390×844 (11 screens) | PASS | no overflow, all tap targets ≥36px |
| 108 | Responsive | 768×1024 (11 screens) | PASS | no overflow, all tap targets ≥36px |
| 109 | Responsive | 1280×800 (11 screens) | PASS | no overflow, all tap targets ≥36px |
| 110 | Responsive | 1920×1080 (11 screens) | PASS | no overflow, all tap targets ≥36px |
| 111 | States | loading state /alerts | PASS | spinner shown while /api/alerts pending: true; replaced by content: true |
| 112 | States | loading state /reports | PASS | spinner shown while /api/reports pending: true; replaced by content: true |
| 113 | States | loading state /map | PASS | spinner shown while /api/nearby-risks pending: true; replaced by content: true |
| 114 | States | empty My Reports + call to action | PASS | empty message shown; CTA → /report |
| 115 | States | empty Nearby / Alerts with device location far from any report (Delhi) | PASS | map empty: true; alerts empty: true; home: "5 కి.మీ. లోపు ప్రమాద నివేదికలు లేవు" |
| 116 | States | error state /reports (API unreachable) + retry | PASS | network error message: true; recovered after Retry: true |
| 117 | States | error state /alerts (API unreachable) + retry | PASS | network error message: true; recovered after Retry: true |
| 118 | States | error state /map (API unreachable) + retry | PASS | network error message: true; recovered after Retry: true |
| 119 | States | error state /home (API unreachable) + retry | PASS | network error message: true; recovered after Retry: true |
| 120 | Core flow | 1. launch → splash → language screen | PASS | /language |
| 121 | Core flow | 2. select Telugu → onboarding → home | PASS | నమస్తే! 👋 |
| 122 | Core flow | 3. open voice reporting → record real Telugu speech | PASS | recorded 10.2s file, timer 0:10 |
| 123 | Core flow | 4. transcription (no STT key, headless browser recognizer) → honest message, nothing invented | PASS | "మాటలు వినిపించలేదు. టైప్ చేయండి లేదా మళ్ళీ రికార్డ్ చేయండి."; transcript empty: true; server STT called: false |
| 124 | Core flow | 5. transcript review: play back recording | PASS | preview playing: true |
| 125 | Core flow | 6. demo fallback clearly labelled | PASS | డెమో మోడ్ — నమూనా లిప్యంతరణ — ఈ నమూనా వచనం మీ రికార్డింగ్ నుండి రాలేదు. |
| 126 | Core flow | 7. submit → processing screen | PASS | processing steps shown |
| 127 | Core flow | 8. hazard extraction | PASS | stream_overflow/culvert_overtopped at village_culvert_road, confidence 0.95 |
| 128 | Core flow | 9. corroboration | PASS | verified_hotspot, 3 supporting (0 real, 3 demo) |
| 129 | Core flow | 10. risk assessment | PASS | HIGH 79/100: Water flowing over a culvert 62, 3 nearby report(s) corroborate this 9, Heavy rain: 46 mm in last 3 h 5, Within 1 km of you 3 |
| 130 | Core flow | 11. result screen | PASS | badge ఎక్కువ; provenance: ఈ ఫలితం ఎలా వచ్చింది \| లిప్యంతరణ \| డెమో మోడ్ — నమూనా లిప్యంతరణ \| అనుకరణ \| ప్రమాద విశ్లేషణ \| నియమ ఆధారిత ఇంజిన్ (డెమో మోడ్ — AI కీ లేదు) \| నియమాలు \| సమర్థించే ని |
| 131 | Core flow | 12. Telugu voice response (auto-play, offline espeak — device has no Telugu voice) | PASS | 200 audio/wav 1182018 bytes; label "ఆఫ్‌లైన్ కృత్రిమ వాయిస్ — యాంత్రికంగా వినిపించవచ్చు"; text "గ్రామ కల్వర్టు రోడ్డు దగ్గర వాగు పొంగడం ప్రమాదం ఎక్కువగా ఉంద…" |
| 132 | Core flow | 13. report saved (SQLite) | PASS | id 9, source demo_sample, lang te, HIGH |
| 133 | Core flow | 14. retrieve report in My Reports → detail | PASS | 1 report listed; opens /reports/9; owner can resolve: true |
| 134 | Core flow | no page errors | PASS | none |
| 135 | Scenarios | safety-question intent → spoken answer, nothing saved | PASS | answer "గ్రామ కల్వర్టు రోడ్డు దగ్గర వాగు పొంగడం ప్రమాదం ఎక్కువగా ఉంది. ఇది మీక…"; saved reports: 0 |
| 136 | Scenarios | microphone permission denied → explanation, Try again, Type instead | PASS | "మైక్రోఫోన్ అనుమతి నిరాకరించబడింది"; type-instead opens review: true |
| 137 | Scenarios | browser cannot record → unsupported message | PASS |  ఈ బ్రౌజర్ ఆడియో రికార్డ్ చేయలేదు. మీ నివేదికను టైప్ చేయవచ్చు. |
| 138 | Scenarios | browser speech recognition unavailable → "not available", type or demo sample | PASS | message shown: true; transcript empty: true |
| 139 | Scenarios | browser recognizer fails (network error) → specific message | PASS | మీ బ్రౌజర్ ఇక్కడ తెలుగును లిప్యంతరీకరించలేకపోయింది. మీరు చెప్పింది టైప్ చేయండి, లేదా డెమో నమూనా వాడండి. |
| 140 | Scenarios | browser recognizer result → live transcript + "Transcribed by your browser" (recognizer stubbed; real one needs Chrome speech service) | PASS | live text shown: true; source "మీ బ్రౌజర్ లిప్యంతరీకరించింది"; transcript "కల్వర్టు మీదుగా వాగు నీరు ప్రవహిస్తోంది" |
| 141 | Scenarios | empty/silent recording → no transcript, message, submit blocked | PASS | transcript empty: true; "మాటలు వినిపించలేదు. టైప్ చేయండి లేదా మళ్ళీ రికార్డ్ చేయండి."; submit → "దయచేసి ప్రమాదాన్ని కొన్ని పదాల్లో వివరించండి." |
| 142 | Scenarios | network/API failure on submit → message, transcript kept, retry succeeds | PASS | "VaaniAlertను చేరుకోలేకపోయాం. కనెక్షన్ చూసి మళ్ళీ ప్రయత్నించండి."; transcript kept: true; resubmit ok: true |
| 143 | Scenarios | API 500 and 429 on submit → readable messages (responses mocked) | PASS | 500 → "ఏదో పొరపాటు జరిగింది. మళ్ళీ ప్రయత్నించండి."; 429 → "కొద్ది సమయంలో చాలా నివేదికలు వచ్చాయి. ఒక నిమిషం ఆగి మళ్ళీ ప్రయత్నించండి." |
| 144 | Scenarios | no AI key → rule engine, labelled; no STT key → no server transcription offered | PASS | {"ai":"rules","stt":"none","demo_mode":true} |
| 145 | Scenarios | offline TTS fallback (Profile test voice, Safety Tips listen) | PASS | profile shows offline voice: true; test voice 200 audio/wav; tips 200 |
| 146 | Scenarios | reset demo data (Profile) | PASS | reports before 1; My Reports empty after: true; nearby = 8 demo reports |

### C. Server speech-to-text path with recorded speech (`scripts/e2e-core-flow.cjs`, STT test double)

| # | Check | Result |
|---|---|---|
| 1 | B-stt-te: transcript labelled as speech-service transcription ("స్పీచ్ సర్వీస్ లిప్యంతరీకరించింది") | PASS |
| 2 | B-stt-te: transcript filled: "గ్రామ రోడ్డు దగ్గర కల్వర్టు మీదుగా వాగు నీరు ప్రవహిస్తోంది. వాహనాలు ఆగిపోయాయి." | PASS |
| 3 | B-stt-te: STT received the recording (audio/webm;codecs=opus, 130377 bytes, 10.32s, 5.58s voiced, lang=te) | PASS |
| 4 | B-stt-te: risk badge = ఎక్కువ | PASS |
| 5 | B-stt-te: hazard shown "వాగు పొంగడం" | PASS |
| 6 | B-stt-te: provenance transcript "స్పీచ్ సర్వీస్" | PASS |
| 7 | B-stt-te: provenance analysis "నియమ ఆధారిత" | PASS |
| 8 | B-stt-te: provenance reports "0 నిజమైనవి · 3 డెమో" | PASS |
| 9 | B-stt-te: confidence not labelled as AI when rules ran | PASS |
| 10 | B-stt-te: spoken response auto-played via server voice (200 audio/wav) | PASS |
| 11 | B-stt-te: voice audio has content (1182018 bytes) | PASS |
| 12 | B-stt-te: playing (Stop button shown) | PASS |
| 13 | B-stt-te: offline voice labelled | PASS |
| 14 | B-stt-te: Stop works -> Replay | PASS |
| 15 | B-stt-te: no page errors | PASS |
| 16 | C-stt-en: English transcript filled | PASS |
| 17 | C-stt-en: risk badge = High | PASS |
| 18 | C-stt-en: hazard shown "Stream Overflow Risk" | PASS |
| 19 | C-stt-en: provenance transcript "speech service" | PASS |
| 20 | C-stt-en: provenance analysis "Rule-based engine" | PASS |
| 21 | C-stt-en: provenance reports "1 real · 3 demo" | PASS |
| 22 | C-stt-en: confidence not labelled as AI when rules ran | PASS |
| 23 | C-stt-en: spoken response auto-played via server voice (200 audio/wav) | PASS |
| 24 | C-stt-en: voice audio has content (739870 bytes) | PASS |
| 25 | C-stt-en: playing (Stop button shown) | PASS |
| 26 | C-stt-en: offline voice labelled | PASS |
| 27 | C-stt-en: Stop works -> Replay | PASS |
| 28 | C-stt-en: no page errors | PASS |
| 29 | D-stt-silence: silent recording -> "Could not transcribe" shown | PASS |
| 30 | D-stt-silence: no transcript invented | PASS |
| 31 | D-stt-silence: no page errors | PASS |

