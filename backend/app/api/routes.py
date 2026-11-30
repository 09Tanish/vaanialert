from __future__ import annotations

import hmac
import logging
from datetime import datetime, timedelta, timezone
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, File, Form, Header, HTTPException, Query, Response, UploadFile
from sqlalchemy import false, or_, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.database.seed import seed_demo_data
from app.database.session import get_db
from app.models.report import Alert, Report
from app.schemas.api import (
    AlertOut, Analysis, AnalyzeRequest, ConfigOut, NearbyRisk, ReportOut, ReportSubmission, TranscriptionOut, TTSRequest,
)
from app.services import i18n, pipeline
from app.services.geo import haversine_km
from app.services.transcription import TranscriptionFailed, TranscriptionUnavailable, get_stt
from app.services.tts import TTSFailed, TTSUnavailable, get_tts

log = logging.getLogger("vaanialert.api")
router = APIRouter(prefix="/api")
DB = Annotated[Session, Depends(get_db)]
ClientId = Annotated[str | None, Header(alias="X-Client-Id", max_length=64)]
MAX_AUDIO_BYTES = 15 * 1024 * 1024


@router.get("/health")
def health() -> dict:
    return {"status": "ok", "time": datetime.now(timezone.utc).isoformat()}


@router.get("/config", response_model=ConfigOut)
def config() -> ConfigOut:
    s = get_settings()
    return ConfigOut(
        demo_mode=not (s.llm_enabled or s.stt_enabled),
        ai_provider="anthropic" if s.llm_enabled else "rules",
        stt_server_available=s.stt_enabled,
        tts_server_available=s.tts_enabled,
        tts_provider=s.resolved_tts_provider,
        stt_provider="whisper" if s.stt_enabled else "none",
        demo_reset_enabled=s.demo_reset_open,
        demo_location={"lat": s.demo_lat, "lon": s.demo_lon, "name": "Lakshmipuram, Nalgonda (demo)"},
        languages=list(i18n.LANGS),
    )


@router.post("/reports/transcribe", response_model=TranscriptionOut)
async def transcribe(audio: UploadFile = File(...), language: str = Form("te")) -> TranscriptionOut:
    if language not in i18n.LANGS:
        raise HTTPException(422, "Unsupported language")
    data = await audio.read()
    if not data:
        raise HTTPException(422, "Empty recording")
    if len(data) > MAX_AUDIO_BYTES:
        raise HTTPException(413, "Recording is too large (max 15 MB)")
    try:
        result = await get_stt().transcribe(data, audio.filename or "report.webm", audio.content_type or "", language)
    except TranscriptionUnavailable as exc:
        raise HTTPException(503, str(exc)) from exc
    except TranscriptionFailed as exc:
        raise HTTPException(502, str(exc)) from exc
    return TranscriptionOut(text=result.text, language=result.language, provider=result.provider)


@router.post("/reports/analyze", response_model=Analysis)
def analyze(req: AnalyzeRequest, db: DB) -> Analysis:
    return pipeline.analyze(db, req)


@router.post("/reports", response_model=ReportSubmission, status_code=201)
def create_report(req: AnalyzeRequest, db: DB, response: Response, client_id: ClientId = None) -> ReportSubmission:
    analysis = pipeline.analyze(db, req)
    if analysis.intent == "question":
        response.status_code = 200
        return ReportSubmission(saved=False, report=None, analysis=analysis)
    report = pipeline.save_report(db, req, analysis, client_id)
    log.info("Report %s saved: %s %s (%s)", report.id, report.hazard_detail, report.risk_level, report.verification_status)
    ulat, ulon, _ = pipeline.user_position(req.location_mode, req.latitude, req.longitude)
    return ReportSubmission(saved=True, report=pipeline.report_out(report, ulat, ulon, client_id), analysis=analysis)


def _position(location_mode: str, lat: float | None, lon: float | None) -> tuple[float, float]:
    ulat, ulon, _ = pipeline.user_position(location_mode, lat, lon)
    return ulat, ulon


@router.get("/reports", response_model=list[ReportOut])
def list_reports(
    db: DB,
    client_id: ClientId = None,
    include_demo: bool = False,
    location_mode: Literal["demo", "device"] = "demo",
    lat: float | None = Query(None, ge=-90, le=90),
    lon: float | None = Query(None, ge=-180, le=180),
    limit: int = Query(50, ge=1, le=200),
) -> list[ReportOut]:
    # Only the caller's own reports (plus seeded demo reports if asked). Without a client id there is nothing to show.
    mine = Report.client_id == client_id if client_id else false()
    q = select(Report).where(or_(mine, Report.is_demo) if include_demo else mine)
    q = q.order_by(Report.created_at.desc()).limit(limit)
    ulat, ulon = _position(location_mode, lat, lon)
    return [pipeline.report_out(r, ulat, ulon, client_id) for r in db.scalars(q).all()]


@router.get("/reports/{report_id}", response_model=ReportOut)
def get_report(
    report_id: int, db: DB, client_id: ClientId = None, location_mode: Literal["demo", "device"] = "demo",
    lat: float | None = Query(None, ge=-90, le=90), lon: float | None = Query(None, ge=-180, le=180),
) -> ReportOut:
    r = db.get(Report, report_id)
    if r is None:
        raise HTTPException(404, "Report not found")
    return pipeline.report_out(r, *_position(location_mode, lat, lon), client_id)


