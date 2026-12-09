"""The calorie plan, and the weekly re-fit of the number it rests on.

Two separate jobs live here.

``compute_strategy_plan`` is a **line-for-line port** of ``computeStrategyPlan``
in ``frontend/aggie-meal-prep/store/seedData.ts``. It has to agree with the
client to the integer, because the client renders the plan the instant a slider
moves and the server renders it again on the next fetch; a one-kcal difference
would make the target flicker. That is why the rounding helpers below imitate
JavaScript rather than using Python's own: ``Math.round`` rounds a half *up*
towards positive infinity (``Math.round(-0.5) === 0``) while Python's ``round``
rounds a half to even, and ``Number.prototype.toFixed`` rounds a half away from
zero while Python's ``format`` rounds to even. Those two differences are the
whole reason this file does not simply call ``round()``.

``adapt_expenditure`` is the other job: the plan is only as good as the
``expenditure`` guess feeding it, and that guess comes from a formula applied to
a 20-year-old who may or may not walk to campus. Given enough logged weight and
logged food we can stop guessing and measure it. See ``ADAPTATION`` below for
the method and, more importantly, for what it refuses to do.
"""

from __future__ import annotations

import math
from dataclasses import asdict, dataclass
from datetime import date as date_cls
from datetime import timedelta
from decimal import ROUND_HALF_UP, Decimal

from django.db.models import Sum
from django.utils import timezone

from ..models import LB_PER_KG, LogEntry, Strategy, StrategyAdjustment, WeighIn

# --------------------------------------------------------------------------
# JavaScript-compatible rounding
# --------------------------------------------------------------------------


def js_round(value: float) -> int:
    """``Math.round``: half rounds towards +Infinity, not towards even."""
    return math.floor(value + 0.5)


def js_to_fixed(value: float, digits: int) -> str:
    """``Number.prototype.toFixed``: half rounds away from zero."""
    quantum = Decimal(1).scaleb(-digits)
    return str(Decimal(str(value)).quantize(quantum, rounding=ROUND_HALF_UP))


# --------------------------------------------------------------------------
# The plan
# --------------------------------------------------------------------------


@dataclass(frozen=True)
class StrategyPlan:
    """Mirrors ``StrategyPlan`` in ``store/types.ts``, field for field."""

    delta: int
    target: int
    protein: int
    fat: int
    carbs: int
    goalChip: str  # noqa: N815 - the client's key; renaming it would need an adapter
    op: str
    opLabel: str  # noqa: N815
    pH: int  # noqa: N815
    fH: int  # noqa: N815

    def as_dict(self) -> dict:
        return asdict(self)


def compute_strategy_plan(goal: str = "lose", rate: float = -1.0, expenditure: int = 2350) -> StrategyPlan:
    """Port of ``computeStrategyPlan``. Same inputs must give the same numbers."""
    delta = 0 if goal == "maintain" else js_round(rate * 500)
    target = max(1200, expenditure + delta)
    protein = 175 if goal == "build" else 165
    fat = js_round((target * 0.3) / 9)
    carbs = max(40, js_round((target - protein * 4 - fat * 9) / 4))

    magnitude = abs(rate)
    rate_text = js_to_fixed(magnitude, 0) if magnitude % 1 == 0 else js_to_fixed(magnitude, 1)
    if goal == "maintain":
        goal_chip = "Goal: Maintain weight"
    elif goal == "build":
        goal_chip = f"Goal: Gain {rate_text} lb / week"
    else:
        goal_chip = f"Goal: Lose {rate_text} lb / week"

    # U+2212 MINUS SIGN, not a hyphen: the client renders it in a glyph slot
    # sized for it, and a hyphen there is visibly wrong.
    op = "−" if delta < 0 else "+"
    op_label = "Deficit" if delta < 0 else ("Adjustment" if delta == 0 else "Surplus")

    p_h = max(24, min(54, js_round((protein / 200) * 54)))
    f_h = max(18, min(40, js_round((fat / 100) * 40)))

    return StrategyPlan(
        delta=delta,
        target=target,
        protein=protein,
        fat=fat,
        carbs=carbs,
        goalChip=goal_chip,
        op=op,
        opLabel=op_label,
        pH=p_h,
        fH=f_h,
    )


def plan_for(strategy: Strategy) -> StrategyPlan:
    return compute_strategy_plan(strategy.goal, strategy.rate, strategy.expenditure)


# --------------------------------------------------------------------------
# The weekly adaptation
# --------------------------------------------------------------------------


