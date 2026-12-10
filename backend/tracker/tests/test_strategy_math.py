"""Parity pins for the ported plan maths.

Every expected value below was produced by running the *client's*
``computeStrategyPlan`` from ``store/seedData.ts`` under Node, not by reading
the Python and writing down what it does. That is the whole point: if someone
"simplifies" ``js_round`` into ``round`` or ``js_to_fixed`` into an f-string,
these cases fail and say which input diverged. A target that differs by one
kcal between the phone and the server makes the dashboard flicker on every
refresh, and nobody would ever guess why.
"""

from django.test import SimpleTestCase

from tracker.services.strategy import compute_strategy_plan, js_round, js_to_fixed

#: (inputs, expected plan). Chosen to cover each branch: every goal mode, a
#: target clamped at the 1200 floor, carbs clamped at 40, a rate that is a
#: whole number, and two that round differently under Python's own rules.
PINNED = [
    (
        {"goal": "lose", "rate": -1.0, "expenditure": 2350},
        {
            "delta": -500,
            "target": 1850,
            "protein": 165,
            "fat": 62,
            "carbs": 158,
            "goalChip": "Goal: Lose 1 lb / week",
            "op": "−",
            "opLabel": "Deficit",
            "pH": 45,
            "fH": 25,
        },
    ),
    (
        {"goal": "lose", "rate": -0.5, "expenditure": 2100},
        {
            "delta": -250,
            "target": 1850,
            "protein": 165,
            "fat": 62,
            "carbs": 158,
            "goalChip": "Goal: Lose 0.5 lb / week",
            "op": "−",
            "opLabel": "Deficit",
            "pH": 45,
            "fH": 25,
        },
    ),
    (
        # Target floors at 1200 and carbs floor at 40.
        {"goal": "lose", "rate": -2.5, "expenditure": 1800},
        {
            "delta": -1250,
            "target": 1200,
            "protein": 165,
            "fat": 40,
            "carbs": 45,
            "goalChip": "Goal: Lose 2.5 lb / week",
            "op": "−",
            "opLabel": "Deficit",
            "pH": 45,
            "fH": 18,
        },
    ),
    (
        # 0.25 -> "0.3": toFixed rounds a half away from zero. Python's own
        # format() gives "0.2" here, which is why js_to_fixed exists.
        {"goal": "lose", "rate": -0.25, "expenditure": 2450},
        {
            "delta": -125,
            "target": 2325,
            "protein": 165,
            "fat": 78,
            "carbs": 241,
            "goalChip": "Goal: Lose 0.3 lb / week",
            "op": "−",
            "opLabel": "Deficit",
            "pH": 45,
            "fH": 31,
        },
    ),
    (
        {"goal": "maintain", "rate": 0, "expenditure": 2200},
        {
            "delta": 0,
            "target": 2200,
            "protein": 165,
            "fat": 73,
            "carbs": 221,
            "goalChip": "Goal: Maintain weight",
            "op": "+",
            "opLabel": "Adjustment",
            "pH": 45,
            "fH": 29,
        },
    ),
    (
        # Maintain ignores the rate entirely, even a stale non-zero one.
        {"goal": "maintain", "rate": -1.0, "expenditure": 2200},
        {
            "delta": 0,
            "target": 2200,
            "protein": 165,
            "fat": 73,
            "carbs": 221,
            "goalChip": "Goal: Maintain weight",
            "op": "+",
            "opLabel": "Adjustment",
            "pH": 45,
            "fH": 29,
        },
    ),
    (
        {"goal": "build", "rate": 0.5, "expenditure": 2800},
        {
            "delta": 250,
            "target": 3050,
            "protein": 175,
            "fat": 102,
            "carbs": 358,
            "goalChip": "Goal: Gain 0.5 lb / week",
            "op": "+",
            "opLabel": "Surplus",
            "pH": 47,
            "fH": 40,
        },
    ),
    (
        {"goal": "build", "rate": 1.0, "expenditure": 3100},
        {
            "delta": 500,
            "target": 3600,
            "protein": 175,
            "fat": 120,
            "carbs": 455,
            "goalChip": "Goal: Gain 1 lb / week",
            "op": "+",
            "opLabel": "Surplus",
            "pH": 47,
            "fH": 40,
        },
    ),
    (
        {"goal": "build", "rate": 0.75, "expenditure": 2500},
        {
            "delta": 375,
            "target": 2875,
            "protein": 175,
            "fat": 96,
            "carbs": 328,
            "goalChip": "Goal: Gain 0.8 lb / week",
            "op": "+",
            "opLabel": "Surplus",
            "pH": 47,
            "fH": 38,
        },
    ),
    (
        {"goal": "lose", "rate": -3.0, "expenditure": 1300},
        {
            "delta": -1500,
            "target": 1200,
            "protein": 165,
            "fat": 40,
            "carbs": 45,
            "goalChip": "Goal: Lose 3 lb / week",
            "op": "−",
            "opLabel": "Deficit",
            "pH": 45,
            "fH": 18,
        },
    ),
    (
        # A zero rate with a "lose" goal: delta 0 means Adjustment and "+",
        # not Deficit, exactly as the client's ternaries decide it.
        {"goal": "lose", "rate": 0, "expenditure": 2000},
        {
            "delta": 0,
            "target": 2000,
            "protein": 165,
            "fat": 67,
            "carbs": 184,
            "goalChip": "Goal: Lose 0 lb / week",
            "op": "+",
            "opLabel": "Adjustment",
            "pH": 45,
            "fH": 27,
        },
    ),
]


class PlanParityTests(SimpleTestCase):
    def test_matches_the_client_exactly(self):
        for config, expected in PINNED:
            with self.subTest(**config):
                self.assertEqual(compute_strategy_plan(**config).as_dict(), expected)

    def test_js_round_takes_a_half_upwards(self):
        # Python's round() would give 0, 2 and 0 for these.
        self.assertEqual(js_round(0.5), 1)
        self.assertEqual(js_round(2.5), 3)
        self.assertEqual(js_round(-0.5), 0)
        self.assertEqual(js_round(-1.5), -1)

    def test_js_to_fixed_takes_a_half_away_from_zero(self):
        self.assertEqual(js_to_fixed(0.25, 1), "0.3")
        self.assertEqual(js_to_fixed(0.75, 1), "0.8")
        self.assertEqual(js_to_fixed(2.0, 0), "2")
