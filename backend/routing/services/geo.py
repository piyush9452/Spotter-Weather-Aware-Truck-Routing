"""Small, dependency-free geometry helpers (haversine, interpolation, overlap)."""

from __future__ import annotations

import math
from bisect import bisect_left

EARTH_RADIUS_MI = 3958.7613
METERS_PER_MILE = 1609.344


def haversine_mi(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = p2 - p1
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * EARTH_RADIUS_MI * math.asin(min(1.0, math.sqrt(a)))


def cumulative(values: list[float]) -> list[float]:
    out = [0.0]
    for v in values:
        out.append(out[-1] + v)
    return out


def interpolate_along(
    coords: list[tuple[float, float]], cum_dist: list[float], cum_time: list[float], target_mi: float
) -> tuple[float, float, float]:
    """Return (lat, lon, seconds_from_start) at `target_mi` along the polyline.

    `coords` are (lat, lon); `cum_dist` (miles) and `cum_time` (seconds) are
    cumulative values per vertex and share the same length as `coords`.
    """
    if target_mi <= 0:
        return coords[0][0], coords[0][1], 0.0
    if target_mi >= cum_dist[-1]:
        return coords[-1][0], coords[-1][1], cum_time[-1]
    i = bisect_left(cum_dist, target_mi)
    i = max(1, i)
    d0, d1 = cum_dist[i - 1], cum_dist[i]
    t = 0.0 if d1 == d0 else (target_mi - d0) / (d1 - d0)
    lat = coords[i - 1][0] + (coords[i][0] - coords[i - 1][0]) * t
    lon = coords[i - 1][1] + (coords[i][1] - coords[i - 1][1]) * t
    secs = cum_time[i - 1] + (cum_time[i] - cum_time[i - 1]) * t
    return lat, lon, secs


def thin_polyline(coords: list[tuple[float, float]], min_spacing_mi: float = 0.3) -> list[list[float]]:
    """Drop vertices closer than `min_spacing_mi` to the last kept one (keeps endpoints)."""
    if len(coords) <= 2:
        return [[round(a, 5), round(b, 5)] for a, b in coords]
    kept = [coords[0]]
    for pt in coords[1:-1]:
        if haversine_mi(kept[-1][0], kept[-1][1], pt[0], pt[1]) >= min_spacing_mi:
            kept.append(pt)
    kept.append(coords[-1])
    return [[round(a, 5), round(b, 5)] for a, b in kept]


def sample_every(coords: list[tuple[float, float]], cum_dist: list[float], spacing_mi: float) -> list[tuple[float, float]]:
    zeros = [0.0] * len(coords)
    total = cum_dist[-1]
    out = []
    d = 0.0
    while d <= total:
        lat, lon, _ = interpolate_along(coords, cum_dist, zeros, d)
        out.append((lat, lon))
        d += spacing_mi
    return out


def overlap_fraction(
    candidate: list[tuple[float, float]], reference: list[tuple[float, float]], tolerance_mi: float = 1.0
) -> float:
    """Share of `candidate` sample points lying within `tolerance_mi` of any `reference` point."""
    if not candidate or not reference:
        return 0.0
    cell = 0.05  # degrees (~3.5 mi) — bucket reference points for fast lookup
    grid: dict[tuple[int, int], list[tuple[float, float]]] = {}
    for lat, lon in reference:
        grid.setdefault((int(lat // cell), int(lon // cell)), []).append((lat, lon))
    hits = 0
    for lat, lon in candidate:
        ci, cj = int(lat // cell), int(lon // cell)
        found = False
        for di in (-1, 0, 1):
            for dj in (-1, 0, 1):
                for rlat, rlon in grid.get((ci + di, cj + dj), ()):
                    if haversine_mi(lat, lon, rlat, rlon) <= tolerance_mi:
                        found = True
                        break
                if found:
                    break
            if found:
                break
        hits += found
    return hits / len(candidate)


def offset_point(lat1: float, lon1: float, lat2: float, lon2: float, along: float, perp: float) -> tuple[float, float]:
    """Point at fraction `along` of the segment, shifted perpendicular by `perp` × segment length.

    Works in a local equirectangular projection — fine for picking via-points.
    """
    k = math.cos(math.radians((lat1 + lat2) / 2))
    x1, y1, x2, y2 = lon1 * k, lat1, lon2 * k, lat2
    dx, dy = x2 - x1, y2 - y1
    px, py = x1 + dx * along, y1 + dy * along
    nx, ny = -dy, dx  # perpendicular (same length as segment)
    qx, qy = px + nx * perp, py + ny * perp
    return qy, qx / k
