"""Hazard extraction from a transcript.

Two providers share one interface:
- RuleBasedExtractor: deterministic multilingual keyword rules (en/te/hi/mr). Always available.
- AnthropicExtractor: Claude structured output, validated with Pydantic. Any failure
  (no key, network error, refusal, invalid output) falls back to the rules.
"""

from __future__ import annotations

import logging
import re
from dataclasses import dataclass, field
from typing import Literal, Protocol

from pydantic import BaseModel, Field, ValidationError

from app.core.config import get_settings
from app.services.geo import GAZETTEER

log = logging.getLogger("vaanialert.analysis")

HazardType = Literal[
    "flooding", "waterlogging", "stream_overflow", "road_block", "landslide",
    "power_line", "fallen_tree", "heavy_rain", "unsafe_structure", "other",
]
HazardDetail = Literal[
    "waterlogging", "flooded_road", "stream_overflow", "culvert_overtopped", "dangerous_flow",
    "damaged_wire", "wire_in_water", "pole_fallen", "road_blocked", "traffic_stuck",
    "fallen_tree", "landslide", "heavy_rain", "damaged_structure", "structure_collapse", "other",
]
Severity = Literal["low", "moderate", "high", "critical"]
LocationKey = Literal[
    "village_culvert_road", "main_village_road", "east_hamlet", "school_road",
    "market_area", "river_bridge", "mandal_road", "ghat_road", "none",
]

DETAIL_TO_TYPE: dict[str, str] = {
    "waterlogging": "waterlogging", "flooded_road": "flooding", "dangerous_flow": "flooding",
    "stream_overflow": "stream_overflow", "culvert_overtopped": "stream_overflow",
    "damaged_wire": "power_line", "wire_in_water": "power_line", "pole_fallen": "power_line",
    "road_blocked": "road_block", "traffic_stuck": "road_block", "fallen_tree": "fallen_tree",
    "landslide": "landslide", "heavy_rain": "heavy_rain",
    "damaged_structure": "unsafe_structure", "structure_collapse": "unsafe_structure", "other": "other",
}


class LLMHazardExtraction(BaseModel):
    """Schema Claude must fill. Validated before anything downstream uses it."""

    intent: Literal["report", "question"] = Field(description="'question' if the speaker asks whether something is safe, otherwise 'report'")
    hazard_detail: HazardDetail
    description: str = Field(max_length=200, description="One short English sentence describing what was seen")
    severity_hint: Literal["lower", "normal", "higher"] = Field(description="'higher' if the speaker stresses danger (strong current, deep water, people trapped), 'lower' if they say it is minor")
    location_key: LocationKey = Field(description="Known demo-village landmark mentioned, or 'none'")
    location_text: str = Field(max_length=80, description="Place mentioned in speech, in English, or empty")
    people_at_risk: bool
    confidence: float = Field(ge=0, le=1)


@dataclass
class Extraction:
    intent: str
    hazard_type: str
    hazard_detail: str
    description: str
    severity_modifier: int  # -1, 0, +1
    location_key: str | None
    location_text: str
    people_at_risk: bool
    confidence: float
    provider: str  # "rules" (no AI configured), "anthropic", or "rules_fallback" (AI configured but failed)
    matched_signals: list[str] = field(default_factory=list)
    model: str | None = None
    provider_note: str | None = None


class HazardExtractor(Protocol):
    name: str

    def extract(self, transcript: str, language: str) -> Extraction: ...


# --------------------------------------------------------------------------- rules

def _any(text: str, words: list[str]) -> str | None:
    for w in words:
        if w in text:
            return w
    return None


