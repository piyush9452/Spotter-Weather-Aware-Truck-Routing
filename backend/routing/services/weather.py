"""Hourly forecast retrieval from Open-Meteo (no API key required).

Units requested: wind in mph, precipitation/snowfall in inches. Open-Meteo's
hourly `rain`, `showers` and `snowfall` are totals for the preceding hour, so
they are used directly as in/hr intensities.
"""

from __future__ import annotations

import logging
import math
import time
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from datetime import datetime, timezone

import requests
from django.conf import settings
from django.core.cache import cache

log = logging.getLogger("routing")

HOURLY_VARS = "wind_speed_10m,wind_gusts_10m,rain,showers,snowfall,temperature_2m,weather_code"
BATCH_SIZE = 60
CACHE_SECONDS = 15 * 60
# Checkpoints are snapped to a lat/lon grid so nearby checkpoints share one forecast
# lookup. The finest grid whose unique-point count fits MAX_FORECAST_POINTS is used, which
# keeps a single analysis inside Open-Meteo's free-tier rate limit (~600 locations/min)
# even for coast-to-coast trips at 10-mile spacing. Each checkpoint still gets its own
# arrival-hour lookup; only the spatial lookup is shared.
GRIDS_DEG = (0.05, 0.1, 0.15, 0.2, 0.25, 0.35, 0.5)
MAX_FORECAST_POINTS = 480


class WeatherError(Exception):
    pass


@dataclass
class HourlySeries:
    start_unix: int  # first hour (UTC, on the hour)
    wind: list[float | None]
    gust: list[float | None]
    rain: list[float | None]  # rain + showers, in/hr
    snow: list[float | None]  # in/hr
    temp: list[float | None]  # °F
    code: list[int | None]  # WMO weather code

    def _valid(self, idx: int) -> int | None:
        return idx if 0 <= idx < len(self.wind) else None

    def instant_index(self, unix_ts: float) -> int | None:
        """Nearest hour — for instantaneous values (wind, temperature, weather code)."""
        return self._valid(round((unix_ts - self.start_unix) / 3600))

    def accum_index(self, unix_ts: float) -> int | None:
        """Hour whose preceding-hour total covers the timestamp — for rain and snowfall.

        Open-Meteo labels hourly precipitation with the hour it *ends*, so an arrival at
        14:20 falls in the 15:00 value (14:00–15:00).
        """
        return self._valid(math.ceil((unix_ts - self.start_unix) / 3600 - 1e-9))


def snap(lat: float, lon: float, grid: float) -> tuple[float, float]:
    return round(round(lat / grid) * grid, 4), round(round(lon / grid) * grid, 4)


def choose_grid(points: list[tuple[float, float]]) -> float:
    for g in GRIDS_DEG:
        if len({snap(*p, g) for p in points}) <= MAX_FORECAST_POINTS:
            return g
    return GRIDS_DEG[-1]


@dataclass
class WeatherField:
    grid: float
    series: dict[tuple[float, float], HourlySeries]

    def at(self, lat: float, lon: float) -> HourlySeries:
        return self.series[snap(lat, lon, self.grid)]


def _iso_hour(ts: int) -> str:
    return datetime.fromtimestamp(ts, tz=timezone.utc).strftime("%Y-%m-%dT%H:%M")