class Adaptation:
    """Tunables for the expenditure re-fit, named so the tests can pin them."""

    #: Days of history considered. Four weeks is long enough to out-weigh a
    #: salty weekend and short enough to still describe the current body.
    WINDOW_DAYS = 28
    #: Narrowest span of weigh-ins we will fit a line through. Below two weeks
    #: water weight dominates the signal completely.
    MIN_SPAN_DAYS = 14
    MIN_WEIGH_INS = 6
    MIN_INTAKE_DAYS = 10
    #: A day with almost nothing logged is an unlogged day wearing a hat; it
    #: would drag the mean intake down and invent a deficit that never existed.
    MIN_KCAL_FOR_A_LOGGED_DAY = 500
    #: The classic Wishnofsky figure. It is an approximation — see the honesty
    #: note in docs/API.md — but it is the approximation the whole app's
    #: ``rate x 500`` deficit maths is already built on, so using anything else
    #: here would make the plan and the correction disagree.
    KCAL_PER_LB = 3500.0
    #: We move only part-way towards the estimate. A four-week trend still has
    #: real noise in it, and a damped correction converges without oscillating.
    DAMPING = 0.5
    #: Hard ceiling on one week's correction, kcal/day. Protects against a
    #: stomach bug, a holiday, or a scale read in shoes.
    MAX_WEEKLY_CORRECTION = 150
    #: Nothing outside this is a human's daily burn.
    MIN_EXPENDITURE = 1200
    MAX_EXPENDITURE = 6000
    #: It is called the *weekly* adaptation.
    MIN_DAYS_BETWEEN_RUNS = 6


@dataclass(frozen=True)
class AdaptationResult:
    applied: bool
    reason: str
    note: str
    previous_expenditure: int
    new_expenditure: int
    observed_expenditure: float
    trend_lb_per_week: float
    mean_intake: float
    weigh_in_count: int
    intake_day_count: int
    window_start: date_cls
    window_end: date_cls
    adjustment: StrategyAdjustment | None = None


def _least_squares_slope(xs: list[float], ys: list[float]) -> float:
    """Slope of the best-fit line, per unit x.

    Deliberately not ``(last - first) / days``: the first and last readings are
    two samples of a noisy signal, and a single morning after pizza can flip
    the sign of a real trend. Every reading gets a vote here.
    """
    n = len(xs)
    mean_x = sum(xs) / n
    mean_y = sum(ys) / n
    denominator = sum((x - mean_x) ** 2 for x in xs)
    if denominator == 0:
        return 0.0
    return sum((x - mean_x) * (y - mean_y) for x, y in zip(xs, ys)) / denominator


def _daily_intake(user, start: date_cls, end: date_cls) -> dict[date_cls, float]:
    rows = (
        LogEntry.objects.filter(day__user=user, day__date__gte=start, day__date__lte=end)
        .values("day__date")
        .annotate(total=Sum("kcal"))
    )
    return {row["day__date"]: float(row["total"] or 0.0) for row in rows}