KW = {
    "culvert": ["culvert", "కల్వర్టు", "కల్వర్ట్", "पुलिया", "मोरी"],
    "bridge": ["bridge", "వంతెన", "బ్రిడ్జి", "पुल", "पूल"],
    "stream": ["stream", "canal", "river", "nala", "nallah", "vagu", "వాగు", "కాలువ", "నది", "నీటి ప్రవాహం", "नाला", "नदी", "नहर", "ओढा", "ओढ्या", "नाल्या"],
    "crossed": ["crossed", "over the", "overflow", "overtop", "flowing over", "above the", "rising",
                "దాటింది", "దాటి", "మీదుగా", "పొంగ", "పైనుంచి", "ऊपर से", "उफान", "पार कर", "वरून", "ओसंडून", "भरून वाह"],
    "flow": ["flowing", "ప్రవహి", "बह रहा", "बह रही", "वाहत"],
    "dangerous": ["strong current", "swept", "washed away", "fast flowing", "fast-flowing", "dangerous", "rushing", "torrent",
                  "ఉధృత", "కొట్టుకుపో", "బలమైన ప్రవాహం", "ప్రమాదకరం", "तेज बहाव", "बह गया", "बह गई", "खतरनाक", "जोरात", "वाहून गे", "धोकादायक"],
    "flood": ["flood", "inundat", "water on the road", "water over the road", "submerged",
              "వరద", "ముంపు", "మునిగి", "बाढ़", "पानी भर", "डूब", "पूर", "पाणी भरले", "बुडाल"],
    "waterlog": ["waterlog", "water logging", "water-logging", "standing water", "stagnant", "water collected", "puddle",
                 "నీరు నిలి", "నీళ్లు నిలి", "నీళ్ళు నిలి", "जलभराव", "पानी जमा", "पानी भरा हुआ", "पाणी साच"],
    "wire": ["wire", "power line", "electric", "live line", "transformer", "electricity pole", "current pole",
             "తీగ", "కరెంట్", "విద్యుత్", "ట్రాన్స్‌ఫార్మర్", "ట్రాన్స్ఫార్మర్", "तार", "बिजली", "ट्रांसफार्मर", "वीज", "विजेच"],
    "pole": ["pole", "స్తంభం", "खंभा", "खांब"],
    "water": ["water", "నీ", "పానీ", "पानी", "पाणी"],
    "tree": ["tree", "branch", "uproot", "చెట్టు", "కొమ్మ", "पेड़", "डाल", "झाड"],
    "fell": ["fell", "fallen", "fall", "down", "uproot", "కూలి", "పడి", "పడింది", "విరిగి", "गिर", "पडले", "पडल", "उन्मळ", "कोसळ"],
    "landslide": ["landslide", "mudslide", "rockfall", "rocks fell", "slope collapse", "boulder",
                  "కొండచరియ", "బండరాళ్లు", "మట్టి జారి", "भूस्खलन", "मलबा", "दरड", "दगड"],
    "blocked": ["blocked", "block", "closed", "cannot pass", "can't pass", "no way",
                "మూసుకుపో", "అడ్డం", "బ్లాక్", "बंद", "रुका", "अडवला", "अडल"],
    "traffic": ["traffic", "stuck", "jam", "vehicles", "bus", "ట్రాఫిక్", "వాహనాలు", "ఇరుక్కు", "ఆగిపో",
                "जाम", "फंस", "गाड़ियाँ", "वाहन", "वाहतूक", "अडकल"],
    "rain": ["rain", "downpour", "cloudburst", "storm", "వర్షం", "వాన", "కుండపోత", "बारिश", "वर्षा", "पाऊस", "वादळ"],
    "heavy": ["heavy", "very", "nonstop", "non-stop", "భారీ", "చాలా", "కుండపోత", "भारी", "तेज़", "मुसळधार", "जोरदार"],
    "damage": ["crack", "damaged", "broken", "collapse", "weak", "shaking", "పగుళ్లు", "దెబ్బతిన", "కూలి", "విరిగి",
               "दरार", "टूट", "क्षतिग्रस्त", "तडे", "तुटल", "खचल"],
    "collapse": ["collapsed", "collapse", "washed away", "కూలిపోయింది", "ढह", "कोसळल"],
    "higher": ["deep", "strong", "very", "rising fast", "trapped", "people stuck", "children", "చాలా", "లోతు", "బలంగా", "चिक्कार",
               "गहरा", "बहुत", "फंसे", "खूप", "खोल"],
    "lower": ["little", "slight", "minor", "small", "కొంచెం", "కొద్దిగా", "थोड़ा", "हल्का", "थोडे", "थोडं"],
    "people": ["trapped", "people stuck", "someone fell", "child", "చిక్కుకు", "फंसे हुए", "अडकले आहेत"],
    "question": ["is it safe", "safe to", "can i go", "should i", "any danger", "?",
                 "సురక్షిత", "వెళ్ళవచ్చా", "వెళ్లవచ్చా", "ప్రమాదం ఉందా", "सुरक्षित", "जा सकत", "खतरा है क्या", "जाऊ शकतो", "धोका आहे का"],
    "main_road": ["main road", "highway", "ప్రధాన రహదారి", "మెయిన్ రోడ్", "मुख्य सड़क", "हाईवे", "मुख्य रस्ता", "महामार्ग"],
    "village": ["village", "గ్రామ", "ఊరు", "ఊరి", "गांव", "गाँव", "गाव"],
    "road": ["road", "రోడ్డు", "రోడ్", "దారి", "रास्ता", "सड़क", "रस्त"],
    "school": ["school", "బడి", "పాఠశాల", "स्कूल", "विद्यालय", "शाळा", "शाळे"],
    "market": ["market", "మార్కెట్", "సంత", "बाज़ार", "बाजार", "मंडी"],
    "hamlet": ["east hamlet", "hamlet", "తండా", "బస్తీ", "बस्ती", "वस्ती", "वाडी"],
    "ghat": ["ghat", "hill road", "కొండ", "पहाड़", "घाट"],
}

