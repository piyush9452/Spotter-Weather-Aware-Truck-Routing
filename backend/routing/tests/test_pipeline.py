"""End-to-end pipeline tests with routing and weather mocked (no network)."""

from datetime import datetime, timezone
from unittest.mock import patch

from django.test import SimpleTestCase

from routing.services import geo, weather
from routing.services.analysis import Place, run_analysis
from routing.services.routing import RoadRoute, truck_segment_times
from routing.services.weather import HourlySeries, WeatherField, choose_grid

DEP = datetime(2026, 12, 8, 12, 0, tzinfo=timezone.utc)
DEP_TS = int(DEP.timestamp())
HOURS = 200


def straight_route(lon: float, miles: float, mph: float, source: str) -> RoadRoute:
    """A due-north line at longitude `lon` driven at constant `mph`."""
    n = 100
    coords = [(40 + i * (miles / 69.09) / n, lon) for i in range(n + 1)]
    seg = [geo.haversine_mi(*coords[i], *coords[i + 1]) for i in range(n)]
    times = [d / mph * 3600 for d in seg]
    return RoadRoute(coords, seg, times, sum(seg), sum(times), source, roads=[(0.0, "I 80")])


def series(wind_fn=lambda h: 10.0, rain_fn=lambda h: 0.0, snow_fn=lambda h: 0.0) -> HourlySeries:
    return HourlySeries(
        start_unix=DEP_TS,
        wind=[wind_fn(h) for h in range(HOURS)],
        gust=[wind_fn(h) + 5 for h in range(HOURS)],
        rain=[rain_fn(h) for h in range(HOURS)],
        snow=[snow_fn(h) for h in range(HOURS)],
        temp=[40.0] * HOURS,
        code=[3] * HOURS,
    )


class FakeField(WeatherField):
    """Weather that depends on route longitude, so each route gets its own conditions."""

    def __init__(self, by_lon):
        super().__init__(grid=0.05, series={})
        self.by_lon = by_lon

    def at(self, lat, lon):
        return self.by_lon[round(lon)]


