"""Rollups: totals, spend, macro progress and the streak rule."""

from datetime import date, timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase

from tracker.models import LogDay, LogEntry, WeighIn, kg_from_lb
from tracker.services import rollups
from tracker.services.strategy import compute_strategy_plan

User = get_user_model()
TODAY = date(2026, 12, 9)


class RollupTests(TestCase):
    def setUp(self):
        self.user = User.objects.create(username="roller")
        self.other = User.objects.create(username="someone-else")

    def _entry(self, user, day_date, **kwargs):
        day, _ = LogDay.objects.get_or_create(user=user, date=day_date)
        return LogEntry.objects.create(day=day, **{"name": "Food", **kwargs})

    def test_day_totals_sum_macros_and_spend(self):
        self._entry(self.user, TODAY, kcal=230, protein=28, fat=5, carbs=6, price=Decimal("2.75"))
        self._entry(self.user, TODAY, kcal=180, protein=6, fat=3, carbs=32, price=Decimal("2.25"))
        # Another user's identical day must not leak into the sum.
        self._entry(self.other, TODAY, kcal=9999, protein=9, fat=9, carbs=9, price=Decimal("99"))

        totals = rollups.day_totals(self.user, TODAY)

        self.assertEqual(totals, {"kcal": 410, "p": 34, "f": 8, "c": 38, "spend": 5.0, "items": 2})

    def test_day_totals_are_zero_when_nothing_is_logged(self):
        self.assertEqual(
            rollups.day_totals(self.user, TODAY),
            {"kcal": 0, "p": 0, "f": 0, "c": 0, "spend": 0.0, "items": 0},
        )

    def test_macro_progress_reports_overshoot_rather_than_capping(self):
        plan = compute_strategy_plan("lose", -1.0, 2350)  # target 1850, protein 165
        progress = rollups.macro_progress(
            {"kcal": 2405, "p": 165, "f": 0, "c": 0}, plan
        )

        self.assertEqual(progress["kcal"]["pct"], 130.0)
        self.assertEqual(progress["kcal"]["remaining"], -555.0)
        self.assertEqual(progress["protein"]["pct"], 100.0)

    def test_streak_counts_back_from_today(self):
        for offset in range(5):
            self._entry(self.user, TODAY - timedelta(days=offset), kcal=600)

        self.assertEqual(rollups.logging_streak(self.user, TODAY), 5)

    def test_an_empty_today_does_not_break_yesterdays_streak(self):
        for offset in range(1, 4):
            self._entry(self.user, TODAY - timedelta(days=offset), kcal=600)
        # A LogDay with no entries is still "not logged".
        LogDay.objects.get_or_create(user=self.user, date=TODAY)

        self.assertEqual(rollups.logging_streak(self.user, TODAY), 3)

    def test_a_gap_ends_the_streak(self):
        for offset in (0, 1, 3, 4, 5):
            self._entry(self.user, TODAY - timedelta(days=offset), kcal=600)

        self.assertEqual(rollups.logging_streak(self.user, TODAY), 2)

    def test_streak_is_zero_with_no_history(self):
        self.assertEqual(rollups.logging_streak(self.user, TODAY), 0)

    def test_spend_window_averages_over_the_whole_range(self):
        self._entry(self.user, TODAY, kcal=100, price=Decimal("7.00"))
        self._entry(self.user, TODAY - timedelta(days=6), kcal=100, price=Decimal("7.00"))

        window = rollups.spend_window(self.user, TODAY - timedelta(days=6), TODAY)

        self.assertEqual(window, {"total": 14.0, "per_day": 2.0})

    def test_weight_series_is_scoped_and_in_pounds(self):
        WeighIn.objects.create(user=self.user, date=TODAY, weight_kg=kg_from_lb(164.2))
        WeighIn.objects.create(user=self.other, date=TODAY, weight_kg=kg_from_lb(200.0))

        series = rollups.weight_series(self.user, TODAY, 7)

        self.assertEqual(len(series), 1)
        self.assertEqual(series[0]["w"], 164.2)
        self.assertEqual(series[0]["label"], "Dec 09")

    def test_weight_trend_is_null_safe(self):
        trend = rollups.weight_trend(self.user, TODAY, 14)
        self.assertEqual(trend["change"], None)
        self.assertEqual(trend["count"], 0)