_EN_LOC = re.compile(
    r"\b(?:near|at|on|by|beside|behind|opposite|next to)\s+(?:the\s+|my\s+|our\s+)?"
    r"([a-z][a-z0-9 ]{2,40}?)(?=[.,;!?]|$|\s+(?:and|traffic|is|has|where|because)\b)"
)


class RuleBasedExtractor:
    name = "rules"

    def extract(self, transcript: str, language: str) -> Extraction:
        t = " " + transcript.lower().strip() + " "
        has = {k: _any(t, v) for k, v in KW.items()}
        signals = [k for k, v in has.items() if v]

        # Hazard detail, most dangerous interpretation first.
        detail = "other"
        if has["wire"] and (has["water"] and (has["flood"] or has["waterlog"] or "in water" in t or "నీటిలో" in t or "पानी में" in t or "पाण्यात" in t)):
            detail = "wire_in_water"
        elif has["wire"] and has["pole"] and has["fell"]:
            detail = "pole_fallen"
        elif has["wire"]:
            detail = "damaged_wire"
        elif has["landslide"]:
            detail = "landslide"
        elif (has["bridge"] or has["culvert"]) and has["collapse"]:
            detail = "structure_collapse"
        elif has["dangerous"] and (has["flood"] or has["stream"] or has["culvert"] or has["flow"]):
            detail = "dangerous_flow"
        elif has["culvert"] and (has["crossed"] or has["flow"] or has["flood"] or has["stream"]):
            detail = "culvert_overtopped"
        elif has["stream"] and (has["crossed"] or has["flood"] or has["flow"]):
            detail = "stream_overflow"
        elif (has["bridge"] or has["culvert"]) and has["damage"]:
            detail = "damaged_structure"
        elif has["flood"]:
            detail = "flooded_road"
        elif has["waterlog"]:
            detail = "waterlogging"
        elif has["tree"] and has["fell"]:
            detail = "fallen_tree"
        elif has["blocked"] or (has["traffic"] and has["road"]):
            detail = "traffic_stuck" if has["traffic"] else "road_blocked"
        elif has["rain"]:
            detail = "heavy_rain"

        intent = "question" if has["question"] and detail == "other" else "report"
        if has["question"] and detail != "other" and not has["fell"] and not has["crossed"] and "?" in t:
            # "Is the culvert road flooded?" -> question about an existing risk
            intent = "question"

        modifier = 0
        if has["higher"] or (detail == "heavy_rain" and has["heavy"]):
            modifier = 1
        if has["lower"]:
            modifier = -1

        location_key, location_text = self._location(t, has)

        hits = sum(1 for k in ("culvert", "bridge", "stream", "crossed", "flood", "waterlog", "wire", "tree", "fell",
                               "landslide", "blocked", "traffic", "rain", "damage", "dangerous", "flow") if has[k])
        confidence = 0.35 if detail == "other" else min(0.55 + 0.08 * hits, 0.86)
        if location_key or location_text:
            confidence = min(confidence + 0.04, 0.9)

        hazard_type = DETAIL_TO_TYPE[detail]
        return Extraction(
            intent=intent,
            hazard_type=hazard_type,
            hazard_detail=detail,
            description=_describe(detail, transcript),
            severity_modifier=modifier,
            location_key=location_key,
            location_text=location_text,
            people_at_risk=bool(has["people"]),
            confidence=round(confidence, 2),
            provider=self.name,
            matched_signals=signals,
        )

    @staticmethod
    def _location(t: str, has: dict) -> tuple[str | None, str]:
        key: str | None = None
        if has["culvert"]:
            key = "village_culvert_road"
        elif has["bridge"]:
            key = "river_bridge"
        elif has["school"]:
            key = "school_road"
        elif has["market"]:
            key = "market_area"
        elif has["hamlet"]:
            key = "east_hamlet"
        elif has["ghat"]:
            key = "ghat_road"
        elif has["main_road"] or (has["village"] and has["road"]):
            key = "main_village_road"
        text = ""
        m = _EN_LOC.search(t)
        if m:
            text = m.group(1).strip().title()
        return key, text


