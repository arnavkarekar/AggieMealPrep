"""The weekly expenditure re-fit: what it computes, and what it declines.

The refusals matter more than the arithmetic. An adaptation that fires on four
weigh-ins is worse than no adaptation at all, because it hands the user a
confident new target derived from water weight.
"""

from datetime import date, timedelta

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone

from tracker.models import LogDay, LogEntry, Strategy, StrategyAdjustment, WeighIn, kg_from_lb
from tracker.services.strategy import Adaptation, adapt_expenditure

User = get_user_model()

TODAY = date(2026, 12, 9)


class AdaptationTests(TestCase):
    def setUp(self):
        self.user = User.objects.create(username="adapter")
        self.strategy = Strategy.objects.create(user=self.user, goal="lose", rate=-1.0, expenditure=2350)

    # -- fixtures --------------------------------------------------------
    def _weigh_in_series(self, *, start_lb: float, lb_per_week: float, points: int, every: int = 2):
        """Weigh-ins on a perfectly straight trend, oldest first, ending TODAY."""
        oldest_offset = (points - 1) * every
        for index in range(points):
            offset = oldest_offset - index * every
            elapsed_days = oldest_offset - offset
            WeighIn.objects.update_or_create(
                user=self.user,
                date=TODAY - timedelta(days=offset),
                defaults={"weight_kg": kg_from_lb(start_lb + lb_per_week * elapsed_days / 7.0)},
            )

    def _log_intake(self, kcal: float, days: int):
        for offset in range(days):
            day, _ = LogDay.objects.get_or_create(user=self.user, date=TODAY - timedelta(days=offset))
            LogEntry.objects.create(day=day, name="Food", kcal=kcal, protein=0, fat=0, carbs=0)

    # -- refusals --------------------------------------------------------
    def test_refuses_on_too_few_weigh_ins(self):
        self._weigh_in_series(start_lb=180, lb_per_week=-1.0, points=3, every=7)
        self._log_intake(2000, 20)

        result = adapt_expenditure(self.user, self.strategy, today=TODAY)

        self.assertFalse(result.applied)
        self.assertEqual(result.reason, "thin_data")
        self.assertEqual(self.strategy.expenditure, 2350)

    def test_refuses_when_the_weigh_ins_span_under_two_weeks(self):
        # Plenty of readings, but all crammed into one week.
        for offset in range(8):
            WeighIn.objects.create(
                user=self.user,
                date=TODAY - timedelta(days=offset),
                weight_kg=kg_from_lb(180 - offset * 0.2),
            )
        self._log_intake(2000, 20)

        result = adapt_expenditure(self.user, self.strategy, today=TODAY)

        self.assertFalse(result.applied)
        self.assertEqual(result.reason, "thin_data")
        self.assertIn("span", result.note)

    def test_refuses_on_too_few_logged_days(self):
        self._weigh_in_series(start_lb=180, lb_per_week=-1.0, points=10, every=3)
        self._log_intake(2000, 4)

        result = adapt_expenditure(self.user, self.strategy, today=TODAY)

        self.assertFalse(result.applied)
        self.assertEqual(result.reason, "thin_data")

    def test_a_barely_logged_day_does_not_count_as_logged(self):
        self._weigh_in_series(start_lb=180, lb_per_week=-1.0, points=10, every=3)
        # Twenty days, each with a single 100 kcal coffee. Nowhere near a day's
        # eating, so none of them should count towards the intake requirement.
        for offset in range(20):
            day = LogDay.objects.create(user=self.user, date=TODAY - timedelta(days=offset))
            LogEntry.objects.create(day=day, name="Coffee", kcal=100)

        result = adapt_expenditure(self.user, self.strategy, today=TODAY)

        self.assertFalse(result.applied)
        self.assertEqual(result.intake_day_count, 0)

    def test_refuses_to_run_twice_in_a_week(self):
        self._weigh_in_series(start_lb=180, lb_per_week=-1.0, points=10, every=3)
        self._log_intake(2000, 20)
        self.strategy.last_adapted_at = timezone.now() - timedelta(days=2)
        self.strategy.save()

        result = adapt_expenditure(self.user, self.strategy, today=TODAY)

        self.assertFalse(result.applied)
        self.assertEqual(result.reason, "too_soon")

    # -- the maths -------------------------------------------------------
    def test_fits_expenditure_from_trend_and_intake(self):
        # Losing 1 lb/week on 2000 kcal implies burning about 2500.
        self._weigh_in_series(start_lb=180, lb_per_week=-1.0, points=10, every=3)
        self._log_intake(2000, 24)

        result = adapt_expenditure(self.user, self.strategy, today=TODAY)

        self.assertTrue(result.applied)
        self.assertAlmostEqual(result.trend_lb_per_week, -1.0, places=2)
        self.assertAlmostEqual(result.mean_intake, 2000.0, places=1)
        self.assertAlmostEqual(result.observed_expenditure, 2500.0, delta=1.0)
        # 2350 -> 2500 is +150 raw, damped to +75, under the cap.
        self.assertEqual(result.new_expenditure, 2425)
        self.strategy.refresh_from_db()
        self.assertEqual(self.strategy.expenditure, 2425)

    def test_a_flat_weight_means_expenditure_equals_intake(self):
        self._weigh_in_series(start_lb=180, lb_per_week=0.0, points=10, every=3)
        self._log_intake(2350, 24)

        result = adapt_expenditure(self.user, self.strategy, today=TODAY)

        self.assertAlmostEqual(result.observed_expenditure, 2350.0, delta=1.0)
        self.assertFalse(result.applied)
        self.assertEqual(result.reason, "no_change")

    def test_clamps_a_wild_correction(self):
        # A stomach-bug week: four pounds gone while barely eating. The raw
        # estimate is absurd; the correction must still be bounded.
        self._weigh_in_series(start_lb=180, lb_per_week=-4.0, points=10, every=3)
        self._log_intake(1400, 24)

        result = adapt_expenditure(self.user, self.strategy, today=TODAY)

        self.assertTrue(result.applied)
        self.assertGreater(result.observed_expenditure, 3300)
        self.assertEqual(
            result.new_expenditure, 2350 + Adaptation.MAX_WEEKLY_CORRECTION
        )
        self.assertIn("capped", result.note)

    def test_never_leaves_a_humanly_impossible_expenditure(self):
        self.strategy.expenditure = 1250
        self.strategy.save()
        self._weigh_in_series(start_lb=180, lb_per_week=4.0, points=10, every=3)
        self._log_intake(1400, 24)

        result = adapt_expenditure(self.user, self.strategy, today=TODAY)

        self.assertGreaterEqual(result.new_expenditure, Adaptation.MIN_EXPENDITURE)

    def test_uses_a_trend_not_the_first_and_last_reading(self):
        # A clean 1 lb/week decline, except the final morning reads three
        # pounds heavy after a salty dinner. First-vs-last would call this a
        # gain; a least-squares fit still sees the decline.
        self._weigh_in_series(start_lb=180, lb_per_week=-1.0, points=10, every=3)
        last = WeighIn.objects.filter(user=self.user).order_by("-date").first()
        last.weight_lb = last.weight_lb + 3.0
        last.save()
        self._log_intake(2000, 24)

        result = adapt_expenditure(self.user, self.strategy, today=TODAY)

        self.assertLess(result.trend_lb_per_week, 0)

    # -- the audit trail -------------------------------------------------
    def test_every_run_is_recorded_including_refusals(self):
        self._weigh_in_series(start_lb=180, lb_per_week=-1.0, points=3, every=7)
        adapt_expenditure(self.user, self.strategy, today=TODAY)
        self._log_intake(2000, 24)
        WeighIn.objects.filter(user=self.user).delete()
        self._weigh_in_series(start_lb=180, lb_per_week=-1.0, points=10, every=3)
        adapt_expenditure(self.user, self.strategy, today=TODAY, force=True)

        rows = list(StrategyAdjustment.objects.filter(user=self.user).order_by("created_at", "id"))
        self.assertEqual(len(rows), 2)
        self.assertFalse(rows[0].applied)
        self.assertTrue(rows[1].applied)
        self.assertEqual(rows[1].previous_expenditure, 2350)
        self.assertEqual(rows[1].new_expenditure, 2425)
