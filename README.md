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

Run the tests with `cd backend && .venv/bin/python manage.py test routing`. There are 21 tests: threshold boundaries, load rules, ranking priority, checkpoint placement, ETA-hour weather lookup, truck speed cap, the rate-limit grid, and the full pipeline with mocked routing and weather.

## How an analysis works

`POST /api/analyses` runs the pipeline in `backend/routing/services/analysis.py`:

1. **Routes:** OSRM returns up to three alternatives. It often returns only two, so the backend asks for more routes through via-points offset to either side of the corridor. Candidates are screened with cheap simplified requests that run in parallel with the main request. One is kept only if it is a different road (≤ 85% overlap with existing routes), has no out-and-back spur, and is at most 1.6× the primary distance. Full detail is then fetched only for the winner.
2. **Checkpoints and truck ETAs:** checkpoints are placed every 10, 25 or 50 miles along each route, always including the destination. ETAs come from OSRM's per-segment durations. OSRM only has a car profile, so no segment is driven faster than **65 mph**, a typical speed-governed truck.
3. **Weather at the ETA:** Open-Meteo hourly forecasts are read for each checkpoint's arrival time. Wind (mph) uses the nearest hour. Rain + showers and snowfall (in/hr) use the hourly total that *covers* the arrival, because Open-Meteo labels precipitation with the hour it ends. Nearby checkpoints share a forecast lookup on a lat/lon grid. The finest grid (0.05°, ~3 mi) is used unless that would exceed ~480 locations, which would break Open-Meteo's free-tier limit of ~600 per minute. A coast-to-coast trip at 10-mile spacing coarsens to 0.35°. Each checkpoint still gets its own arrival-hour lookup. The grid used is returned as `sources.weather_grid_deg`.
4. **Risk:** `services/risk.py` applies the wind, rain, snow and load thresholds exactly as specified (unit-tested at every boundary). A checkpoint's risk is its worst factor.
5. **Scoring:** each checkpoint represents half the distance to each neighbour. Risk miles are summed, *severe-risk miles* count Severe **and** No Travel, and *average risk* is the distance-weighted mean on a 0–4 scale. Routes are ranked by fewest severe-risk miles, then fewest high-risk miles, then lowest average risk, then shortest travel time.
6. **Forecast slider (0–48 h):** steps 3–5 are repeated for every departure delay from 0 to 48 hours. Every slider position therefore shows the backend's real scoring (route risk, recommendation, map colours), and the UI never re-scores anything. The same data finds the lowest-risk departure window.
7. **Corridor heatmap:** the map heatmap has two time modes, both driven by the slider:
   - **At truck ETA** (default) shows the weather each checkpoint will have when the truck gets there.
   - **Forecast hour** shows the weather along the whole corridor at the slider's clock time, independent of where the truck is (`checkpoint.snapshot`).

   Metrics are overall risk, wind, rain or snow.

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

## Performance

Map layers are created once per analysis. Moving the slider only restyles existing canvas paths, and checkpoint/route tooltips are built when opened. On a NYC→LA analysis (about 860 checkpoints), one slider step takes a median of about 19 ms (p90 23 ms). The previous React-rendered markers took 34 ms (p90 50 ms). Analysis responses are gzip-compressed (2.7 MB → 300 KB for that trip).

## Deployment

The repo ships a two-stage `Dockerfile`: it builds the React app, then serves the API and SPA from one gunicorn + WhiteNoise process. It also ships a Render blueprint (`render.yaml`).

1. Push the repo to GitHub.
2. In Render, choose **New → Blueprint** and select the repo. `DJANGO_SECRET_KEY` is generated automatically.
3. The app is served at the Render URL (`/` for the UI, `/api/...` for the API).

Any Docker host works: `docker build -t spotter . && docker run -p 8000:8000 -e DJANGO_SECRET_KEY=... -e DJANGO_ALLOWED_HOSTS=your.host spotter`. SQLite lives in the container (`SQLITE_PATH`), so trip history resets on redeploy unless you mount a volume.

## Known limitations

- OSRM's public server uses a car profile. Truck behaviour is approximated with a 65 mph cap, and ETAs assume continuous driving with no rest stops. The UI says so and flags trips longer than the 11-hour driving limit.
- Departures are limited to the next 7 days so that departure + 48 h + trip time stays inside Open-Meteo's 16-day forecast.
- Stored trips keep the forecast from when they were analysed. Use **Re-analyze** to get current weather.
- The public OSRM, Photon and Open-Meteo services are rate-limited. Point the `OSRM_BASE_URL`, `PHOTON_URL` and `OPEN_METEO_URL` environment variables at your own instances for production use.
