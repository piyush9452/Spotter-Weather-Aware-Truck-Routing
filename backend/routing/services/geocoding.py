"""Location autocomplete via Photon (OpenStreetMap data, no API key)."""

from __future__ import annotations

import re

import requests
from django.conf import settings
from django.core.cache import cache

COORD_RE = re.compile(r"^\s*(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*$")


class GeocodingError(Exception):
    pass


def _label(props: dict) -> tuple[str, str]:
    name = props.get("name") or props.get("street") or ""
    if props.get("housenumber") and props.get("street"):
        name = f"{props['housenumber']} {props['street']}"
    region = [props.get(k) for k in ("city", "state", "country") if props.get(k) and props.get(k) != name]
    return name, ", ".join(dict.fromkeys(region))


def search(query: str, limit: int = 6) -> list[dict]:
    query = query.strip()
    if len(query) < 2:
        return []
    m = COORD_RE.match(query)
    if m:
        lat, lon = float(m.group(1)), float(m.group(2))
        if -90 <= lat <= 90 and -180 <= lon <= 180:
            return [{"name": f"{lat:.4f}, {lon:.4f}", "context": "Coordinates", "lat": lat, "lon": lon, "kind": "coordinate"}]

    key = f"geo:{query.lower()}:{limit}"
    cached = cache.get(key)
    if cached is not None:
        return cached
    try:
        resp = requests.get(
            settings.PHOTON_URL,
            params={"q": query, "limit": limit + 4, "lang": "en"},
            headers={"User-Agent": settings.HTTP_USER_AGENT},
            timeout=8,
        )
        resp.raise_for_status()
        features = resp.json().get("features", [])
    except (requests.RequestException, ValueError) as exc:
        raise GeocodingError("Location search is temporarily unavailable.") from exc

    results, seen = [], set()
    for f in features:
        props = f.get("properties", {})
        lon, lat = f["geometry"]["coordinates"]
        name, context = _label(props)
        if not name or (name, context) in seen:
            continue
        seen.add((name, context))
        results.append(
            {
                "name": name,
                "context": context,
                "lat": round(lat, 6),
                "lon": round(lon, 6),
                "kind": props.get("osm_value") or props.get("type") or "place",
                "country_code": props.get("countrycode"),
            }
        )
        if len(results) == limit:
            break
    cache.set(key, results, 60 * 60)
    return results
