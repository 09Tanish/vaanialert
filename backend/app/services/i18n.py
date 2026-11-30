"""Server-side safety vocabulary in English, Telugu, Hindi and Marathi.

Safety-critical text (hazard names, actions, spoken responses) is generated from these
reviewed templates rather than free-form AI output, so the guidance stays consistent.
"""

LANGS = ("en", "te", "hi", "mr")

HAZARD_NAMES: dict[str, dict[str, str]] = {
    "flooding": {"en": "Flood", "te": "వరద", "hi": "बाढ़", "mr": "पूर"},
    "waterlogging": {"en": "Waterlogging", "te": "నీరు నిలిచిపోవడం", "hi": "जलभराव", "mr": "पाणी साचणे"},
    "stream_overflow": {"en": "Stream Overflow", "te": "వాగు పొంగడం", "hi": "नाले में उफान", "mr": "ओढ्याला पूर"},
    "road_block": {"en": "Road Block", "te": "రోడ్డు మూసివేత", "hi": "सड़क अवरोध", "mr": "रस्ता बंद"},
    "landslide": {"en": "Landslide", "te": "కొండచరియలు విరిగిపడటం", "hi": "भूस्खलन", "mr": "दरड कोसळणे"},
    "power_line": {"en": "Power Line Damage", "te": "తెగిన విద్యుత్ తీగ", "hi": "बिजली तार क्षति", "mr": "वीज तार नुकसान"},
    "fallen_tree": {"en": "Fallen Tree", "te": "చెట్టు కూలడం", "hi": "गिरा हुआ पेड़", "mr": "पडलेले झाड"},
    "heavy_rain": {"en": "Heavy Rain", "te": "భారీ వర్షం", "hi": "भारी बारिश", "mr": "मुसळधार पाऊस"},
    "unsafe_structure": {"en": "Unsafe Bridge / Culvert", "te": "దెబ్బతిన్న వంతెన / కల్వర్టు", "hi": "असुरक्षित पुल / पुलिया", "mr": "असुरक्षित पूल / मोरी"},
    "other": {"en": "Local Hazard", "te": "స్థానిక సమస్య", "hi": "स्थानीय समस्या", "mr": "स्थानिक समस्या"},
}

LEVEL_NAMES: dict[str, dict[str, str]] = {
    "LOW": {"en": "Low", "te": "తక్కువ", "hi": "कम", "mr": "कमी"},
    "MODERATE": {"en": "Moderate", "te": "మధ్యస్థ", "hi": "मध्यम", "mr": "मध्यम"},
    "HIGH": {"en": "High", "te": "ఎక్కువ", "hi": "उच्च", "mr": "जास्त"},
    "CRITICAL": {"en": "Critical", "te": "అత్యంత తీవ్ర", "hi": "गंभीर", "mr": "अतिगंभीर"},
}

# Telugu reads more naturally with the adverbial form ("...ఎక్కువగా ఉంది")
_TE_LEVEL_ADVERB = {"LOW": "తక్కువగా", "MODERATE": "మధ్యస్థంగా", "HIGH": "ఎక్కువగా", "CRITICAL": "అత్యంత తీవ్రంగా"}

LOCATION_NAMES: dict[str, dict[str, str]] = {
    "village_culvert_road": {"en": "Village Culvert Road", "te": "గ్రామ కల్వర్టు రోడ్డు", "hi": "गांव की पुलिया वाली सड़क", "mr": "गावातील मोरीचा रस्ता"},
    "main_village_road": {"en": "Main Village Road", "te": "గ్రామ ప్రధాన రహదారి", "hi": "गांव की मुख्य सड़क", "mr": "गावातील मुख्य रस्ता"},
    "east_hamlet": {"en": "East Hamlet", "te": "తూర్పు తండా", "hi": "पूर्वी बस्ती", "mr": "पूर्व वस्ती"},
    "school_road": {"en": "School Road", "te": "బడి రోడ్డు", "hi": "स्कूल रोड", "mr": "शाळेचा रस्ता"},
    "market_area": {"en": "Market Area", "te": "మార్కెట్ ప్రాంతం", "hi": "बाज़ार क्षेत्र", "mr": "बाजार परिसर"},
    "river_bridge": {"en": "River Bridge", "te": "నది వంతెన", "hi": "नदी का पुल", "mr": "नदीवरील पूल"},
    "mandal_road": {"en": "Mandal Road", "te": "మండల రోడ్డు", "hi": "मंडल रोड", "mr": "मंडल रस्ता"},
    "ghat_road": {"en": "Hill Road", "te": "కొండ రోడ్డు", "hi": "पहाड़ी सड़क", "mr": "घाट रस्ता"},
    "nalgonda_town": {"en": "Nalgonda Town", "te": "నల్గొండ పట్టణం", "hi": "नलगोंडा शहर", "mr": "नलगोंडा शहर"},
    "near_you": {"en": "your location", "te": "మీ ప్రదేశం", "hi": "आपके स्थान", "mr": "तुमच्या ठिकाणा"},
}

