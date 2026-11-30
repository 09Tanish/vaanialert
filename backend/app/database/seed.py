"""Seeded demo data. Re-created on startup with fresh relative timestamps so the demo is reliable.

All seeded rows have is_demo=True and are labelled in the UI as simulated prototype data.
"""

from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone

from sqlalchemy import delete
from sqlalchemy.orm import Session

from app.models.report import Alert, Report
from app.services.geo import GAZETTEER, demo_location, haversine_km
from app.services.risk_engine import ACTION_PLAYBOOK, assess
from app.services.hazard_analysis import DETAIL_TO_TYPE

log = logging.getLogger("vaanialert.seed")

# (minutes_ago, detail, location_key, lat_offset, lon_offset, language, transcript, description, corroboration)
DEMO_REPORTS = [
    (40, "flooded_road", "village_culvert_road", 0.0002, 0.0003, "te",
     "కల్వర్టు రోడ్డు మీద వరద నీరు వస్తోంది.", "Floodwater reported on the culvert road", 0),
    (25, "waterlogging", "village_culvert_road", -0.0003, -0.0004, "en",
     "Water is collecting on the road just before the culvert.", "Water has collected on the road near the culvert", 1),
    (15, "traffic_stuck", "village_culvert_road", 0.0005, 0.0005, "hi",
     "पुलिया के पास गाड़ियाँ फंसी हुई हैं, रास्ता बंद है।", "Vehicles stuck near the culvert", 2),
    (55, "road_blocked", "main_village_road", 0.0, 0.0, "te",
     "ప్రధాన రహదారిపై చెట్టు కూలి రోడ్డు మూసుకుపోయింది.", "Tree fall blocking the main village road", 0),
    (70, "wire_in_water", "east_hamlet", 0.0, 0.0, "te",
     "తూర్పు తండాలో కరెంట్ తీగ తెగి నీటిలో పడింది.", "Electrical wire lying in water near East Hamlet", 0),
    (130, "waterlogging", "school_road", 0.0, 0.0, "mr",
     "शाळेच्या रस्त्यावर पाणी साचले आहे.", "Water has collected on School Road", 0),
    (240, "damaged_structure", "river_bridge", 0.0, 0.0, "en",
     "Cracks have appeared on the river bridge railing and deck.", "Bridge deck appears damaged", 0),
    (180, "landslide", "ghat_road", 0.0, 0.0, "en",
     "Rocks have fallen on the hill road after the rain.", "Loose rocks on the Hill Road", 0),
]

DEMO_ALERTS = [
    dict(minutes_ago=20, hazard_type="heavy_rain", risk_level="HIGH", location_key=None, at=(0.0, 0.0),
         title={"en": "Heavy Rain Alert", "te": "భారీ వర్ష హెచ్చరిక", "hi": "भारी बारिश की चेतावनी", "mr": "मुसळधार पावसाचा इशारा"},
         description={"en": "High rainfall expected in the next 3 hours.", "te": "రాబోయే 3 గంటల్లో భారీ వర్షం కురిసే అవకాశం ఉంది.",
                      "hi": "अगले 3 घंटों में भारी बारिश की संभावना है।", "mr": "पुढील 3 तासांत मुसळधार पावसाची शक्यता आहे."},
         action_keys=["stay_indoors", "no_drive_floodwater", "stay_updated"]),
    dict(minutes_ago=95, hazard_type="landslide", risk_level="HIGH", location_key="ghat_road", at=None,
         title={"en": "Landslide Watch", "te": "కొండచరియల హెచ్చరిక", "hi": "भूस्खलन निगरानी", "mr": "दरड कोसळण्याचा इशारा"},
         description={"en": "Loose rocks reported on the Hill Road after rain.", "te": "వర్షం తర్వాత కొండ రోడ్డుపై రాళ్లు జారుతున్నట్లు సమాచారం.",
                      "hi": "बारिश के बाद पहाड़ी सड़क पर ढीले पत्थरों की सूचना।", "mr": "पावसानंतर घाट रस्त्यावर सैल दगडांची नोंद."},
         action_keys=["stay_away_slope", "use_alternate_route"]),
    dict(minutes_ago=150, hazard_type="other", risk_level="MODERATE", location_key="nalgonda_town", at=None,
         title={"en": "Strong Wind Advisory", "te": "బలమైన గాలుల సూచన", "hi": "तेज़ हवा की सलाह", "mr": "जोरदार वाऱ्याची सूचना"},
         description={"en": "Gusty winds may bring down branches and wires this evening.",
                      "te": "ఈ సాయంత్రం బలమైన గాలులకు కొమ్మలు, తీగలు పడే అవకాశం ఉంది.",
                      "hi": "आज शाम तेज़ हवाओं से डालियाँ और तार गिर सकते हैं।",
                      "mr": "आज संध्याकाळी जोरदार वाऱ्यामुळे फांद्या आणि तारा पडू शकतात."},
         action_keys=["stay_indoors", "stay_away_wire"]),
]


def seed_demo_data(db: Session) -> None:
    db.execute(delete(Report).where(Report.is_demo.is_(True)))
    db.execute(delete(Alert).where(Alert.is_demo.is_(True)))
    now = datetime.now(timezone.utc)
    clat, clon = demo_location()
    for minutes, detail, key, dlat, dlon, lang, transcript, desc, corro in DEMO_REPORTS:
        lat, lon = GAZETTEER[key][0] + dlat, GAZETTEER[key][1] + dlon
        risk = assess(hazard_detail=detail, corroboration_count=corro, rain_mm_last_3h=46.0, rain_simulated=True,
                      distance_km=haversine_km(clat, clon, lat, lon), age_hours=minutes / 60)
        status = "community_corroborated" if corro else "single_report"
        db.add(Report(
            created_at=now - timedelta(minutes=minutes), transcript=transcript, language=lang,
            transcript_source="demo_sample", hazard_type=DETAIL_TO_TYPE[detail], hazard_detail=detail, description=desc,
            severity=risk.severity, location_key=key, location_text="", latitude=lat, longitude=lon,
            confidence=0.8, risk_level=risk.level, risk_score=risk.score,
            risk_factors=[{"label": f.label, "points": f.points, "simulated": f.simulated} for f in risk.factors],
            verification_status=status, corroboration_count=corro, supporting_demo_count=corro,
            action_keys=ACTION_PLAYBOOK[detail],
            analysis_provider="seed", is_demo=True,
        ))
    for a in DEMO_ALERTS:
        lat, lon = (clat + a["at"][0], clon + a["at"][1]) if a["at"] else GAZETTEER[a["location_key"]]
        db.add(Alert(
            created_at=now - timedelta(minutes=a["minutes_ago"]), hazard_type=a["hazard_type"], risk_level=a["risk_level"],
            title=a["title"], location_key=a["location_key"], latitude=lat, longitude=lon,
            description=a["description"], action_keys=a["action_keys"], source="Simulated advisory (prototype demo)",
            is_demo=True,
        ))
    db.commit()
    log.info("Seeded %d demo reports and %d demo alerts", len(DEMO_REPORTS), len(DEMO_ALERTS))