_DESCRIPTIONS = {
    "waterlogging": "Water has collected on the road",
    "flooded_road": "Floodwater reported on the road",
    "stream_overflow": "Stream is overflowing its banks",
    "culvert_overtopped": "Water has crossed over the culvert",
    "dangerous_flow": "Fast, dangerous water flow reported",
    "damaged_wire": "Damaged electrical wire reported",
    "wire_in_water": "Electrical wire lying in water",
    "pole_fallen": "Electric pole has fallen",
    "road_blocked": "Road is blocked",
    "traffic_stuck": "Traffic is stuck on the road",
    "fallen_tree": "A tree has fallen",
    "landslide": "Landslide or falling rocks reported",
    "heavy_rain": "Heavy rainfall reported",
    "damaged_structure": "Bridge or culvert appears damaged",
    "structure_collapse": "Bridge or culvert has collapsed",
    "other": "Local hazard reported",
}


def _describe(detail: str, transcript: str) -> str:
    base = _DESCRIPTIONS.get(detail, _DESCRIPTIONS["other"])
    t = transcript.lower()
    if detail in ("culvert_overtopped", "flooded_road", "stream_overflow") and any(
        w in t for w in ("traffic", "stuck", "ఆగిపో", "వాహనాలు", "जाम", "फंस", "वाहतूक")
    ):
        base += "; traffic is stuck"
    return base


# --------------------------------------------------------------------------- Claude

_SYSTEM = (
    "You extract structured hazard information from short voice reports made by villagers in India. "
    "Reports may be in English, Telugu, Hindi or Marathi, and may contain transcription errors. "
    "Pick the single most dangerous hazard described. Never invent details that were not said. "
    "Known demo-village landmarks: village_culvert_road (any culvert), main_village_road, east_hamlet, "
    "school_road, market_area, river_bridge, mandal_road, ghat_road. Use 'none' if no landmark matches. "
    "If the speaker is asking whether somewhere is safe rather than reporting, set intent to 'question'."
)


class AnthropicExtractor:
    name = "anthropic"

    def _fallback_extract(self, transcript: str, language: str, reason: str) -> Extraction:
        ext = self._fallback.extract(transcript, language)
        ext.provider = "rules_fallback"
        ext.provider_note = reason
        return ext

    def __init__(self, api_key: str, model: str):
        import anthropic  # imported lazily so the rules path never needs the SDK

        self._anthropic = anthropic
        self._client = anthropic.Anthropic(api_key=api_key, timeout=20.0, max_retries=1)
        self._model = model
        self._fallback = RuleBasedExtractor()

    def extract(self, transcript: str, language: str) -> Extraction:
        try:
            response = self._client.messages.parse(
                model=self._model,
                max_tokens=2048,
                system=_SYSTEM,
                output_config={"effort": "low"},
                messages=[{"role": "user", "content": f"Language code: {language}\nReport transcript:\n{transcript}"}],
                output_format=LLMHazardExtraction,
            )
            if response.stop_reason == "refusal" or response.parsed_output is None:
                log.warning("Claude returned no usable output (stop_reason=%s); using rules", response.stop_reason)
                return self._fallback_extract(transcript, language, f"AI returned no usable output ({response.stop_reason})")
            data = LLMHazardExtraction.model_validate(response.parsed_output.model_dump())
        except (self._anthropic.APIError, ValidationError, ValueError) as exc:
            log.warning("Claude extraction failed (%s); using rules", type(exc).__name__)
            return self._fallback_extract(transcript, language, f"AI unavailable ({type(exc).__name__})")

        location_key = data.location_key if data.location_key in GAZETTEER else None
        return Extraction(
            intent=data.intent,
            hazard_type=DETAIL_TO_TYPE[data.hazard_detail],
            hazard_detail=data.hazard_detail,
            description=data.description.strip() or _DESCRIPTIONS[data.hazard_detail],
            severity_modifier={"lower": -1, "normal": 0, "higher": 1}[data.severity_hint],
            location_key=location_key,
            location_text=data.location_text.strip(),
            people_at_risk=data.people_at_risk,
            confidence=round(min(max(data.confidence, 0.0), 0.95), 2),
            provider=self.name,
            model=self._model,
        )


def get_extractor() -> HazardExtractor:
    s = get_settings()
    if s.llm_enabled:
        return AnthropicExtractor(s.anthropic_api_key, s.anthropic_model)
    return RuleBasedExtractor()
