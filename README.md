# Spotter — Weather-Aware Truck Routing

Spotter compares three road routes between two places. It checks the forecast at checkpoints along each route for the hour the truck is expected to reach them, adjusts the risk for the truck's load weight, and recommends the safest route.

**Stack:** Django REST Framework · React 19 (Vite) · Tailwind CSS · Leaflet · Recharts · Lucide.
**Data sources (free, no API keys):** [OSRM](https://project-osrm.org/) for routing, [Open-Meteo](https://open-meteo.com/) for hourly forecasts, [Photon](https://photon.komoot.io/) for place search, and Esri / OpenStreetMap map tiles.

## Quick start

```bash
# Backend (Python 3.12+)
cd backend
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
.venv/bin/python manage.py migrate
.venv/bin/python manage.py runserver 8000

# Frontend (Node 20+), in a second terminal
cd frontend
npm install
npm run dev        # http://localhost:5173 (proxies /api to :8000)
```

Run the tests with `cd backend && .venv/bin/python manage.py test routing`.

## How an analysis works

`POST /api/analyses` runs the pipeline in `backend/routing/services/analysis.py`:

1. **Routes:** OSRM returns up to three alternatives. It often returns only two, so the backend asks for more routes through via-points offset to either side of the corridor. It keeps a candidate only if it is a different road (≤ 85% overlap with existing routes), has no out-and-back spur, and is at most 1.6× the primary distance.
2. **Checkpoints:** placed every 10, 25 or 50 miles along each route, always including the destination. The ETA at each checkpoint comes from OSRM's per-segment durations.
3. **Weather at the ETA:** the Open-Meteo hourly forecast (wind mph, rain + showers in/hr, snowfall in/hr) is read for each checkpoint's arrival hour. Points are snapped to a ~3-mile grid, fetched in batches and cached.
4. **Risk:** `services/risk.py` applies the wind, rain, snow and load thresholds exactly as specified (unit-tested at every boundary). A checkpoint's risk is its worst factor.
5. **Scoring:** each checkpoint represents half the distance to each neighbour. Risk miles are summed, *severe-risk miles* count Severe **and** No Travel, and *average risk* is the distance-weighted mean on a 0–4 scale. Routes are ranked by fewest severe-risk miles, then fewest high-risk miles, then lowest average risk, then shortest travel time.
6. **Forecast slider:** steps 3–5 are repeated for every departure delay from 0 to 48 hours. Every slider position therefore shows the backend's real scoring, and the UI never re-scores anything. The same data also finds the lowest-risk departure window.

The recommendation text ("Same weather exposure as Route B, and 2h 05m faster") is built from the criterion that actually separated each pair of routes. It is not generated free text.

## API

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/api/analyses` | Run an analysis and store it in trip history |
| `GET` | `/api/analyses?q=&limit=` | Trip history (lightweight summaries) |
| `GET / DELETE` | `/api/analyses/<id>` | Full stored analysis / delete |
| `GET / POST` | `/api/saved-routes` | Saved routes |
| `PATCH / DELETE` | `/api/saved-routes/<id>` | Rename / remove a saved route |
| `GET` | `/api/geocode?q=` | Place autocomplete (also accepts `lat, lon`) |
| `GET` | `/api/overview` | Dashboard statistics |
| `GET` | `/api/status` | Weather provider health |
| `GET` | `/api/meta/thresholds` | Risk thresholds for the legend |

## Frontend layout

```
frontend/src
├── pages/            Overview, RoutePlanner, WeatherIntelligence, SavedRoutes, TripHistory, Settings
├── components/
│   ├── layout/       App shell, collapsible sidebar, command palette (⌘K), notifications, weather status
│   ├── planner/      Route form, location autocomplete, analysis progress
│   ├── map/          Leaflet map, risk-coloured segments, checkpoint tooltips, heat glow, legend
│   ├── routes/       Route comparison cards, recommendation panel, route details drawer
│   └── weather/      Forecast slider, metrics, corridor heatmap, profile charts
├── state/            Analysis + toast/notification context
└── lib/              API client, formatting, risk display metadata, safety guidance
```

## Known limitations

- OSRM's public server uses a car profile. Travel times are not truck-specific, and ETAs assume continuous driving with no rest stops. The UI says so.
- Departures are limited to the next 7 days so that departure + 48 h + trip time stays inside Open-Meteo's 16-day forecast.
- Stored trips keep the forecast from when they were analysed. Use **Re-analyze** to get current weather.
- The public OSRM, Photon and Open-Meteo services are rate-limited. Point the `OSRM_BASE_URL`, `PHOTON_URL` and `OPEN_METEO_URL` environment variables at your own instances for production use.