def _fetch_batch(session: requests.Session, points: list[tuple[float, float]], start: int, end: int) -> list[HourlySeries]:
    params = {
        "latitude": ",".join(f"{p[0]:.4f}" for p in points),
        "longitude": ",".join(f"{p[1]:.4f}" for p in points),
        "hourly": HOURLY_VARS,
        "wind_speed_unit": "mph",
        "precipitation_unit": "inch",
        "temperature_unit": "fahrenheit",
        "timeformat": "unixtime",
        "timezone": "GMT",
        "start_hour": _iso_hour(start),
        "end_hour": _iso_hour(end),
    }
    last_exc: Exception | None = None
    for attempt in range(3):
        try:
            resp = session.get(settings.OPEN_METEO_URL, params=params, timeout=settings.HTTP_TIMEOUT_SECONDS)
        except requests.RequestException as exc:
            last_exc = exc
            time.sleep(0.8 * (attempt + 1))
            continue
        if resp.status_code == 429:
            last_exc = WeatherError("Weather service rate limit reached. Please retry in a minute.")
            time.sleep(1.5 * (attempt + 1))
            continue
        try:
            data = resp.json()
        except ValueError as exc:
            raise WeatherError(f"Weather service returned an invalid response (HTTP {resp.status_code}).") from exc
        if resp.status_code != 200 or (isinstance(data, dict) and data.get("error")):
            reason = data.get("reason") if isinstance(data, dict) else None
            raise WeatherError(f"Weather service error: {reason or resp.status_code}")
        items = data if isinstance(data, list) else [data]
        out = []
        for item in items:
            h = item["hourly"]
            rain = [
                None if r is None and s is None else round((r or 0) + (s or 0), 3)
                for r, s in zip(h["rain"], h["showers"])
            ]
            out.append(
                HourlySeries(
                    start_unix=int(h["time"][0]),
                    wind=h["wind_speed_10m"],
                    gust=h["wind_gusts_10m"],
                    rain=rain,
                    snow=h["snowfall"],
                    temp=h["temperature_2m"],
                    code=h["weather_code"],
                )
            )
        return out
    if isinstance(last_exc, WeatherError):
        raise last_exc
    raise WeatherError("Could not reach the weather service. Check your connection and retry.") from last_exc


def get_hourly(points: list[tuple[float, float]], start_unix: int, end_unix: int) -> WeatherField:
    """Fetch hourly series for every (grid-snapped) point covering [start_unix, end_unix]."""
    start = start_unix - start_unix % 3600
    end = end_unix - end_unix % 3600 + 3600
    grid = choose_grid(points)
    unique = sorted({snap(*p, grid) for p in points})
    result: dict[tuple[float, float], HourlySeries] = {}
    missing: list[tuple[float, float]] = []
    for p in unique:
        cached = cache.get(f"wx:{p[0]}:{p[1]}:{start}:{end}")
        if cached is not None:
            result[p] = cached
        else:
            missing.append(p)

    if missing:
        session = requests.Session()
        session.headers["User-Agent"] = settings.HTTP_USER_AGENT
        batches = [missing[i : i + BATCH_SIZE] for i in range(0, len(missing), BATCH_SIZE)]
        with ThreadPoolExecutor(max_workers=3) as pool:
            fetched = list(pool.map(lambda b: _fetch_batch(session, b, start, end), batches))
        for batch, series_list in zip(batches, fetched):
            for p, series in zip(batch, series_list):
                result[p] = series
                cache.set(f"wx:{p[0]}:{p[1]}:{start}:{end}", series, CACHE_SECONDS)
    log.info("weather: %d unique points on %.2f° grid (%d fetched)", len(unique), grid, len(missing))
    return WeatherField(grid=grid, series=result)


def provider_status() -> dict:
    """Lightweight health probe for the status indicator (cached for 2 minutes)."""
    cached = cache.get("wx:status")
    if cached:
        return cached
    started = time.monotonic()
    try:
        resp = requests.get(
            settings.OPEN_METEO_URL,
            params={"latitude": 39.74, "longitude": -104.99, "current": "wind_speed_10m", "timeformat": "unixtime"},
            timeout=6,
            headers={"User-Agent": settings.HTTP_USER_AGENT},
        )
        ok = resp.status_code == 200
        status = {
            "status": "operational" if ok else "degraded",
            "latency_ms": round((time.monotonic() - started) * 1000),
            "updated_at": int(resp.json().get("current", {}).get("time", time.time())) if ok else None,
        }
    except (requests.RequestException, ValueError):
        status = {"status": "offline", "latency_ms": None, "updated_at": None}
    status["checked_at"] = int(time.time())
    status["provider"] = "Open-Meteo"
    cache.set("wx:status", status, 120)
    return status
