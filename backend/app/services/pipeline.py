"""Speak -> Transcribe -> Understand -> Verify -> Assess risk -> Respond."""

from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.report import Report
from app.schemas.api import AnalyzeRequest, Analysis, NearbyRisk, Provenance, ReportOut, RiskFactorOut
from app.services import i18n
from app.services.geo import GAZETTEER, demo_location, haversine_km
from app.services.hazard_analysis import get_extractor
from app.services.risk_engine import ACTION_PLAYBOOK, assess
from app.services.verification import verify
from app.services.weather import get_rainfall

LEVEL_ORDER = {"CRITICAL": 3, "HIGH": 2, "MODERATE": 1, "LOW": 0}
SIM_NOTICE = "Rainfall and seeded community reports are simulated data for prototype demonstration."


def _analysis_kind(provider: str) -> str:
    return {"anthropic": "ai", "rules_fallback": "rules_fallback", "seed": "seed"}.get(provider, "rules")


def user_position(location_mode: str, lat: float | None, lon: float | None) -> tuple[float, float, bool]:
    if location_mode == "device" and lat is not None and lon is not None:
        return lat, lon, True
    dlat, dlon = demo_location()
    return dlat, dlon, False


def _aware(dt: datetime) -> datetime:
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def nearby_risks(db: Session, lat: float, lon: float, radius_km: float = 25.0, limit: int = 50) -> list[NearbyRisk]:
    rows = db.scalars(select(Report).where(Report.status == "active").order_by(Report.created_at.desc()).limit(500)).all()
    out: list[NearbyRisk] = []
    for r in rows:
        if r.latitude is None or r.longitude is None:
            continue
        d = haversine_km(lat, lon, r.latitude, r.longitude)
        if d > radius_km:
            continue
        loc = i18n.localize_report(
            hazard_type=r.hazard_type, risk_level=r.risk_level, location_key=r.location_key,
            location_text=r.location_text, action_keys=r.action_keys, corroboration_count=r.corroboration_count,
        )
        out.append(NearbyRisk(
            id=r.id, hazard_type=r.hazard_type, hazard_detail=r.hazard_detail, risk_level=r.risk_level,
            risk_score=r.risk_score, location_key=r.location_key, location_text=r.location_text,
            latitude=r.latitude, longitude=r.longitude, distance_km=round(d, 1), created_at=_aware(r.created_at),
            verification_status=r.verification_status, corroboration_count=r.corroboration_count,
            description=r.description, is_demo=r.is_demo, localized=loc,
        ))
    out.sort(key=lambda n: (n.distance_km, -LEVEL_ORDER[n.risk_level]))
    return out[:limit]


def analyze(db: Session, req: AnalyzeRequest) -> Analysis:
    ext = get_extractor().extract(req.transcript, req.language)
    ulat, ulon, from_device = user_position(req.location_mode, req.latitude, req.longitude)

    if ext.intent == "question":
        risks = nearby_risks(db, ulat, ulon, radius_km=5.0)
        if ext.location_key:
            same = [r for r in risks if r.location_key == ext.location_key]
            risks = same or risks
        risks.sort(key=lambda r: (-LEVEL_ORDER[r.risk_level], r.distance_km))
        top = risks[0] if risks else None
        answer = i18n.localize_question_answer(
            None if top is None else {
                "location_key": top.location_key, "location_text": top.location_text, "hazard_type": top.hazard_type,
                "risk_level": top.risk_level, "distance_km": top.distance_km, "action_keys": ACTION_PLAYBOOK.get(top.hazard_detail, []),
            }
        )
        return Analysis(
            intent="question", hazard_type=top.hazard_type if top else "other",
            hazard_detail=top.hazard_detail if top else "other",
            description="Safety question about nearby risks", severity=(top.risk_level.lower() if top else "low"),
            location_key=ext.location_key, location_text=ext.location_text, latitude=ulat, longitude=ulon,
            location_basis="device_location" if from_device else "demo_location",
            distance_km=top.distance_km if top else None, confidence=ext.confidence,
            verification_status=top.verification_status if top else "single_report",
            corroboration_count=top.corroboration_count if top else 0,
            verification_explanation="Answer based on existing community reports near you.",
            risk_level=top.risk_level if top else "LOW", risk_score=top.risk_score if top else 0,
            risk_factors=[], risk_explanation="Based on the highest nearby risk within 5 km.",
            recommended_actions=[i18n.ACTIONS[k]["en"] for k in (ACTION_PLAYBOOK.get(top.hazard_detail, []) if top else [])],
            localized={lang: {"spoken": v["spoken"], "actions": v["actions"]} for lang, v in answer.items()},
            uses_simulated_data=bool(top and top.is_demo),
            data_notice=SIM_NOTICE if top and top.is_demo else None,
            analysis_provider=ext.provider, nearby_risks=risks[:5],
            provenance=Provenance(
                transcript_source=req.transcript_source, analysis=_analysis_kind(ext.provider),
                analysis_model=ext.model, analysis_note=ext.provider_note,
                live_reports=sum(1 for r in risks[:5] if not r.is_demo), demo_reports=sum(1 for r in risks[:5] if r.is_demo),
                rainfall="none",
            ),
        )

    # Place the hazard: a known landmark from speech (demo village), else the user's position.
    if ext.location_key and ext.location_key in GAZETTEER and not from_device:
        hlat, hlon = GAZETTEER[ext.location_key]
        basis = "landmark_in_speech"
    else:
        # Device GPS is rounded to 3 decimals (~110 m) so reporters' exact positions are never stored or shown.
        hlat, hlon = (round(ulat, 3), round(ulon, 3)) if from_device else (ulat, ulon)
        basis = "device_location" if from_device else "demo_location"
    distance = round(haversine_km(ulat, ulon, hlat, hlon), 1)

    ver = verify(db, hazard_type=ext.hazard_type, hazard_detail=ext.hazard_detail, latitude=hlat, longitude=hlon)
    rain = get_rainfall(hlat, hlon)
    risk = assess(
        hazard_detail=ext.hazard_detail, severity_modifier=ext.severity_modifier, people_at_risk=ext.people_at_risk,
        corroboration_count=ver.corroboration_count, rain_mm_last_3h=rain.rain_mm_last_3h, rain_simulated=rain.simulated,
        distance_km=distance,
    )
    confidence = ext.confidence
    if ver.corroboration_count:
        confidence = min(confidence + 0.04 * min(ver.corroboration_count, 3), 0.95)
    localized = i18n.localize_report(
        hazard_type=ext.hazard_type, risk_level=risk.level, location_key=ext.location_key,
        location_text=ext.location_text, action_keys=risk.action_keys, corroboration_count=ver.corroboration_count,
    )
    simulated = risk.uses_simulated_data or ver.demo_count > 0 or req.transcript_source == "demo_sample"
    return Analysis(
        intent="report", hazard_type=ext.hazard_type, hazard_detail=ext.hazard_detail, description=ext.description,
        severity=risk.severity, location_key=ext.location_key,
        location_text=ext.location_text or (i18n.LOCATION_NAMES[ext.location_key]["en"] if ext.location_key else ""),
        latitude=hlat, longitude=hlon, location_basis=basis, distance_km=distance, confidence=round(confidence, 2),
        verification_status=ver.status, corroboration_count=ver.corroboration_count,
        verification_explanation=ver.explanation, risk_level=risk.level, risk_score=risk.score,
        risk_factors=[RiskFactorOut(label=f.label, points=f.points, simulated=f.simulated) for f in risk.factors],
        risk_explanation=risk.explanation, recommended_actions=[i18n.ACTIONS[k]["en"] for k in risk.action_keys],
        action_keys=risk.action_keys,
        localized=localized, uses_simulated_data=simulated, data_notice=SIM_NOTICE if simulated else None,
        analysis_provider=ext.provider,
        provenance=Provenance(
            transcript_source=req.transcript_source, analysis=_analysis_kind(ext.provider), analysis_model=ext.model,
            analysis_note=ext.provider_note, live_reports=ver.live_count, demo_reports=ver.demo_count,
            rainfall="simulated" if rain.simulated else "live",
        ),
    )


