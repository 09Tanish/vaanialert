"""Rainfall signal. The MVP has no live weather feed, so this returns clearly labelled simulated data."""

from dataclasses import dataclass


@dataclass
class RainfallSignal:
    rain_mm_last_3h: float
    forecast: str
    simulated: bool
    source: str


def get_rainfall(lat: float, lon: float) -> RainfallSignal:
    # Deterministic so the demo is reproducible.
    return RainfallSignal(
        rain_mm_last_3h=46.0,
        forecast="Heavy rain likely for the next 3 hours",
        simulated=True,
        source="Simulated data for prototype demonstration",
    )
