from django.test import SimpleTestCase

from routing.services.risk import Risk, assess, classify_load, classify_rain, classify_snow, classify_wind


class WindThresholdTests(SimpleTestCase):
    def test_boundaries(self):
        cases = [
            (0, Risk.LOW), (24.9, Risk.LOW), (25, Risk.MODERATE), (34, Risk.MODERATE),
            (35, Risk.HIGH), (44, Risk.HIGH), (45, Risk.SEVERE), (54, Risk.SEVERE),
            (55, Risk.NO_TRAVEL), (80, Risk.NO_TRAVEL),
        ]
        for mph, expected in cases:
            with self.subTest(mph=mph):
                self.assertEqual(classify_wind(mph), expected)


class RainThresholdTests(SimpleTestCase):
    def test_boundaries(self):
        cases = [
            (0, Risk.LOW), (0.09, Risk.LOW), (0.10, Risk.MODERATE), (0.24, Risk.MODERATE),
            (0.25, Risk.HIGH), (0.49, Risk.HIGH), (0.50, Risk.SEVERE), (1.00, Risk.SEVERE),
            (1.01, Risk.NO_TRAVEL),
        ]
        for rate, expected in cases:
            with self.subTest(rate=rate):
                self.assertEqual(classify_rain(rate), expected)


class SnowThresholdTests(SimpleTestCase):
    def test_boundaries(self):
        cases = [
            (0, Risk.LOW), (0.49, Risk.LOW), (0.5, Risk.MODERATE), (0.99, Risk.MODERATE),
            (1.0, Risk.HIGH), (1.99, Risk.HIGH), (2.0, Risk.SEVERE), (3.0, Risk.SEVERE),
            (3.01, Risk.NO_TRAVEL),
        ]
        for rate, expected in cases:
            with self.subTest(rate=rate):
                self.assertEqual(classify_snow(rate), expected)


class LoadRuleTests(SimpleTestCase):
    def test_any_load_no_travel_at_55(self):
        self.assertEqual(classify_load(55, 0), Risk.NO_TRAVEL)

    def test_heavy_load_45_54(self):
        self.assertEqual(classify_load(45, 30_001), Risk.NO_TRAVEL)
        self.assertEqual(classify_load(54, 30_000), Risk.LOW)  # rule is strictly > 30,000

    def test_heavy_load_35_44(self):
        self.assertEqual(classify_load(35, 40_001), Risk.SEVERE)
        self.assertEqual(classify_load(44, 40_000), Risk.LOW)

    def test_load_escalates_overall(self):
        a = assess(wind_mph=40, rain_in_hr=0, snow_in_hr=0, load_lbs=45_000)
        self.assertEqual(a.weather, Risk.HIGH)
        self.assertEqual(a.overall, Risk.SEVERE)
        self.assertEqual(a.drivers, ("load",))

        b = assess(wind_mph=50, rain_in_hr=0, snow_in_hr=0, load_lbs=35_000)
        self.assertEqual(b.weather, Risk.SEVERE)
        self.assertEqual(b.overall, Risk.NO_TRAVEL)

    def test_overall_is_worst_factor(self):
        a = assess(wind_mph=10, rain_in_hr=0.3, snow_in_hr=2.5, load_lbs=10_000)
        self.assertEqual(a.overall, Risk.SEVERE)
        self.assertEqual(a.drivers, ("snow",))
