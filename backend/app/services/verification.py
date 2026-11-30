"""Community corroboration: compares a report with nearby recent reports.

Statuses (never claims official verification):
- single_report          : no similar nearby reports
- community_corroborated : 1-2 similar reports nearby in the time window
- verified_hotspot       : 3+ similar reports from the community within 1 km / 3 h
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.report import Report
from app.services.geo import haversine_km

WATER_GROUP = {"flooding", "waterlogging", "stream_overflow", "unsafe_structure", "heavy_rain"}
RADIUS_KM = 1.0
WINDOW = timedelta(hours=6)
HOTSPOT_RADIUS_KM = 1.0
HOTSPOT_WINDOW = timedelta(hours=3)
HOTSPOT_MIN = 3


def _group(hazard_type: str, hazard_detail: str) -> str:
    if hazard_type in WATER_GROUP:
        return "water"
    if hazard_type == "road_block" and hazard_detail == "traffic_stuck":
        # Stuck traffic is treated as supporting evidence for water hazards on the same road.
        return "water_or_block"
    if hazard_type in ("fallen_tree", "road_block"):
        return "block"
    return hazard_type


def _compatible(a: str, b: str) -> bool:
    if a == b:
        return True
    pair = {a, b}
    return pair in ({"water", "water_or_block"}, {"block", "water_or_block"})


@dataclass
class VerificationResult:
    status: str
    corroboration_count: int
    supporting_report_ids: list[int]
    nearest_supporting_km: float | None
    explanation: str
    live_count: int = 0
    demo_count: int = 0


def verify(
    db: Session,
    *,
    hazard_type: str,
    hazard_detail: str,
    latitude: float,
    longitude: float,
    now: datetime | None = None,
    exclude_id: int | None = None,
) -> VerificationResult:
    now = now or datetime.now(timezone.utc)
    group = _group(hazard_type, hazard_detail)
    rows = db.scalars(select(Report).where(Report.created_at >= now - WINDOW, Report.status == "active")).all()

    support: list[tuple[Report, float, timedelta]] = []
    for r in rows:
        if r.id == exclude_id or r.latitude is None or r.longitude is None:
            continue
        if not _compatible(group, _group(r.hazard_type, r.hazard_detail)):
            continue
        d = haversine_km(latitude, longitude, r.latitude, r.longitude)
        created = r.created_at if r.created_at.tzinfo else r.created_at.replace(tzinfo=timezone.utc)
        if d <= RADIUS_KM:
            support.append((r, d, now - created))

    n = len(support)
    hotspot_n = sum(1 for _, d, age in support if d <= HOTSPOT_RADIUS_KM and age <= HOTSPOT_WINDOW)
    if hotspot_n >= HOTSPOT_MIN:
        status = "verified_hotspot"
        expl = f"{hotspot_n} similar community reports within {HOTSPOT_RADIUS_KM:g} km in the last 3 hours (community hotspot, not an official confirmation)."
    elif n > 0:
        status = "community_corroborated"
        expl = f"{n} similar report{'s' if n > 1 else ''} within {RADIUS_KM:g} km in the last 6 hours."
    else:
        status = "single_report"
        expl = "No similar reports nearby yet. Treat as unconfirmed."
    return VerificationResult(
        status=status,
        corroboration_count=n,
        supporting_report_ids=[r.id for r, _, _ in support],
        nearest_supporting_km=round(min(d for _, d, _ in support), 2) if support else None,
        explanation=expl,
        live_count=sum(1 for r, _, _ in support if not r.is_demo),
        demo_count=sum(1 for r, _, _ in support if r.is_demo),
    )