class PipelineTests(SimpleTestCase):
    def run_with(self, routes, field, load=20_000, interval=25):
        with patch("routing.services.analysis.routing.get_routes", return_value=routes), patch(
            "routing.services.analysis.weather.get_hourly", return_value=field
        ):
            return run_analysis(Place("O", 40, -100), Place("D", 41.5, -100), DEP, load, interval)

    def test_weather_is_read_at_each_checkpoint_eta(self):
        # Wind = 30 mph only between hours 2 and 3 after departure; truck at 50 mph.
        storm = series(wind_fn=lambda h: 30.0 if h in (2, 3) else 5.0)
        routes = [straight_route(-100, 200, 50, "primary"), straight_route(-101, 210, 50, "x"), straight_route(-102, 220, 50, "y")]
        out = self.run_with(routes, FakeField({-100: storm, -101: series(), -102: series()}))
        cps = out["routes"][0]["checkpoints"]
        # Mile 100 is reached at 2h00 → nearest-hour wind = hour 2 = storm.
        cp100 = next(c for c in cps if c["mile"] == 100)
        self.assertAlmostEqual(cp100["eta_hours"], 2.0, delta=0.02)
        self.assertEqual(cp100["forecast"]["wind"][0], 30.0)
        self.assertEqual(cp100["forecast"]["risk"][0], 1)  # Moderate
        # Mile 25 (0h30m) sees calm air at departure, but the storm if departure is delayed 2h.
        cp25 = next(c for c in cps if c["mile"] == 25)
        self.assertEqual(cp25["forecast"]["wind"][0], 5.0)
        self.assertEqual(cp25["forecast"]["wind"][2], 30.0)
        # The snapshot view ignores the truck: every checkpoint shows the storm at clock hour 2.
        self.assertEqual(cp25["snapshot"]["wind"][2], 30.0)
        self.assertEqual(cp100["snapshot"]["wind"][0], 5.0)

    def test_recommendation_prefers_fewer_severe_miles_over_speed(self):
        severe = series(wind_fn=lambda h: 50.0)  # Severe wind everywhere (load ≤ 30k)
        calm = series()
        routes = [
            straight_route(-100, 200, 60, "primary"),  # fastest but severe
            straight_route(-101, 230, 50, "x"),  # slow, calm
            straight_route(-102, 220, 50, "y"),  # calm, faster than B
        ]
        out = self.run_with(routes, FakeField({-100: severe, -101: calm, -102: calm}))
        rec = out["recommendations"][0]
        self.assertEqual(rec["ranking"], ["C", "B", "A"])
        a = out["routes"][0]["summaries"][0]
        self.assertAlmostEqual(a["severe_miles"], out["routes"][0]["distance_miles"], delta=0.5)
        decided = {c["route_id"]: c["decided_by"] for c in rec["comparisons"]}
        self.assertEqual(decided, {"B": "duration_hours", "A": "severe_miles"})

    def test_load_rule_changes_recommendation(self):
        # 40 mph wind is High; with > 40,000 lb it becomes Severe.
        windy = series(wind_fn=lambda h: 40.0)
        rainy = series(rain_fn=lambda h: 0.3)  # High from rain, unaffected by load
        routes = [straight_route(-100, 200, 50, "primary"), straight_route(-101, 200, 45, "x"), straight_route(-102, 400, 50, "y")]
        field = FakeField({-100: windy, -101: rainy, -102: series(wind_fn=lambda h: 60.0)})
        light = self.run_with(routes, field, load=20_000)
        heavy = self.run_with(routes, field, load=45_000)
        # Light: A and B both all-High → tie → A is faster.
        self.assertEqual(light["recommendations"][0]["route_id"], "A")
        # Heavy: A's wind becomes Severe → B wins on severe miles.
        self.assertEqual(heavy["recommendations"][0]["route_id"], "B")
        self.assertEqual(heavy["routes"][0]["checkpoints"][3]["forecast"]["weather_risk"][0], 2)
        self.assertEqual(heavy["routes"][0]["checkpoints"][3]["forecast"]["risk"][0], 3)


class LookupTests(SimpleTestCase):
    def test_precipitation_uses_covering_hour(self):
        s = series(rain_fn=lambda h: float(h))
        # 14:20 after start → precipitation labelled at the end of that hour (index 1 = 13:00–13:00+1h)
        self.assertEqual(s.accum_index(DEP_TS + 20 * 60), 1)
        self.assertEqual(s.accum_index(DEP_TS + 3600), 1)  # exactly on the hour → hour ending now
        self.assertEqual(s.instant_index(DEP_TS + 20 * 60), 0)
        self.assertEqual(s.instant_index(DEP_TS + 40 * 60), 1)
        self.assertIsNone(s.instant_index(DEP_TS + HOURS * 3600))

    def test_truck_speed_cap(self):
        # 10 mi at car speed 80 mph (450 s) → capped to 65 mph (≈554 s); slow segments untouched.
        self.assertAlmostEqual(truck_segment_times([10.0], [450.0])[0], 10 / 65 * 3600, places=3)
        self.assertEqual(truck_segment_times([10.0], [900.0])[0], 900.0)

    def test_grid_coarsens_to_respect_rate_limit(self):
        # 3 routes x 280 checkpoints, NYC→LA-like span (~44° lon) at 10-mile spacing.
        dense = [(34 + k * 0.6 + i * 0.024, -118 + i * 0.158) for k in range(3) for i in range(280)]
        g = choose_grid(dense)
        self.assertLessEqual(len({weather.snap(*p, g) for p in dense}), weather.MAX_FORECAST_POINTS)
        self.assertEqual(choose_grid([(40, -100), (41, -101)]), 0.05)
