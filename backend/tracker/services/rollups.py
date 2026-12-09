"""Totals, spend, macro progress and streaks, computed on demand.

Nothing in here is denormalised. The food log of even a dedicated user is a few
thousand rows a year, each sum is one indexed aggregate over a single day, and
a stored total is a total that can be wrong — which matters more than usual
here, because the offline queue replays writes out of order and a cached sum
would need invalidating on every one of them. If a rollup ever shows up in a
profiler, the fix is a materialised daily total keyed on ``(user, date)``,
rebuilt from these functions so the numbers cannot diverge.
"""

from __future__ import annotations

from datetime import date as date_cls
from datetime import timedelta
from decimal import Decimal

from django.db.models import Count, Sum

from ..models import LB_PER_KG, LogDay, LogEntry, WeighIn

#: How far back the streak walk will look before giving up. A streak longer
#: than a year is not worth an unbounded scan.
MAX_STREAK_DAYS = 400


def day_totals(user, day: date_cls) -> dict:
    """Kcal, macros and spend for one day. Zeroes when nothing is logged."""
    row = LogEntry.objects.filter(day__user=user, day__date=day).aggregate(
        kcal=Sum("kcal"),
        p=Sum("protein"),
        f=Sum("fat"),
        c=Sum("carbs"),
        spend=Sum("price"),
        items=Count("id"),
    )
    spend = row["spend"] or Decimal("0")
    return {
        "kcal": round(float(row["kcal"] or 0.0)),
        "p": round(float(row["p"] or 0.0)),
        "f": round(float(row["f"] or 0.0)),
        "c": round(float(row["c"] or 0.0)),
        "spend": round(float(spend), 2),
        "items": row["items"] or 0,
    }


def totals_by_date(user, start: date_cls, end: date_cls) -> dict[date_cls, dict]:
    """One aggregate query for a whole range, for the log list and the charts."""
    rows = (
        LogEntry.objects.filter(day__user=user, day__date__gte=start, day__date__lte=end)
        .values("day__date")
        .annotate(
            kcal=Sum("kcal"),
            p=Sum("protein"),
            f=Sum("fat"),
            c=Sum("carbs"),
            spend=Sum("price"),
            items=Count("id"),
        )
    )
    return {
        row["day__date"]: {
            "kcal": round(float(row["kcal"] or 0.0)),
            "p": round(float(row["p"] or 0.0)),
            "f": round(float(row["f"] or 0.0)),
            "c": round(float(row["c"] or 0.0)),
            "spend": round(float(row["spend"] or 0), 2),
            "items": row["items"] or 0,
        }
        for row in rows
    }


def macro_progress(totals: dict, plan) -> dict:
    """Fraction of each target eaten so far, plus what is left.

    ``pct`` is uncapped on purpose: a dashboard ring that stops at 100 % hides
    the fact that someone is 600 kcal over, which is the one number they need.
    """

    def part(eaten: float, target: float) -> dict:
        target = float(target or 0)
        return {
            "eaten": round(eaten, 1),
            "target": round(target, 1),
            "remaining": round(target - eaten, 1),
            "pct": round((eaten / target) * 100, 1) if target > 0 else 0.0,
        }

    return {
        "kcal": part(totals["kcal"], plan.target),
        "protein": part(totals["p"], plan.protein),
        "fat": part(totals["f"], plan.fat),
        "carbs": part(totals["c"], plan.carbs),
    }


def logging_streak(user, today: date_cls) -> int:
    """Consecutive days with food logged, ending today.

    Today is allowed to be empty without breaking the streak: at eight in the
    morning nobody has logged breakfast yet, and telling them their 30-day run
    is over would be both wrong and the fastest way to lose them. An empty
    today simply does not count towards the total.
    """
    logged = set(
        LogDay.objects.filter(
            user=user,
            date__lte=today,
            date__gte=today - timedelta(days=MAX_STREAK_DAYS),
            entries__isnull=False,
        ).values_list("date", flat=True)
    )
    if not logged:
        return 0

    cursor = today if today in logged else today - timedelta(days=1)
    streak = 0
    while cursor in logged and streak < MAX_STREAK_DAYS:
        streak += 1
        cursor -= timedelta(days=1)
    return streak


def spend_window(user, start: date_cls, end: date_cls) -> dict:
    """What the food in a range cost, and the daily average over it."""
    total = LogEntry.objects.filter(
        day__user=user, day__date__gte=start, day__date__lte=end
    ).aggregate(spend=Sum("price"))["spend"] or Decimal("0")
    days = max(1, (end - start).days + 1)
    return {"total": round(float(total), 2), "per_day": round(float(total) / days, 2)}


def weight_series(user, today: date_cls, days: int) -> list[dict]:
    """Weigh-ins over the last ``days``, in the client's ``WeightPoint`` shape.

    Labels are formatted here rather than in the app so every platform renders
    the same string; the raw date rides along for anything that needs to sort.
    """
    start = today - timedelta(days=days - 1)
    rows = WeighIn.objects.filter(user=user, date__gte=start, date__lte=today).order_by("date")
    return [
        {
            "label": row.date.strftime("%b %d"),
            "w": round(row.weight_kg * LB_PER_KG, 1),
            "date": row.date.isoformat(),
        }
        for row in rows
    ]


def weight_trend(user, today: date_cls, days: int = 14) -> dict:
    """First, last and net change over a window. Null-safe when there is no data."""
    points = weight_series(user, today, days)
    if not points:
        return {"days": days, "first": None, "last": None, "change": None, "count": 0}
    first, last = points[0]["w"], points[-1]["w"]
    return {
        "days": days,
        "first": first,
        "last": last,
        "change": round(last - first, 1),
        "count": len(points),
    }