def save_report(db: Session, req: AnalyzeRequest, a: Analysis, client_id: str | None = None) -> Report:
    report = Report(
        client_id=client_id,
        transcript=req.transcript, language=req.language, transcript_source=req.transcript_source,
        hazard_type=a.hazard_type, hazard_detail=a.hazard_detail, description=a.description, severity=a.severity,
        location_key=a.location_key, location_text=a.location_text, latitude=a.latitude, longitude=a.longitude,
        confidence=a.confidence, risk_level=a.risk_level, risk_score=a.risk_score,
        risk_factors=[f.model_dump() for f in a.risk_factors], verification_status=a.verification_status,
        corroboration_count=a.corroboration_count,
        action_keys=list(a.action_keys),
        analysis_provider=a.analysis_provider, analysis_model=a.provenance.analysis_model,
        supporting_demo_count=a.provenance.demo_reports, rainfall_simulated=a.provenance.rainfall == "simulated",
        is_demo=False,
    )
    db.add(report)
    db.commit()
    db.refresh(report)
    return report


def report_out(r: Report, ulat: float, ulon: float, viewer: str | None = None) -> ReportOut:
    dist = round(haversine_km(ulat, ulon, r.latitude, r.longitude), 1) if r.latitude is not None else None
    return ReportOut(
        id=r.id, created_at=_aware(r.created_at), transcript=r.transcript, language=r.language,
        transcript_source=r.transcript_source, hazard_type=r.hazard_type, hazard_detail=r.hazard_detail,
        description=r.description, severity=r.severity, location_key=r.location_key, location_text=r.location_text,
        latitude=r.latitude, longitude=r.longitude, distance_km=dist, confidence=r.confidence,
        risk_level=r.risk_level, risk_score=r.risk_score, risk_factors=r.risk_factors or [],
        verification_status=r.verification_status, corroboration_count=r.corroboration_count,
        recommended_actions=[i18n.ACTIONS[k]["en"] for k in r.action_keys if k in i18n.ACTIONS],
        localized=i18n.localize_report(
            hazard_type=r.hazard_type, risk_level=r.risk_level, location_key=r.location_key,
            location_text=r.location_text, action_keys=r.action_keys, corroboration_count=r.corroboration_count,
        ),
        analysis_provider=r.analysis_provider, is_demo=r.is_demo, status=r.status,
        is_mine=bool(viewer) and r.client_id == viewer,
        provenance=Provenance(
            transcript_source=r.transcript_source, analysis=_analysis_kind(r.analysis_provider),
            analysis_model=r.analysis_model, live_reports=max(0, r.corroboration_count - (r.supporting_demo_count or 0)),
            demo_reports=r.supporting_demo_count or 0, rainfall="simulated" if r.rainfall_simulated else "live",
        ),
    )
