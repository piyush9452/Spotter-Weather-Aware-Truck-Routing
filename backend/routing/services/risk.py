"""Weather risk classification.

All thresholds below are taken verbatim from the assignment specification.
They are intentionally expressed as data so they can be served to the
frontend (legend, helper text) and unit-tested in one place.
"""

from __future__ import annotations

from dataclasses import dataclass
from enum import IntEnum


class Risk(IntEnum):
    LOW = 0
    MODERATE = 1
    HIGH = 2
    SEVERE = 3
    NO_TRAVEL = 4

    @property
    def label(self) -> str:
        return RISK_LABELS[self]


RISK_LABELS = {
    Risk.LOW: "Low",
    Risk.MODERATE: "Moderate",
    Risk.HIGH: "High",
    Risk.SEVERE: "Severe",
    Risk.NO_TRAVEL: "No Travel",
}


def classify_wind(mph: float) -> Risk:
    """Wind: <25 Low, 25-34 Moderate, 35-44 High, 45-54 Severe, >=55 No Travel."""
    if mph >= 55:
        return Risk.NO_TRAVEL
    if mph >= 45:
        return Risk.SEVERE
    if mph >= 35:
        return Risk.HIGH
    if mph >= 25:
        return Risk.MODERATE
    return Risk.LOW


def classify_rain(in_per_hr: float) -> Risk:
    """Rain: <0.10 Low, 0.10-0.25 Moderate, 0.25-0.50 High, 0.50-1.00 Severe, >1.00 No Travel."""
    if in_per_hr > 1.00:
        return Risk.NO_TRAVEL
    if in_per_hr >= 0.50:
        return Risk.SEVERE
    if in_per_hr >= 0.25:
        return Risk.HIGH
    if in_per_hr >= 0.10:
        return Risk.MODERATE
    return Risk.LOW


def classify_snow(in_per_hr: float) -> Risk:
    """Snow: <0.5 Low, 0.5-1.0 Moderate, 1.0-2.0 High, 2.0-3.0 Severe, >3.0 No Travel."""
    if in_per_hr > 3.0:
        return Risk.NO_TRAVEL
    if in_per_hr >= 2.0:
        return Risk.SEVERE
    if in_per_hr >= 1.0:
        return Risk.HIGH
    if in_per_hr >= 0.5:
        return Risk.MODERATE
    return Risk.LOW


def classify_load(wind_mph: float, load_lbs: float) -> Risk:
    """Load-weight wind rules.

    - Wind >= 55 mph: No Travel for any load.
    - Wind 45-54 mph and load > 30,000 lb: No Travel.
    - Wind 35-44 mph and load > 40,000 lb: Severe.
    Returns LOW when no load rule applies.
    """
    if wind_mph >= 55:
        return Risk.NO_TRAVEL
    if wind_mph >= 45 and load_lbs > 30_000:
        return Risk.NO_TRAVEL
    if wind_mph >= 35 and load_lbs > 40_000:
        return Risk.SEVERE
    return Risk.LOW


@dataclass(frozen=True)
class RiskAssessment:
    wind: Risk
    rain: Risk
    snow: Risk
    load: Risk
    weather: Risk  # worst of wind / rain / snow (load ignored)
    overall: Risk  # weather risk escalated by load rules
    drivers: tuple[str, ...]  # which factors set the overall level

    def as_dict(self) -> dict:
        return {
            "wind": int(self.wind),
            "rain": int(self.rain),
            "snow": int(self.snow),
            "load": int(self.load),
            "weather": int(self.weather),
            "overall": int(self.overall),
            "drivers": list(self.drivers),
        }


def assess(wind_mph: float, rain_in_hr: float, snow_in_hr: float, load_lbs: float) -> RiskAssessment:
    wind = classify_wind(wind_mph)
    rain = classify_rain(rain_in_hr)
    snow = classify_snow(snow_in_hr)
    load = classify_load(wind_mph, load_lbs)
    weather = max(wind, rain, snow)
    overall = max(weather, load)
    drivers: tuple[str, ...] = ()
    if overall > Risk.LOW:
        drivers = tuple(
            name
            for name, level in (("wind", wind), ("rain", rain), ("snow", snow), ("load", load))
            if level == overall
        )
    return RiskAssessment(wind, rain, snow, load, weather, overall, drivers)


def thresholds_table() -> dict:
    """Human-readable thresholds served to the UI (legend / helper text)."""
    return {
        "levels": [{"value": int(r), "label": r.label} for r in Risk],
        "wind_mph": [
            {"level": 0, "range": "< 25"},
            {"level": 1, "range": "25 – 34"},
            {"level": 2, "range": "35 – 44"},
            {"level": 3, "range": "45 – 54"},
            {"level": 4, "range": "≥ 55"},
        ],
        "rain_in_hr": [
            {"level": 0, "range": "< 0.10"},
            {"level": 1, "range": "0.10 – 0.25"},
            {"level": 2, "range": "0.25 – 0.50"},
            {"level": 3, "range": "0.50 – 1.00"},
            {"level": 4, "range": "> 1.00"},
        ],
        "snow_in_hr": [
            {"level": 0, "range": "< 0.5"},
            {"level": 1, "range": "0.5 – 1.0"},
            {"level": 2, "range": "1.0 – 2.0"},
            {"level": 3, "range": "2.0 – 3.0"},
            {"level": 4, "range": "> 3.0"},
        ],
        "load_rules": [
            "Wind ≥ 55 mph: No Travel for any load",
            "Wind 45–54 mph and load > 30,000 lb: No Travel",
            "Wind 35–44 mph and load > 40,000 lb: Severe",
        ],
    }