def adapt_expenditure(
    user,
    strategy: Strategy,
    *,
    today: date_cls | None = None,
    force: bool = False,
    record: bool = True,
) -> AdaptationResult:
    """Re-fit ``strategy.expenditure`` from what actually happened.

    The method, in full:

    1. Take the last ``WINDOW_DAYS`` days of weigh-ins and of logged intake.
    2. Fit a least-squares line through the weigh-ins to get a trend in lb/week.
       A trend, not a difference between two readings.
    3. Average intake over the days that were genuinely logged.
    4. ``observed = mean_intake - trend_per_day x 3500``. Losing a pound a week
       while eating 2200 means burning about 2700.
    5. Move ``DAMPING`` of the way from the current figure to the observed one,
       clamped to ``MAX_WEEKLY_CORRECTION`` and then into a human range.

    It refuses, and records why, when the window is too thin (too few weigh-ins,
    too short a span, too few logged days) or when it ran less than
    ``MIN_DAYS_BETWEEN_RUNS`` ago. ``force`` skips only the last of those — no
    flag makes it adapt on thin data, because the output would be noise with a
    number's confidence.
    """
    today = today or timezone.now().date()
    window_start = today - timedelta(days=Adaptation.WINDOW_DAYS - 1)

    weigh_ins = list(
        WeighIn.objects.filter(user=user, date__gte=window_start, date__lte=today).order_by("date")
    )
    intake_by_date = _daily_intake(user, window_start, today)
    logged = {
        day: kcal
        for day, kcal in intake_by_date.items()
        if kcal >= Adaptation.MIN_KCAL_FOR_A_LOGGED_DAY
    }

    span_days = (weigh_ins[-1].date - weigh_ins[0].date).days if len(weigh_ins) >= 2 else 0
    mean_intake = (sum(logged.values()) / len(logged)) if logged else 0.0

    trend_lb_per_week = 0.0
    if len(weigh_ins) >= 2 and span_days > 0:
        origin = weigh_ins[0].date
        xs = [float((w.date - origin).days) for w in weigh_ins]
        ys = [w.weight_kg * LB_PER_KG for w in weigh_ins]
        trend_lb_per_week = _least_squares_slope(xs, ys) * 7.0

    observed = mean_intake - (trend_lb_per_week / 7.0) * Adaptation.KCAL_PER_LB

    def finish(
        applied: bool, reason: str, note: str, new_expenditure: int
    ) -> AdaptationResult:
        adjustment = None
        if record:
            adjustment = StrategyAdjustment.objects.create(
                user=user,
                window_start=window_start,
                window_end=today,
                weigh_in_count=len(weigh_ins),
                intake_day_count=len(logged),
                mean_intake=round(mean_intake, 1),
                trend_lb_per_week=round(trend_lb_per_week, 3),
                observed_expenditure=round(observed, 1),
                previous_expenditure=strategy.expenditure,
                new_expenditure=new_expenditure,
                applied=applied,
                reason=reason,
                note=note[:300],
            )
        return AdaptationResult(
            applied=applied,
            reason=reason,
            note=note,
            previous_expenditure=strategy.expenditure,
            new_expenditure=new_expenditure,
            observed_expenditure=round(observed, 1),
            trend_lb_per_week=round(trend_lb_per_week, 3),
            mean_intake=round(mean_intake, 1),
            weigh_in_count=len(weigh_ins),
            intake_day_count=len(logged),
            window_start=window_start,
            window_end=today,
            adjustment=adjustment,
        )

    if not force and strategy.last_adapted_at:
        since = (timezone.now() - strategy.last_adapted_at).days
        if since < Adaptation.MIN_DAYS_BETWEEN_RUNS:
            return finish(
                False,
                "too_soon",
                f"Adapted {since} day(s) ago; this runs at most weekly.",
                strategy.expenditure,
            )

    if len(weigh_ins) < Adaptation.MIN_WEIGH_INS:
        return finish(
            False,
            "thin_data",
            f"Need {Adaptation.MIN_WEIGH_INS} weigh-ins in the last "
            f"{Adaptation.WINDOW_DAYS} days; have {len(weigh_ins)}.",
            strategy.expenditure,
        )
    if span_days < Adaptation.MIN_SPAN_DAYS:
        return finish(
            False,
            "thin_data",
            f"Weigh-ins span {span_days} day(s); need {Adaptation.MIN_SPAN_DAYS} "
            "before a weight trend means anything.",
            strategy.expenditure,
        )
    if len(logged) < Adaptation.MIN_INTAKE_DAYS:
        return finish(
            False,
            "thin_data",
            f"Need {Adaptation.MIN_INTAKE_DAYS} days of logged food; have {len(logged)}.",
            strategy.expenditure,
        )

    raw_correction = observed - strategy.expenditure
    damped = raw_correction * Adaptation.DAMPING
    clamped = max(-Adaptation.MAX_WEEKLY_CORRECTION, min(Adaptation.MAX_WEEKLY_CORRECTION, damped))
    new_expenditure = int(
        max(
            Adaptation.MIN_EXPENDITURE,
            min(Adaptation.MAX_EXPENDITURE, round(strategy.expenditure + clamped)),
        )
    )

    if new_expenditure == strategy.expenditure:
        return finish(
            False,
            "no_change",
            "The data already agrees with your current expenditure.",
            strategy.expenditure,
        )

    clamp_note = " Correction was capped for safety." if abs(damped) > abs(clamped) else ""
    result = finish(
        True,
        "",
        f"Your log suggests about {observed:.0f} kcal/day while the trend ran "
        f"{trend_lb_per_week:+.2f} lb/week.{clamp_note}",
        new_expenditure,
    )
    strategy.expenditure = new_expenditure
    strategy.last_adapted_at = timezone.now()
    strategy.save(update_fields=["expenditure", "last_adapted_at", "updated_at"])
    return result
