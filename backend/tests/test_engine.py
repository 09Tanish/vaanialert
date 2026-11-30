from app.services.hazard_analysis import RuleBasedExtractor
from app.services.risk_engine import assess, level_for

X = RuleBasedExtractor()


def test_levels():
    assert [level_for(s) for s in (10, 30, 55, 80)] == ["LOW", "MODERATE", "HIGH", "CRITICAL"]


def test_risk_rules_from_spec():
    assert assess(hazard_detail="waterlogging").level == "MODERATE"
    assert assess(hazard_detail="flooded_road").level == "HIGH"
    assert assess(hazard_detail="culvert_overtopped").level == "HIGH"
    assert assess(hazard_detail="dangerous_flow").level == "CRITICAL"
    assert assess(hazard_detail="damaged_wire").level == "HIGH"
    assert assess(hazard_detail="wire_in_water").level == "CRITICAL"


def test_risk_is_deterministic_and_explained():
    a = assess(hazard_detail="culvert_overtopped", corroboration_count=3, rain_mm_last_3h=46, rain_simulated=True, distance_km=0.8)
    b = assess(hazard_detail="culvert_overtopped", corroboration_count=3, rain_mm_last_3h=46, rain_simulated=True, distance_km=0.8)
    assert a == b
    assert a.score == sum(f.points for f in a.factors)
    assert a.uses_simulated_data


def test_extract_english():
    e = X.extract("The stream has crossed the culvert near the village road. Traffic is stuck.", "en")
    assert e.hazard_detail == "culvert_overtopped" and e.location_key == "village_culvert_road"


def test_extract_telugu():
    assert X.extract("నా గ్రామం దగ్గర రోడ్డుపై వరద నీరు నిలిచిపోయింది.", "te").hazard_type == "flooding"
    assert X.extract("కల్వర్టు మీదుగా వాగు నీరు ప్రవహిస్తోంది.", "te").hazard_detail == "culvert_overtopped"
    assert X.extract("కరెంట్ తీగ తెగి నీటిలో పడింది", "te").hazard_detail == "wire_in_water"


def test_extract_hindi_marathi():
    assert X.extract("बिजली का तार टूटकर पानी में गिरा है", "hi").hazard_detail == "wire_in_water"
    assert X.extract("सड़क पर भूस्खलन हुआ है", "hi").hazard_type == "landslide"
    e = X.extract("शाळेजवळ झाड पडले आहे", "mr")
    assert e.hazard_type == "fallen_tree" and e.location_key == "school_road"


def test_question_intent():
    assert X.extract("Is it safe to go to the culvert road?", "en").intent == "question"
