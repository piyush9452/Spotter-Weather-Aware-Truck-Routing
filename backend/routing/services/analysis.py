"""Route analysis pipeline.

1. Fetch three road routes (OSRM).
2. Place checkpoints every N miles along each route (10 / 25 / 50).
3. Estimate the arrival time at every checkpoint from OSRM segment durations.
4. Look up the hourly forecast at each checkpoint *for its arrival hour*.
5. Classify wind / rain / snow / load risk using the assignment thresholds.
6. Aggregate per-route risk miles and rank routes with the required priority:
   fewest severe-risk miles → fewest high-risk miles → lowest average risk →
   shortest travel time.

Steps 4–6 are repeated for every departure delay between 0 and 48 hours so the
UI's forecast slider shows the scoring engine's real output for each hour,
not a client-side approximation.
"""

from __future__ import annotations

import logging
import math
from dataclasses import dataclass
from datetime import datetime

from django.conf import settings

from . import geo, routing, weather
from .risk import RISK_LABELS, Risk, assess

log = logging.getLogger("routing")

ROUTE_IDS = ("A", "B", "C")
ALLOWED_INTERVALS = (10, 25, 50)


@dataclass
class Place:
    name: str
    lat: float
    lon: float


@dataclass
class Checkpoint:
    index: int
    lat: float
    lon: float
    mile: float
    eta_s: float
    represented_mi: float  # half of the gap to each neighbour
    road: str


