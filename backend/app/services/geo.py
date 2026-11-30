"""Geography helpers and the demo-village gazetteer (Lakshmipuram, Nalgonda — prototype data)."""

import math

from app.core.config import get_settings

# Approximate coordinates of named places in the demo village. Used to place a report when
# the speaker names a known landmark and the app is in demo-location mode.
GAZETTEER: dict[str, tuple[float, float]] = {
    "village_culvert_road": (17.0640, 79.2700),
    "school_road": (17.0545, 79.2620),
    "market_area": (17.0520, 79.2720),
    "main_village_road": (17.0770, 79.2751),
    "river_bridge": (17.0450, 79.2850),
    "east_hamlet": (17.0600, 79.2960),
    "mandal_road": (17.0900, 79.2500),
    "ghat_road": (17.1500, 79.3800),
    "nalgonda_town": (17.0575, 79.2671 + 0.30),
}


def demo_location() -> tuple[float, float]:
    s = get_settings()
    return s.demo_lat, s.demo_lon


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))