ACTIONS: dict[str, dict[str, str]] = {
    "avoid_crossing_flooded": {
        "en": "Avoid crossing the flooded culvert or road now.",
        "te": "వరద నీరు ప్రవహిస్తున్న కల్వర్టు లేదా రోడ్డును ఇప్పుడు దాటవద్దు.",
        "hi": "बाढ़ के पानी वाली पुलिया या सड़क अभी पार न करें।",
        "mr": "पुराच्या पाण्यातील मोरी किंवा रस्ता आत्ता ओलांडू नका.",
    },
    "no_drive_floodwater": {
        "en": "Do not walk or drive through floodwater.",
        "te": "వరద నీటిలో నడవవద్దు, వాహనం నడపవద్దు.",
        "hi": "बाढ़ के पानी में पैदल न चलें और वाहन न चलाएं।",
        "mr": "पुराच्या पाण्यातून चालू नका किंवा वाहन चालवू नका.",
    },
    "use_alternate_route": {
        "en": "Use an alternate route, such as the main road.",
        "te": "ప్రధాన రహదారి వంటి ప్రత్యామ్నాయ మార్గాన్ని ఉపయోగించండి.",
        "hi": "मुख्य सड़क जैसे वैकल्पिक रास्ते का उपयोग करें।",
        "mr": "मुख्य रस्त्यासारखा पर्यायी मार्ग वापरा.",
    },
    "alert_neighbours": {
        "en": "Alert nearby residents.",
        "te": "చుట్టుపక్కల వారిని అప్రమత్తం చేయండి.",
        "hi": "आस-पास के लोगों को सतर्क करें।",
        "mr": "आजूबाजूच्या लोकांना सावध करा.",
    },
    "move_higher_ground": {
        "en": "Move to higher ground if the water keeps rising.",
        "te": "నీటి మట్టం పెరుగుతుంటే ఎత్తైన ప్రదేశానికి వెళ్ళండి.",
        "hi": "पानी बढ़ता रहे तो ऊँची जगह पर चले जाएं।",
        "mr": "पाणी वाढत राहिल्यास उंच ठिकाणी जा.",
    },
    "keep_children_away": {
        "en": "Keep children and animals away from the water.",
        "te": "పిల్లలను, పశువులను నీటికి దూరంగా ఉంచండి.",
        "hi": "बच्चों और पशुओं को पानी से दूर रखें।",
        "mr": "मुले आणि जनावरांना पाण्यापासून दूर ठेवा.",
    },
    "stay_away_wire": {
        "en": "Stay at least 10 metres away from the damaged wire.",
        "te": "తెగిన విద్యుత్ తీగకు కనీసం 10 మీటర్ల దూరంలో ఉండండి.",
        "hi": "टूटे बिजली के तार से कम से कम 10 मीटर दूर रहें।",
        "mr": "तुटलेल्या विजेच्या तारेपासून किमान 10 मीटर दूर राहा.",
    },
    "no_touch_water_wire": {
        "en": "Do not touch or enter water near the fallen wire.",
        "te": "తీగ పడిన చోట నీటిని తాకవద్దు, దిగవద్దు.",
        "hi": "गिरे तार के पास पानी को न छुएं, न उसमें जाएं।",
        "mr": "पडलेल्या तारेजवळील पाण्याला स्पर्श करू नका, त्यात जाऊ नका.",
    },
    "call_electricity": {
        "en": "Report it to the electricity helpline 1912.",
        "te": "విద్యుత్ హెల్ప్‌లైన్ 1912కు తెలియజేయండి.",
        "hi": "बिजली हेल्पलाइन 1912 पर सूचना दें।",
        "mr": "वीज हेल्पलाइन 1912 वर कळवा.",
    },
    "call_emergency": {
        "en": "Call 112 if anyone is in danger.",
        "te": "ఎవరైనా ప్రమాదంలో ఉంటే 112కు కాల్ చేయండి.",
        "hi": "किसी की जान खतरे में हो तो 112 पर कॉल करें।",
        "mr": "कोणी धोक्यात असल्यास 112 वर कॉल करा.",
    },
    "wait_for_clearance": {
        "en": "Wait until the road is cleared, or take another route.",
        "te": "రోడ్డు క్లియర్ అయ్యే వరకు వేచి ఉండండి లేదా వేరే మార్గంలో వెళ్ళండి.",
        "hi": "सड़क साफ होने तक रुकें या दूसरा रास्ता लें।",
        "mr": "रस्ता मोकळा होईपर्यंत थांबा किंवा दुसरा मार्ग घ्या.",
    },
    "stay_away_slope": {
        "en": "Stay away from the slope and loose debris.",
        "te": "కొండ వాలు మరియు జారిన రాళ్లకు దూరంగా ఉండండి.",
        "hi": "ढलान और गिरे मलबे से दूर रहें।",
        "mr": "उतार आणि सैल ढिगाऱ्यापासून दूर राहा.",
    },
    "stay_indoors": {
        "en": "Stay indoors, away from trees and electric poles.",
        "te": "ఇంట్లోనే ఉండండి, చెట్లు మరియు విద్యుత్ స్తంభాలకు దూరంగా ఉండండి.",
        "hi": "घर के अंदर रहें, पेड़ों और बिजली के खंभों से दूर रहें।",
        "mr": "घरातच राहा, झाडे आणि विजेच्या खांबांपासून दूर राहा.",
    },
    "avoid_structure": {
        "en": "Do not use the damaged bridge or culvert.",
        "te": "దెబ్బతిన్న వంతెన లేదా కల్వర్టును ఉపయోగించవద్దు.",
        "hi": "क्षतिग्रस्त पुल या पुलिया का उपयोग न करें।",
        "mr": "खराब झालेला पूल किंवा मोरी वापरू नका.",
    },
    "stay_updated": {
        "en": "Stay updated for the next 2 hours.",
        "te": "రాబోయే 2 గంటలు సమాచారం తెలుసుకుంటూ ఉండండి.",
        "hi": "अगले 2 घंटे तक जानकारी लेते रहें।",
        "mr": "पुढील 2 तास माहिती घेत राहा.",
    },
    "move_carefully": {
        "en": "Move carefully and avoid the area if you can.",
        "te": "జాగ్రత్తగా ఉండండి, వీలైతే ఆ ప్రాంతానికి వెళ్ళకండి.",
        "hi": "सावधानी से चलें और हो सके तो उस इलाके से बचें।",
        "mr": "काळजीपूर्वक हालचाल करा आणि शक्य असल्यास तो भाग टाळा.",
    },
}

