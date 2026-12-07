"""Route generation via OSRM.

OSRM's `alternatives` option frequently returns fewer than three routes, so
when needed we synthesise additional *real* road routes by forcing the router
through via-points offset to either side of the corridor, keeping only
candidates that are meaningfully different and not absurdly long.
"""

from __future__ import annotations

import logging
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field

import requests
from django.conf import settings

from . import geo

log = logging.getLogger("routing")

ROUTE_COUNT = 3
MAX_DETOUR_RATIO = 1.6  # reject alternatives > 60% longer than the primary route
MAX_OVERLAP = 0.85  # reject alternatives sharing > 85% of their path with an existing one
# OSRM's public server only has a car profile. Commercial trucks are typically
# speed-governed, so no segment is driven faster than this (affects ETAs + travel time).
TRUCK_MAX_SPEED_MPH = 65.0


class RoutingError(Exception):
    pass


@dataclass
class RoadRoute:
    coords: list[tuple[float, float]]  # (lat, lon)
    seg_dist_mi: list[float]
    seg_time_s: list[float]
    distance_mi: float
    duration_s: float
    source: str  # "primary" | "osrm-alternative" | "via-waypoint"
    roads: list[tuple[float, str]] = field(default_factory=list)  # (start mile, road label)
    _samples: list[tuple[float, float]] | None = None

    @property
    def cum_dist(self) -> list[float]:
        return geo.cumulative(self.seg_dist_mi)

    @property
    def cum_time(self) -> list[float]:
        return geo.cumulative(self.seg_time_s)

    def samples(self) -> list[tuple[float, float]]:
        if self._samples is None:
            self._samples = geo.sample_every(self.coords, self.cum_dist, 2.0)
        return self._samples

    def road_at(self, mile: float) -> str:
        label = ""
        for start, name in self.roads:
            if start > mile:
                break
            label = name or label
        return label

    def summary_roads(self, limit: int = 3) -> list[str]:
        """Longest-travelled road labels, in order of first appearance."""
        totals: dict[str, float] = {}
        order: list[str] = []
        bounds = self.roads + [(self.distance_mi, "")]
        for (start, name), (end, _) in zip(bounds, bounds[1:]):
            if not name:
                continue
            if name not in totals:
                order.append(name)
                totals[name] = 0.0
            totals[name] += end - start
        top = sorted(totals, key=totals.get, reverse=True)[:limit]
        return [n for n in order if n in top]


def _session() -> requests.Session:
    s = requests.Session()
    s.headers["User-Agent"] = settings.HTTP_USER_AGENT
    return s


def _parse(route: dict, source: str) -> RoadRoute:
    coords = [(lat, lon) for lon, lat in route["geometry"]["coordinates"]]
    seg_dist: list[float] = []
    seg_time: list[float] = []
    roads: list[tuple[float, str]] = []
    mile = 0.0
    for leg in route["legs"]:
        ann = leg.get("annotation") or {}
        seg_dist.extend(d / geo.METERS_PER_MILE for d in ann.get("distance", []))
        seg_time.extend(ann.get("duration", []))
        for step in leg.get("steps", []):
            ref = (step.get("ref") or "").split(";")[0].strip()
            label = ref or (step.get("name") or "").strip()
            if label and (not roads or roads[-1][1] != label):
                roads.append((mile, label))
            mile += step.get("distance", 0) / geo.METERS_PER_MILE
    # Guard against annotation/geometry mismatch (shouldn't happen with overview=full).
    n = len(coords) - 1
    if len(seg_dist) != n or len(seg_time) != n:
        seg_dist = [
            geo.haversine_mi(*coords[i], *coords[i + 1]) for i in range(n)
        ]
        total_d = sum(seg_dist) or 1.0
        seg_time = [route["duration"] * d / total_d for d in seg_dist]
    seg_time = truck_segment_times(seg_dist, seg_time)
    return RoadRoute(
        coords=coords,
        seg_dist_mi=seg_dist,
        seg_time_s=seg_time,
        distance_mi=route["distance"] / geo.METERS_PER_MILE,
        duration_s=sum(seg_time),
        source=source,
        roads=roads,
    )


def truck_segment_times(seg_dist_mi: list[float], seg_time_s: list[float]) -> list[float]:
    """Slow any segment the car profile drives faster than TRUCK_MAX_SPEED_MPH."""
    return [max(t, d / TRUCK_MAX_SPEED_MPH * 3600) for d, t in zip(seg_dist_mi, seg_time_s)]


