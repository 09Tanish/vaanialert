from datetime import datetime, timezone

from sqlalchemy import JSON, Boolean, DateTime, Float, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.database.session import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Report(Base):
    __tablename__ = "reports"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)

    transcript: Mapped[str] = mapped_column(Text)
    language: Mapped[str] = mapped_column(String(8), default="en")
    transcript_source: Mapped[str] = mapped_column(String(32), default="manual")

    hazard_type: Mapped[str] = mapped_column(String(32), index=True)
    hazard_detail: Mapped[str] = mapped_column(String(48), default="")
    description: Mapped[str] = mapped_column(Text, default="")
    severity: Mapped[str] = mapped_column(String(16), default="moderate")
    location_key: Mapped[str | None] = mapped_column(String(64), nullable=True)
    location_text: Mapped[str] = mapped_column(String(200), default="")
    latitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    longitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    confidence: Mapped[float] = mapped_column(Float, default=0.5)

    risk_level: Mapped[str] = mapped_column(String(16), default="MODERATE")
    risk_score: Mapped[int] = mapped_column(Integer, default=0)
    risk_factors: Mapped[list] = mapped_column(JSON, default=list)
    verification_status: Mapped[str] = mapped_column(String(32), default="single_report")
    corroboration_count: Mapped[int] = mapped_column(Integer, default=0)
    action_keys: Mapped[list] = mapped_column(JSON, default=list)

    analysis_provider: Mapped[str] = mapped_column(String(32), default="rules")
    analysis_model: Mapped[str | None] = mapped_column(String(64), nullable=True)
    supporting_demo_count: Mapped[int] = mapped_column(Integer, default=0)
    rainfall_simulated: Mapped[bool] = mapped_column(Boolean, default=True)
    client_id: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False, index=True)
    status: Mapped[str] = mapped_column(String(16), default="active")


class Alert(Base):
    __tablename__ = "alerts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    hazard_type: Mapped[str] = mapped_column(String(32))
    risk_level: Mapped[str] = mapped_column(String(16))
    title: Mapped[dict] = mapped_column(JSON, default=dict)  # lang -> text
    location_key: Mapped[str | None] = mapped_column(String(64), nullable=True)
    location_text: Mapped[str] = mapped_column(String(200), default="")
    latitude: Mapped[float] = mapped_column(Float)
    longitude: Mapped[float] = mapped_column(Float)
    description: Mapped[dict] = mapped_column(JSON, default=dict)  # lang -> text
    action_keys: Mapped[list] = mapped_column(JSON, default=list)
    source: Mapped[str] = mapped_column(String(48), default="simulated")
    verification_status: Mapped[str] = mapped_column(String(32), default="single_report")
    is_demo: Mapped[bool] = mapped_column(Boolean, default=True)