_RISK_SENTENCE = {
    "en": "{level} {hazard} risk near {location}.",
    "te": "{location} దగ్గర {hazard} ప్రమాదం {level_adv} ఉంది.",
    "hi": "{location} के पास {hazard} का {level} खतरा है।",
    "mr": "{location} जवळ {hazard} — {level} धोका आहे.",
}

_CORROBORATION_SENTENCE = {
    "en": "{n} nearby reports support this.",
    "te": "సమీపంలోని {n} నివేదికలు దీనిని సమర్థిస్తున్నాయి.",
    "hi": "आस-पास की {n} रिपोर्टें इसका समर्थन करती हैं।",
    "mr": "जवळच्या {n} अहवालांनी याला दुजोरा दिला आहे.",
}

_CORROBORATION_ONE = {
    "en": "1 nearby report supports this.",
    "te": "సమీపంలోని ఒక నివేదిక దీనిని సమర్థిస్తోంది.",
    "hi": "आस-पास की 1 रिपोर्ट इसका समर्थन करती है।",
    "mr": "जवळच्या एका अहवालाने याला दुजोरा दिला आहे.",
}

_NO_RISK_SENTENCE = {
    "en": "No active hazard reports near you right now. Stay alert and follow official instructions.",
    "te": "ప్రస్తుతం మీ దగ్గర ప్రమాద నివేదికలు లేవు. అప్రమత్తంగా ఉండండి, అధికారిక సూచనలు పాటించండి.",
    "hi": "अभी आपके पास कोई खतरे की रिपोर्ट नहीं है। सतर्क रहें और आधिकारिक निर्देशों का पालन करें।",
    "mr": "सध्या तुमच्या जवळ धोक्याचा कोणताही अहवाल नाही. सावध राहा आणि अधिकृत सूचनांचे पालन करा.",
}

