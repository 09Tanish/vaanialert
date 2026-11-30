"""Deterministic, explainable risk engine.

score = base(hazard_detail) + severity hint + people at risk + corroboration + rainfall + proximity - age
Every contribution is returned as a factor so the UI can show *why* a level was chosen.
"""

from __future__ import annotations

from dataclasses import dataclass, field

BASE_SCORES: dict[str, tuple[int, str]] = {
    "waterlogging": (35, "Waterlogging on the road"),
    "flooded_road": (60, "Flooded road"),
    "stream_overflow": (60, "Stream overflowing"),
    "culvert_overtopped": (62, "Water flowing over a culvert"),
    "dangerous_flow": (85, "Dangerous fast-flowing water"),
    "damaged_wire": (65, "Damaged electrical wire"),
    "pole_fallen": (70, "Fallen electric pole"),
    "wire_in_water": (92, "Live wire lying in water"),
    "road_blocked": (38, "Road blocked"),
    "traffic_stuck": (42, "Traffic stuck on the road"),
    "fallen_tree": (40, "Fallen tree"),
    "landslide": (72, "Landslide / falling rocks"),
    "heavy_rain": (30, "Heavy rainfall"),
    "damaged_structure": (60, "Damaged bridge or culvert"),
    "structure_collapse": (88, "Collapsed bridge or culvert"),
    "other": (25, "Unclassified local hazard"),
}

ACTION_PLAYBOOK: dict[str, list[str]] = {
    "waterlogging": ["no_drive_floodwater", "keep_children_away", "use_alternate_route", "stay_updated"],
    "flooded_road": ["avoid_crossing_flooded", "no_drive_floodwater", "use_alternate_route", "alert_neighbours", "stay_updated"],
    "stream_overflow": ["avoid_crossing_flooded", "keep_children_away", "move_higher_ground", "alert_neighbours", "stay_updated"],
    "culvert_overtopped": ["avoid_crossing_flooded", "use_alternate_route", "alert_neighbours", "stay_updated"],
    "dangerous_flow": ["avoid_crossing_flooded", "move_higher_ground", "alert_neighbours", "call_emergency"],
    "damaged_wire": ["stay_away_wire", "call_electricity", "alert_neighbours"],
    "pole_fallen": ["stay_away_wire", "call_electricity", "use_alternate_route", "alert_neighbours"],
    "wire_in_water": ["no_touch_water_wire", "stay_away_wire", "call_electricity", "call_emergency"],
    "road_blocked": ["wait_for_clearance", "use_alternate_route", "stay_updated"],
    "traffic_stuck": ["wait_for_clearance", "use_alternate_route", "stay_updated"],
    "fallen_tree": ["wait_for_clearance", "stay_away_wire", "use_alternate_route"],
    "landslide": ["stay_away_slope", "use_alternate_route", "alert_neighbours", "call_emergency"],
    "heavy_rain": ["stay_indoors", "no_drive_floodwater", "stay_updated"],
    "damaged_structure": ["avoid_structure", "use_alternate_route", "alert_neighbours"],
    "structure_collapse": ["avoid_structure", "use_alternate_route", "alert_neighbours", "call_emergency"],
    "other": ["move_carefully", "alert_neighbours", "stay_updated"],
}

WATER_DETAILS = {"waterlogging", "flooded_road", "stream_overflow", "culvert_overtopped", "dangerous_flow",
                 "wire_in_water", "damaged_structure", "structure_collapse", "landslide"}


@dataclass
class RiskFactor:
    label: str
    points: int
    simulated: bool = False


@dataclass
class RiskAssessment:
    level: str
    score: int
    factors: list[RiskFactor]
    explanation: str
    action_keys: list[str]
    severity: str
    uses_simulated_data: bool = field(default=False)


def _actions(hazard_detail: str, people_at_risk: bool) -> list[str]:
    keys = list(ACTION_PLAYBOOK.get(hazard_detail, ACTION_PLAYBOOK["other"]))
    if people_at_risk:
        # Someone may be trapped: emergency services come first.
        keys = ["call_emergency"] + [k for k in keys if k != "call_emergency"]
    return keys


def level_for(score: int) -> str:
    if score >= 80:
        return "CRITICAL"
    if score >= 55:
        return "HIGH"
    if score >= 30:
        return "MODERATE"
    return "LOW"


def assess(
    *,
    hazard_detail: str,
    severity_modifier: int = 0,
    people_at_risk: bool = False,
    corroboration_count: int = 0,
    rain_mm_last_3h: float | None = None,
    rain_simulated: bool = False,
    distance_km: float | None = None,
    age_hours: float = 0.0,
) -> RiskAssessment:
    base, label = BASE_SCORES.get(hazard_detail, BASE_SCORES["other"])
    factors = [RiskFactor(label, base)]

    if severity_modifier:
        factors.append(RiskFactor("Speaker described it as more severe" if severity_modifier > 0 else "Speaker described it as minor",
                                  8 * severity_modifier))
    if people_at_risk:
        factors.append(RiskFactor("People may be trapped or at risk", 20))
    if corroboration_count:
        pts = min(corroboration_count, 3) * 3
        factors.append(RiskFactor(f"{corroboration_count} nearby report(s) corroborate this", pts))
    if rain_mm_last_3h is not None and hazard_detail in WATER_DETAILS | {"heavy_rain"}:
        if rain_mm_last_3h >= 40:
            factors.append(RiskFactor(f"Heavy rain: {rain_mm_last_3h:g} mm in last 3 h", 5, rain_simulated))
        elif rain_mm_last_3h >= 15:
            factors.append(RiskFactor(f"Moderate rain: {rain_mm_last_3h:g} mm in last 3 h", 2, rain_simulated))
    if distance_km is not None and distance_km <= 1.0:
        factors.append(RiskFactor("Within 1 km of you", 3))
    if age_hours > 6:
        factors.append(RiskFactor("Report is more than 6 hours old", -10))
    elif age_hours > 2:
        factors.append(RiskFactor("Report is more than 2 hours old", -4))

    score = max(0, min(100, sum(f.points for f in factors)))
    level = level_for(score)
    top = sorted(factors[1:], key=lambda f: -abs(f.points))[:2]
    explanation = f"{label} (base {base})" + "".join(f"; {f.label} ({f.points:+d})" for f in top) + f" → score {score}/100 = {level}."
    return RiskAssessment(
        level=level,
        score=score,
        factors=factors,
        explanation=explanation,
        action_keys=_actions(hazard_detail, people_at_risk),
        severity=level.lower(),
        uses_simulated_data=any(f.simulated for f in factors),
    )