@router.post("/reports/{report_id}/resolve", response_model=ReportOut)
def resolve_report(report_id: int, db: DB, client_id: ClientId = None) -> ReportOut:
    r = db.get(Report, report_id)
    if r is None:
        raise HTTPException(404, "Report not found")
    if r.is_demo or not client_id or r.client_id != client_id:
        raise HTTPException(403, "You can only update your own reports")
    r.status = "resolved"
    db.commit()
    return pipeline.report_out(r, *_position("demo", None, None), client_id)


@router.get("/nearby-risks", response_model=list[NearbyRisk])
def nearby(
    db: DB, location_mode: Literal["demo", "device"] = "demo",
    lat: float | None = Query(None, ge=-90, le=90), lon: float | None = Query(None, ge=-180, le=180),
    radius_km: float = Query(25, gt=0, le=200),
) -> list[NearbyRisk]:
    return pipeline.nearby_risks(db, *_position(location_mode, lat, lon), radius_km=radius_km)


@router.get("/alerts", response_model=list[AlertOut])
def alerts(
    db: DB, scope: Literal["all", "near", "region"] = "all", location_mode: Literal["demo", "device"] = "demo",
    lat: float | None = Query(None, ge=-90, le=90), lon: float | None = Query(None, ge=-180, le=180),
) -> list[AlertOut]:
    ulat, ulon = _position(location_mode, lat, lon)
    out: list[AlertOut] = []
    for a in db.scalars(select(Alert)).all():
        d = haversine_km(ulat, ulon, a.latitude, a.longitude)
        loc = {lg: i18n.location_name(a.location_key, a.location_text, lg) for lg in i18n.LANGS} if a.location_key else {
            "en": "Your area", "te": "మీ ప్రాంతం", "hi": "आपका क्षेत्र", "mr": "तुमचा परिसर"}
        out.append(AlertOut(
            id=f"a{a.id}", hazard_type=a.hazard_type, risk_level=a.risk_level, title=a.title, location=loc,
            description=a.description, actions={lg: [i18n.ACTIONS[k][lg] for k in a.action_keys] for lg in i18n.LANGS},
            latitude=a.latitude, longitude=a.longitude, distance_km=round(d, 1), scope="near" if d <= 5 else "region",
            created_at=a.created_at if a.created_at.tzinfo else a.created_at.replace(tzinfo=timezone.utc),
            verification_status=a.verification_status, source=a.source, simulated=a.is_demo,
        ))

    # Community alerts: the most severe recent report per place, if HIGH+ or a hotspot.
    since = datetime.now(timezone.utc) - timedelta(hours=6)
    best: dict[str, Report] = {}
    for r in db.scalars(select(Report).where(Report.status == "active", Report.created_at >= since)).all():
        if r.latitude is None or not (r.risk_level in ("HIGH", "CRITICAL") or r.verification_status == "verified_hotspot"):
            continue
        key = r.location_key or f"r{r.id}"
        if key not in best or pipeline.LEVEL_ORDER[r.risk_level] > pipeline.LEVEL_ORDER[best[key].risk_level] or (
            r.risk_level == best[key].risk_level and r.created_at > best[key].created_at
        ):
            best[key] = r
    for r in best.values():
        loc = i18n.localize_report(hazard_type=r.hazard_type, risk_level=r.risk_level, location_key=r.location_key,
                                   location_text=r.location_text, action_keys=r.action_keys,
                                   corroboration_count=r.corroboration_count)
        d = haversine_km(ulat, ulon, r.latitude, r.longitude)
        out.append(AlertOut(
            id=f"r{r.id}", hazard_type=r.hazard_type, risk_level=r.risk_level,
            title={lg: loc[lg]["hazard_name"] for lg in i18n.LANGS},
            location={lg: loc[lg]["location"] for lg in i18n.LANGS},
            description={lg: loc[lg]["summary"] for lg in i18n.LANGS},
            actions={lg: loc[lg]["actions"] for lg in i18n.LANGS},
            latitude=r.latitude, longitude=r.longitude, distance_km=round(d, 1), scope="near" if d <= 5 else "region",
            created_at=r.created_at if r.created_at.tzinfo else r.created_at.replace(tzinfo=timezone.utc),
            verification_status=r.verification_status, corroboration_count=r.corroboration_count,
            source="Community reports", simulated=r.is_demo,
        ))
    if scope != "all":
        out = [a for a in out if a.scope == scope]
    out.sort(key=lambda a: (-pipeline.LEVEL_ORDER[a.risk_level], a.distance_km))
    return out


@router.post("/tts")
async def tts(req: TTSRequest) -> Response:
    try:
        audio, mime = await get_tts().synthesize(req.text, req.language)
    except TTSUnavailable as exc:
        raise HTTPException(503, str(exc)) from exc
    except TTSFailed as exc:
        raise HTTPException(502, str(exc)) from exc
    return Response(content=audio, media_type=mime)


@router.post("/demo/reset")
def reset_demo(db: DB, admin_token: Annotated[str | None, Header(alias="X-Admin-Token", max_length=256)] = None) -> dict:
    """Restore the seeded demo scenario and remove reports submitted during a demo.

    Destructive: open only in development. In production it needs X-Admin-Token == ADMIN_TOKEN."""
    s = get_settings()
    if not s.demo_reset_open:
        if not s.admin_token or not admin_token or not hmac.compare_digest(admin_token, s.admin_token):
            raise HTTPException(403, "Demo reset is disabled on this server")
    db.query(Report).filter(Report.is_demo.is_(False)).delete()
    seed_demo_data(db)
    return {"status": "reset"}