_DISTANCE_SENTENCE = {
    "en": "It is about {km} km from you.",
    "te": "ఇది మీకు సుమారు {km} కి.మీ. దూరంలో ఉంది.",
    "hi": "यह आपसे लगभग {km} किमी दूर है।",
    "mr": "हे तुमच्यापासून सुमारे {km} किमी अंतरावर आहे.",
}


def location_name(location_key: str | None, location_text: str, lang: str) -> str:
    if location_key and location_key in LOCATION_NAMES:
        return LOCATION_NAMES[location_key][lang]
    return location_text or LOCATION_NAMES["near_you"][lang]


def localize_report(
    *,
    hazard_type: str,
    risk_level: str,
    location_key: str | None,
    location_text: str,
    action_keys: list[str],
    corroboration_count: int,
) -> dict[str, dict]:
    """Return {lang: {hazard_name, level_name, location, actions, spoken}} for every language."""
    out: dict[str, dict] = {}
    for lang in LANGS:
        hazard = HAZARD_NAMES.get(hazard_type, HAZARD_NAMES["other"])[lang]
        level = LEVEL_NAMES[risk_level][lang]
        loc = location_name(location_key, location_text, lang)
        actions = [ACTIONS[k][lang] for k in action_keys if k in ACTIONS]
        hazard_in_sentence = hazard.lower() if lang == "en" else hazard
        sentence = _RISK_SENTENCE[lang].format(
            level=level, level_adv=_TE_LEVEL_ADVERB[risk_level], hazard=hazard_in_sentence, location=loc
        )
        parts = [sentence]
        if corroboration_count > 0:
            parts.append(_CORROBORATION_ONE[lang] if corroboration_count == 1
                         else _CORROBORATION_SENTENCE[lang].format(n=corroboration_count))
        summary = " ".join(parts)
        parts.extend(actions[:3])
        out[lang] = {
            "hazard_name": hazard,
            "level_name": level,
            "location": loc,
            "actions": actions,
            "summary": summary,
            "spoken": " ".join(parts),
        }
    return out


def localize_question_answer(nearest: dict | None) -> dict[str, dict]:
    """Spoken answer for a safety question, based on the nearest active risk (or none)."""
    out: dict[str, dict] = {}
    for lang in LANGS:
        if nearest is None:
            out[lang] = {"spoken": _NO_RISK_SENTENCE[lang], "actions": []}
            continue
        loc = location_name(nearest["location_key"], nearest["location_text"], lang)
        hazard = HAZARD_NAMES.get(nearest["hazard_type"], HAZARD_NAMES["other"])[lang]
        level = nearest["risk_level"]
        sentence = _RISK_SENTENCE[lang].format(
            level=LEVEL_NAMES[level][lang],
            level_adv=_TE_LEVEL_ADVERB[level],
            hazard=hazard.lower() if lang == "en" else hazard,
            location=loc,
        )
        parts = [sentence]
        if nearest.get("distance_km") is not None:
            parts.append(_DISTANCE_SENTENCE[lang].format(km=nearest["distance_km"]))
        actions = [ACTIONS[k][lang] for k in nearest["action_keys"] if k in ACTIONS]
        parts.extend(actions[:2])
        out[lang] = {"spoken": " ".join(parts), "actions": actions}
    return out
