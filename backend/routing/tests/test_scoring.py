from django.test import SimpleTestCase

from routing.services import geo
from routing.services.analysis import place_checkpoints, recommend, summarize
from routing.services.routing import RoadRoute


def _route(rid, duration, severe=0.0, high=0.0, avg=0.0):
    summary = {"severe_miles": severe, "high_miles": high, "avg_risk": avg, "no_travel_miles": 0.0}
    return {"id": rid, "duration_hours": duration, "summaries": [summary]}


class RecommendationPriorityTests(SimpleTestCase):
    def test_severe_miles_first(self):
        rec = recommend([_route("A", 5, severe=10), _route("B", 9, severe=0, high=100)], 0)
        self.assertEqual(rec["route_id"], "B")
        self.assertEqual(rec["comparisons"][0]["decided_by"], "severe_miles")

    def test_high_miles_second(self):
        rec = recommend([_route("A", 5, high=20), _route("B", 9, high=5, avg=2)], 0)
        self.assertEqual(rec["route_id"], "B")
        self.assertEqual(rec["comparisons"][0]["decided_by"], "high_miles")

    def test_avg_risk_third(self):
        rec = recommend([_route("A", 5, avg=0.6), _route("B", 9, avg=0.2)], 0)
        self.assertEqual(rec["route_id"], "B")
        self.assertEqual(rec["comparisons"][0]["decided_by"], "avg_risk")

    def test_travel_time_last(self):
        rec = recommend([_route("A", 9), _route("B", 5), _route("C", 7)], 0)
        self.assertEqual(rec["ranking"], ["B", "C", "A"])
        self.assertEqual(rec["comparisons"][0]["decided_by"], "duration_hours")
        self.assertEqual(rec["verdict"], "clear")


class CheckpointTests(SimpleTestCase):
    def _line(self, miles: float) -> RoadRoute:
        # Straight line due north; 1 degree latitude ≈ 69.1 mi.
        n = 200
        coords = [(40 + i * (miles / 69.09) / n, -100.0) for i in range(n + 1)]
        seg = [geo.haversine_mi(*coords[i], *coords[i + 1]) for i in range(n)]
        return RoadRoute(coords, seg, [s / 60 * 3600 for s in seg], sum(seg), sum(seg) / 60 * 3600, "primary")

    def test_interval_and_destination(self):
        cps = place_checkpoints(self._line(105), 25)
        self.assertEqual([round(c.mile) for c in cps], [0, 25, 50, 75, 100, 105])
        self.assertAlmostEqual(sum(c.represented_mi for c in cps), cps[-1].mile, places=6)
        # 60 mph constant speed → ETA at mile 50 is 50 minutes.
        self.assertAlmostEqual(cps[2].eta_s / 60, 50, delta=0.5)

    def test_short_remainder_merges_into_destination(self):
        cps = place_checkpoints(self._line(50.1), 10)
        self.assertAlmostEqual(cps[-1].mile, 50.1, delta=0.05)
        self.assertEqual(len(cps), 6)

    def test_summary_counts_no_travel_as_severe(self):
        cps = [
            {"index": 0, "represented_miles": 5, "forecast": {"risk": [4], "wind": [60], "gust": [70], "rain": [0], "snow": [0]}},
            {"index": 1, "represented_miles": 10, "forecast": {"risk": [2], "wind": [40], "gust": [50], "rain": [0], "snow": [0]}},
            {"index": 2, "represented_miles": 5, "forecast": {"risk": [0], "wind": [5], "gust": [9], "rain": [0], "snow": [0]}},
        ]
        s = summarize(cps, 0)
        self.assertEqual(s["severe_miles"], 5)
        self.assertEqual(s["no_travel_miles"], 5)
        self.assertEqual(s["high_miles"], 10)
        self.assertAlmostEqual(s["avg_risk"], (4 * 5 + 2 * 10) / 20, places=3)
        self.assertEqual(s["max_wind_cp"], 0)