def place_checkpoints(route: routing.RoadRoute, interval_mi: int) -> list[Checkpoint]:
    cum_d, cum_t = route.cum_dist, route.cum_time
    total = cum_d[-1]
    # Origin, then every `interval_mi`, always ending exactly at the destination.
    marks = [float(i * interval_mi) for i in range(int(total // interval_mi) + 1)]
    if len(marks) > 1 and total - marks[-1] < 0.25:
        marks[-1] = total
    else:
        marks.append(total)
    cps: list[Checkpoint] = []
    for i, m in enumerate(marks):
        lat, lon, secs = geo.interpolate_along(route.coords, cum_d, cum_t, m)
        prev_gap = m - marks[i - 1] if i > 0 else 0.0
        next_gap = marks[i + 1] - m if i < len(marks) - 1 else 0.0
        cps.append(
            Checkpoint(
                index=i,
                lat=lat,
                lon=lon,
                mile=m,
                eta_s=secs,
                represented_mi=(prev_gap + next_gap) / 2,
                road=route.road_at(m),
            )
        )
    return cps


def _r(x: float | None, nd: int = 2) -> float | None:
    return None if x is None else round(float(x), nd)


def summarize(cps: list[dict], hour: int) -> dict:
    """Aggregate a route's risk for one departure offset."""
    miles = {int(r): 0.0 for r in Risk}
    unknown_mi = 0.0
    weighted = 0.0
    known_mi = 0.0
    max_level = None
    maxima = {"wind": (None, None), "gust": (None, None), "rain": (None, None), "snow": (None, None)}
    severe_cps = high_cps = 0
    for cp in cps:
        f = cp["forecast"]
        level = f["risk"][hour]
        w = cp["represented_miles"]
        if level is None:
            unknown_mi += w
            continue
        miles[level] += w
        weighted += level * w
        known_mi += w
        max_level = level if max_level is None else max(max_level, level)
        if level >= Risk.SEVERE:
            severe_cps += 1
        elif level == Risk.HIGH:
            high_cps += 1
        for key in maxima:
            v = f[key][hour]
            if v is not None and (maxima[key][0] is None or v > maxima[key][0]):
                maxima[key] = (v, cp["index"])
    avg = weighted / known_mi if known_mi else 0.0
    return {
        "severe_miles": round(miles[Risk.SEVERE] + miles[Risk.NO_TRAVEL], 1),
        "no_travel_miles": round(miles[Risk.NO_TRAVEL], 1),
        "high_miles": round(miles[Risk.HIGH], 1),
        "moderate_miles": round(miles[Risk.MODERATE], 1),
        "low_miles": round(miles[Risk.LOW], 1),
        "unknown_miles": round(unknown_mi, 1),
        "avg_risk": round(avg, 3),
        "max_risk": max_level,
        "severe_checkpoints": severe_cps,
        "high_checkpoints": high_cps,
        "max_wind": _r(maxima["wind"][0], 1),
        "max_wind_cp": maxima["wind"][1],
        "max_gust": _r(maxima["gust"][0], 1),
        "max_rain": _r(maxima["rain"][0], 3),
        "max_rain_cp": maxima["rain"][1],
        "max_snow": _r(maxima["snow"][0], 3),
        "max_snow_cp": maxima["snow"][1],
        "conditions": _conditions(maxima),
    }


def _conditions(maxima: dict) -> list[str]:
    wind, rain, snow = maxima["wind"][0], maxima["rain"][0], maxima["snow"][0]
    parts = []
    if snow and snow >= 0.01:
        parts.append(f"Snow up to {snow:.2f} in/hr")
    if rain and rain >= 0.01:
        parts.append(f"Rain up to {rain:.2f} in/hr")
    if wind is not None and wind >= 15:
        parts.append(f"Winds up to {wind:.0f} mph")
    if not parts:
        parts.append(
            f"Dry, light winds (max {wind:.0f} mph)" if wind is not None else "Forecast unavailable"
        )
    return parts


def rank_key(route: dict, hour: int) -> tuple:
    """Assignment priority: severe miles → high miles → avg risk → travel time."""
    s = route["summaries"][hour]
    return (s["severe_miles"], s["high_miles"], s["avg_risk"], route["duration_hours"])


CRITERIA = (
    ("severe_miles", "severe-risk miles"),
    ("high_miles", "high-risk miles"),
    ("avg_risk", "average risk"),
    ("duration_hours", "travel time"),
)


def _value(route: dict, hour: int, key: str) -> float:
    return route["duration_hours"] if key == "duration_hours" else route["summaries"][hour][key]


def _fmt(key: str, value: float) -> str:
    if key == "duration_hours":
        return _fmt_duration(value)
    if key == "avg_risk":
        return f"{value:.2f}"
    return f"{value:,.1f} mi"


def _fmt_duration(hours: float) -> str:
    total_min = round(abs(hours) * 60)
    h, m = divmod(total_min, 60)
    return f"{h}h {m:02d}m" if h else f"{m}m"


def recommend(routes: list[dict], hour: int) -> dict:
    ranked = sorted(routes, key=lambda r: rank_key(r, hour))
    best = ranked[0]
    fastest = min(routes, key=lambda r: r["duration_hours"])
    comparisons = []
    for other in ranked[1:]:
        decided_by = None
        for key, label in CRITERIA:
            a, b = _value(best, hour, key), _value(other, hour, key)
            if a != b:
                decided_by = key
                break
        diff = {
            key: round(_value(other, hour, key) - _value(best, hour, key), 3)
            for key, _ in CRITERIA
        }
        if decided_by:
            a, b = _value(best, hour, decided_by), _value(other, hour, decided_by)
            oid = other["id"]
            if decided_by == "duration_hours":
                sentence = f"Same weather exposure as Route {oid}, and {_fmt_duration(b - a)} faster."
            elif decided_by == "avg_risk":
                sentence = (
                    f"Same severe- and high-risk mileage as Route {oid}, but lower average risk "
                    f"({_fmt(decided_by, a)} vs {_fmt(decided_by, b)})."
                )
            elif decided_by == "high_miles":
                sentence = (
                    f"Same severe-risk mileage as Route {oid}, but {_fmt(decided_by, b - a)} fewer high-risk miles "
                    f"({_fmt(decided_by, a)} vs {_fmt(decided_by, b)})."
                )
            else:
                sentence = (
                    f"{_fmt(decided_by, b - a)} fewer severe-risk miles than Route {oid} "
                    f"({_fmt(decided_by, a)} vs {_fmt(decided_by, b)})."
                )
        else:
            sentence = f"Identical on every criterion to Route {other['id']}; listed first by route order."
        comparisons.append({"route_id": other["id"], "decided_by": decided_by, "sentence": sentence, "delta": diff})

    s = best["summaries"][hour]
    time_delta_h = round(best["duration_hours"] - fastest["duration_hours"], 3)
    if best["id"] == fastest["id"]:
        time_note = "It is also the fastest of the three routes."
    else:
        time_note = (
            f"It takes {_fmt_duration(time_delta_h)} longer than the fastest option (Route {fastest['id']}), "
            "a trade-off for lower weather exposure."
        )

    if s["no_travel_miles"] > 0:
        headline = f"Route {best['id']} has the lowest exposure, but No Travel conditions remain"
        verdict = "caution"
    elif s["severe_miles"] > 0:
        headline = f"Route {best['id']} minimises severe weather exposure"
        verdict = "caution"
    elif s["high_miles"] > 0:
        headline = f"Route {best['id']} avoids severe weather with the least high-risk driving"
        verdict = "moderate"
    else:
        headline = f"Route {best['id']} is the safest option, with no high or severe risk"
        verdict = "clear"

    return {
        "route_id": best["id"],
        "ranking": [r["id"] for r in ranked],
        "verdict": verdict,
        "headline": headline,
        "time_note": time_note,
        "time_delta_vs_fastest_hours": time_delta_h,
        "fastest_route_id": fastest["id"],
        "comparisons": comparisons,
        "metrics": {
            "severe_miles": s["severe_miles"],
            "no_travel_miles": s["no_travel_miles"],
            "high_miles": s["high_miles"],
            "avg_risk": s["avg_risk"],
            "duration_hours": best["duration_hours"],
        },
    }


def best_departure(routes: list[dict], recs: list[dict]) -> dict | None:
    """Earliest departure offset whose recommended route scores best overall."""
    def key(h: int):
        best = next(r for r in routes if r["id"] == recs[h]["route_id"])
        k = rank_key(best, h)
        return (k[0], k[1], k[2], h)

    hours = range(len(recs))
    h = min(hours, key=key)
    if key(h)[:3] >= key(0)[:3]:
        return None  # leaving now is already as good as it gets
    return {
        "offset_hours": h,
        "route_id": recs[h]["route_id"],
        "metrics": recs[h]["metrics"],
        "now_metrics": recs[0]["metrics"],
    }


def sample(series: weather.HourlySeries, ts: float) -> tuple | None:
    """Weather at a timestamp: (wind, gust, rain, snow, temp, code), or None if unavailable.

    Wind/temperature/code use the nearest hour; rain and snow use the hourly total that
    covers the timestamp (see HourlySeries.accum_index).
    """
    i, j = series.instant_index(ts), series.accum_index(ts)
    if i is None or j is None:
        return None
    wind, rain, snow = series.wind[i], series.rain[j], series.snow[j]
    if wind is None or rain is None or snow is None:
        return None
    return wind, series.gust[i], rain, snow, series.temp[i], series.code[i]


def run_analysis(origin: Place, destination: Place, departure: datetime, load_lbs: float, interval_mi: int) -> dict:
    window = settings.FORECAST_WINDOW_HOURS
    road_routes = routing.get_routes((origin.lat, origin.lon), (destination.lat, destination.lon))
    dep_ts = int(departure.timestamp())

    per_route_cps = [place_checkpoints(rr, interval_mi) for rr in road_routes]
    max_eta = max(cps[-1].eta_s for cps in per_route_cps)
    points = [(cp.lat, cp.lon) for cps in per_route_cps for cp in cps]
    field = weather.get_hourly(points, dep_ts, dep_ts + window * 3600 + int(math.ceil(max_eta)))

    routes: list[dict] = []
    for rid, rr, cps in zip(ROUTE_IDS, road_routes, per_route_cps):
        cp_dicts = []
        for cp in cps:
            series = field.at(cp.lat, cp.lon)
            # `forecast`: conditions when the truck reaches this checkpoint, for a departure
            # delayed by h hours (h = 0..window). This drives all scoring.
            fc = {k: [] for k in ("wind", "gust", "rain", "snow", "temp", "code", "risk", "weather_risk")}
            # `snapshot`: conditions at this checkpoint at clock time departure + h, independent
            # of the truck's position — a plain corridor forecast for the heatmap.
            snap = {k: [] for k in ("wind", "rain", "snow", "risk")}
            components = []
            for h in range(window + 1):
                vals = sample(series, dep_ts + h * 3600 + cp.eta_s)
                if vals is None:
                    for k in fc:
                        fc[k].append(None)
                    components.append("----")
                else:
                    wind, gust, rain, snow, temp, code = vals
                    a = assess(wind, rain, snow, load_lbs)
                    fc["wind"].append(_r(wind, 1))
                    fc["gust"].append(_r(gust, 1))
                    fc["rain"].append(_r(rain, 3))
                    fc["snow"].append(_r(snow, 3))
                    fc["temp"].append(_r(temp, 0))
                    fc["code"].append(code)
                    fc["risk"].append(int(a.overall))
                    fc["weather_risk"].append(int(a.weather))
                    components.append(f"{int(a.wind)}{int(a.rain)}{int(a.snow)}{int(a.load)}")
                sv = sample(series, dep_ts + h * 3600)
                if sv is None:
                    for k in snap:
                        snap[k].append(None)
                else:
                    snap["wind"].append(_r(sv[0], 1))
                    snap["rain"].append(_r(sv[2], 3))
                    snap["snow"].append(_r(sv[3], 3))
                    snap["risk"].append(int(assess(sv[0], sv[2], sv[3], load_lbs).overall))
            fc["components"] = "".join(components)
            cp_dicts.append(
                {
                    "index": cp.index,
                    "lat": round(cp.lat, 5),
                    "lon": round(cp.lon, 5),
                    "mile": round(cp.mile, 1),
                    "segment_miles": round(cp.mile - cps[cp.index - 1].mile, 1) if cp.index else 0.0,
                    "represented_miles": round(cp.represented_mi, 2),
                    "eta_hours": round(cp.eta_s / 3600, 3),
                    "road": cp.road,
                    "forecast": fc,
                    "snapshot": snap,
                }
            )
        route = {
            "id": rid,
            "name": f"Route {rid}",
            "via": rr.summary_roads(),
            "source": rr.source,
            "distance_miles": round(rr.distance_mi, 1),
            "duration_hours": round(rr.duration_s / 3600, 3),
            "geometry": geo.thin_polyline(rr.coords),
            "checkpoints": cp_dicts,
        }
        route["summaries"] = [summarize(cp_dicts, h) for h in range(window + 1)]
        routes.append(route)

    recs = [recommend(routes, h) for h in range(window + 1)]
    return {
        "request": {
            "origin": origin.__dict__,
            "destination": destination.__dict__,
            "departure": departure.isoformat(),
            "departure_unix": dep_ts,
            "load_lbs": load_lbs,
            "interval_miles": interval_mi,
        },
        "forecast_window_hours": window,
        "risk_labels": {int(k): v for k, v in RISK_LABELS.items()},
        "routes": routes,
        "recommendations": recs,
        "best_departure": best_departure(routes, recs),
        "sources": {
            "routing": f"OSRM, truck speed capped at {routing.TRUCK_MAX_SPEED_MPH:.0f} mph",
            "weather": "Open-Meteo hourly forecast",
            "weather_grid_deg": field.grid,
        },
    }