def _request(session: requests.Session, points: list[tuple[float, float]], alternatives: bool, detail: bool = True) -> list[dict]:
    """`detail=False` returns a simplified geometry only — cheap, used to screen via-point candidates."""
    path = ";".join(f"{lon:.6f},{lat:.6f}" for lat, lon in points)
    url = f"{settings.OSRM_BASE_URL}/route/v1/driving/{path}"
    params = {
        "overview": "full" if detail else "simplified",
        "geometries": "geojson",
        "annotations": "distance,duration" if detail else "false",
        "steps": "true" if detail else "false",
        "alternatives": "3" if alternatives else "false",
    }
    resp = session.get(url, params=params, timeout=settings.HTTP_TIMEOUT_SECONDS)
    if resp.status_code == 429:
        raise RoutingError("The routing service is rate-limiting requests. Please retry in a few seconds.")
    try:
        data = resp.json()
    except ValueError as exc:
        raise RoutingError(f"Routing service returned an invalid response (HTTP {resp.status_code}).") from exc
    if data.get("code") != "Ok":
        if data.get("code") in ("NoRoute", "NoSegment"):
            raise RoutingError("No drivable route found between these locations.")
        raise RoutingError(data.get("message") or f"Routing failed ({data.get('code')}).")
    return data["routes"]


def _is_distinct(candidate: RoadRoute, existing: list[RoadRoute]) -> bool:
    cs = candidate.samples()
    for other in existing:
        if geo.overlap_fraction(cs, other.samples()) > MAX_OVERLAP:
            return False
    return True


# Via-point candidates (fraction along the corridor, perpendicular offset), nearest first.
VIA_OFFSETS = ((0.5, 0.12), (0.5, -0.12), (0.35, 0.2), (0.65, -0.2), (0.5, 0.25), (0.5, -0.25))


def get_routes(origin: tuple[float, float], destination: tuple[float, float]) -> list[RoadRoute]:
    session = _session()
    vias = [geo.offset_point(*origin, *destination, along, perp) for along, perp in VIA_OFFSETS]

    def screen(via: tuple[float, float]) -> tuple[tuple[float, float], RoadRoute] | None:
        try:
            r = _request(session, [origin, via, destination], alternatives=False, detail=False)[0]
        except (RoutingError, requests.RequestException) as exc:
            log.info("via-point candidate failed: %s", exc)
            return None
        return via, _parse(r, "via-waypoint")

    # The main request (with OSRM alternatives) and the cheap via-point screening run in
    # parallel; the screening results are only used if OSRM returns < 3 distinct routes.
    with ThreadPoolExecutor(max_workers=4) as pool:
        main = pool.submit(_request, session, [origin, destination], True)
        screened = [pool.submit(screen, v) for v in vias]
        try:
            raw = main.result()
        except requests.RequestException as exc:
            for f in screened:
                f.cancel()
            raise RoutingError("Could not reach the routing service. Check your connection and retry.") from exc

        routes: list[RoadRoute] = []
        for i, r in enumerate(raw):
            rr = _parse(r, "primary" if i == 0 else "osrm-alternative")
            if not routes or _is_distinct(rr, routes):
                routes.append(rr)
        if len(routes) >= ROUTE_COUNT:
            for f in screened:
                f.cancel()
            return routes[:ROUTE_COUNT]
        candidates = [res for f in screened if (res := f.result()) is not None]

    primary = routes[0]
    candidates.sort(key=lambda c: c[1].duration_s)
    chosen: list[tuple[tuple[float, float], RoadRoute]] = []
    for via, cand in candidates:
        if len(routes) + len(chosen) == ROUTE_COUNT:
            break
        if cand.distance_mi > primary.distance_mi * MAX_DETOUR_RATIO or _has_backtrack(cand):
            continue
        if _is_distinct(cand, routes + [c for _, c in chosen]):
            chosen.append((via, cand))
    if len(routes) + len(chosen) < ROUTE_COUNT:
        # Relax the distinctness requirement rather than return fewer than three options.
        for via, cand in candidates:
            if len(routes) + len(chosen) == ROUTE_COUNT:
                break
            if (via, cand) not in chosen and all(abs(cand.distance_mi - r.distance_mi) > 0.5 for r in routes + [c for _, c in chosen]):
                chosen.append((via, cand))
    if len(routes) + len(chosen) < ROUTE_COUNT:
        raise RoutingError(
            f"Only {len(routes) + len(chosen)} distinct route(s) could be found between these locations. "
            "Try locations that are further apart."
        )

    # Fetch full detail (per-segment durations, road names) only for the chosen candidates.
    def detail(via: tuple[float, float]) -> RoadRoute:
        return _parse(_request(session, [origin, via, destination], alternatives=False)[0], "via-waypoint")

    try:
        with ThreadPoolExecutor(max_workers=2) as pool:
            routes += list(pool.map(detail, [via for via, _ in chosen]))
    except requests.RequestException as exc:
        raise RoutingError("Could not reach the routing service. Check your connection and retry.") from exc
    return routes


def _has_backtrack(route: RoadRoute) -> bool:
    """Detect a via-point 'spur' (drive out and back on the same road)."""
    s = route.samples()
    if len(s) < 10:
        return False
    # If a point in the second half re-visits a point from the first half closely, it's a spur.
    window = max(3, len(s) // 20)
    for i in range(len(s)):
        for j in range(i + window, min(len(s), i + window * 4)):
            if geo.haversine_mi(*s[i], *s[j]) < 0.3:
                return True
    return False
