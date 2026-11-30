from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator

Lang = Literal["en", "te", "hi", "mr"]
RiskLevel = Literal["LOW", "MODERATE", "HIGH", "CRITICAL"]
VerificationStatus = Literal["single_report", "community_corroborated", "verified_hotspot"]


class AnalyzeRequest(BaseModel):
    transcript: str = Field(min_length=3, max_length=1000)
    language: Lang = "te"
    transcript_source: Literal["browser", "server", "manual", "demo_sample"] = "manual"
    location_mode: Literal["demo", "device"] = "demo"
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)

    @field_validator("transcript")
    @classmethod
    def strip(cls, v: str) -> str:
        v = " ".join(v.split())
        if len(v) < 3:
            raise ValueError("Transcript is too short")
        return v


class RiskFactorOut(BaseModel):
    label: str
    points: int
    simulated: bool = False


class LocalizedText(BaseModel):
    hazard_name: str = ""
    level_name: str = ""
    location: str = ""
    actions: list[str] = []
    summary: str = ""
    spoken: str


class Provenance(BaseModel):
    """Where each part of a result came from, so the UI never blurs live, AI and simulated data."""

    transcript_source: Literal["browser", "server", "manual", "demo_sample"] | str
    analysis: Literal["ai", "rules", "rules_fallback", "seed"]
    analysis_model: str | None = None
    analysis_note: str | None = None
    live_reports: int = 0
    demo_reports: int = 0
    rainfall: Literal["simulated", "live", "none"] = "simulated"


class NearbyRisk(BaseModel):
    id: int
    hazard_type: str
    hazard_detail: str
    risk_level: RiskLevel
    risk_score: int
    location_key: str | None
    location_text: str
    latitude: float
    longitude: float
    distance_km: float
    created_at: datetime
    verification_status: VerificationStatus
    corroboration_count: int
    description: str
    is_demo: bool
    localized: dict[Lang, LocalizedText]


class Analysis(BaseModel):
    intent: Literal["report", "question"]
    hazard_type: str
    hazard_detail: str
    description: str
    severity: Literal["low", "moderate", "high", "critical"]
    location_key: str | None
    location_text: str
    latitude: float | None
    longitude: float | None
    location_basis: Literal["landmark_in_speech", "device_location", "demo_location"]
    distance_km: float | None
    confidence: float = Field(ge=0, le=1)
    verification_status: VerificationStatus
    corroboration_count: int
    verification_explanation: str
    risk_level: RiskLevel
    risk_score: int = Field(ge=0, le=100)
    risk_factors: list[RiskFactorOut]
    risk_explanation: str
    recommended_actions: list[str]
    action_keys: list[str] = []
    localized: dict[Lang, LocalizedText]
    uses_simulated_data: bool
    data_notice: str | None
    analysis_provider: str
    provenance: Provenance
    nearby_risks: list[NearbyRisk] = []


class ReportOut(BaseModel):
    id: int
    created_at: datetime
    transcript: str
    language: Lang
    transcript_source: str
    hazard_type: str
    hazard_detail: str
    description: str
    severity: str
    location_key: str | None
    location_text: str
    latitude: float | None
    longitude: float | None
    distance_km: float | None
    confidence: float
    risk_level: RiskLevel
    risk_score: int
    risk_factors: list[RiskFactorOut]
    verification_status: VerificationStatus
    corroboration_count: int
    recommended_actions: list[str]
    localized: dict[Lang, LocalizedText]
    analysis_provider: str
    provenance: Provenance
    is_demo: bool
    is_mine: bool = False
    status: str


class ReportSubmission(BaseModel):
    saved: bool
    report: ReportOut | None
    analysis: Analysis


class AlertOut(BaseModel):
    id: str
    hazard_type: str
    risk_level: RiskLevel
    title: dict[Lang, str]
    location: dict[Lang, str]
    description: dict[Lang, str]
    actions: dict[Lang, list[str]]
    latitude: float
    longitude: float
    distance_km: float
    scope: Literal["near", "region"]
    created_at: datetime
    verification_status: VerificationStatus
    corroboration_count: int = 0
    source: str
    simulated: bool


class TranscriptionOut(BaseModel):
    text: str
    language: str
    provider: str


class TTSRequest(BaseModel):
    text: str = Field(min_length=1, max_length=1500)
    language: Lang


class ConfigOut(BaseModel):
    demo_mode: bool
    ai_provider: str
    stt_server_available: bool
    tts_server_available: bool
    tts_provider: str
    stt_provider: str
    demo_reset_enabled: bool
    demo_location: dict[str, float | str]
    languages: list[str]
