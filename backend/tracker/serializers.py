"""The wire format, and the only place units are converted.

Two conventions, both chosen to keep the client free of adapters:

* **camelCase keys and imperial numbers.** ``store/types.ts`` was written
  before this API existed and seven screens already read it, so the JSON here
  is shaped to it exactly: ``heightInches``, ``currentWeightLb``, ``p``/``f``/
  ``c`` for the macros. The database stores centimetres and kilograms (see
  ``tracker/models.py``); the conversion happens here, on both edges, and
  nowhere else. A user switching to metric changes what the *app* prints, not
  what any of this sends.
* **Ids are strings.** The client's ``FoodItem.id`` and ``FoodLogEntry.id`` are
  strings — some of them are curated dining ids — so an integer primary key is
  serialised as its decimal string rather than making the UI accept a union.

Validation is deliberately strict on anything that would poison the maths
(ages, weights, rates) and deliberately *lenient* on a calorie count that does
not quite match its macros: recipe macros are rounded, dining-hall numbers are
estimates, and rejecting the entry would mean the meal does not get logged at
all. Those come back as ``warnings`` on the entry instead.
"""

from __future__ import annotations

from datetime import timedelta

from django.utils import timezone
from rest_framework import serializers

from .models import (
    CustomFood,
    LogDay,
    LogEntry,
    Profile,
    Strategy,
    StrategyAdjustment,
    WeighIn,
    cm_from_inches,
    inches_from_cm,
    kg_from_lb,
    lb_from_kg,
)

#: A log date may be one day ahead of the server's idea of today: the user's
#: timezone can be ahead of UTC and a phone's clock drifts. Anything further is
#: a typo or a bad client, not a meal.
FUTURE_DATE_SLACK = timedelta(days=1)

#: Below this the 4/9/4 check is meaningless — a stick of gum is all rounding.
MACRO_CHECK_MIN_KCAL = 50
#: How far the macro-derived calories may sit from the stated ones before we
#: say something. Generous: 4/9/4 is itself an approximation.
MACRO_CHECK_TOLERANCE = 0.25


def validate_not_far_future(value):
    if value > timezone.now().date() + FUTURE_DATE_SLACK:
        raise serializers.ValidationError("That date is in the future.")
    return value


def macro_warnings(kcal: float, protein: float, fat: float, carbs: float) -> list[str]:
    """Flag a calorie count its macros cannot explain. Never rejects."""
    derived = protein * 4 + fat * 9 + carbs * 4
    if kcal < MACRO_CHECK_MIN_KCAL and derived < MACRO_CHECK_MIN_KCAL:
        return []
    reference = max(kcal, derived, MACRO_CHECK_MIN_KCAL)
    if abs(kcal - derived) / reference > MACRO_CHECK_TOLERANCE:
        return [
            f"Macros work out to about {derived:.0f} kcal, not {kcal:.0f}. "
            "Logged as entered."
        ]
    return []


# --------------------------------------------------------------------------
# Profile
# --------------------------------------------------------------------------


class ProfileSerializer(serializers.ModelSerializer):
    """``UserProfile`` from ``store/types.ts``, plus timezone and onboarding."""

    fullName = serializers.CharField(source="full_name", allow_blank=True, required=False, max_length=200)
    email = serializers.SerializerMethodField()
    heightInches = serializers.FloatField(min_value=30, max_value=100, required=False)
    startWeightLb = serializers.FloatField(min_value=50, max_value=1200, required=False)
    currentWeightLb = serializers.FloatField(min_value=50, max_value=1200, required=False)
    goalWeightLb = serializers.FloatField(min_value=50, max_value=1200, required=False)
    activityLevel = serializers.ChoiceField(
        source="activity_level", choices=Profile.ActivityLevel.choices, required=False
    )
    dietaryTags = serializers.ListField(
        source="dietary_tags",
        child=serializers.CharField(max_length=64),
        required=False,
        max_length=40,
    )
    allergies = serializers.ListField(
        child=serializers.CharField(max_length=64), required=False, max_length=40
    )
    mealReminders = serializers.BooleanField(source="meal_reminders", required=False)
    hasCompletedOnboarding = serializers.BooleanField(
        source="onboarding_completed", required=False
    )

    class Meta:
        model = Profile
        fields = [
            "fullName",
            "username",
            "email",
            "sex",
            "age",
            "heightInches",
            "startWeightLb",
            "currentWeightLb",
            "goalWeightLb",
            "activityLevel",
            "dietaryTags",
            "allergies",
            "units",
            "mealReminders",
            "timezone",
            "hasCompletedOnboarding",
        ]

    def get_email(self, obj: Profile) -> str:
        # Identity is Firebase's; the profile only mirrors it so the More screen
        # has something to show without a second request.
        return obj.user.email or ""

    def to_representation(self, instance: Profile) -> dict:
        data = super().to_representation(instance)
        data["heightInches"] = round(inches_from_cm(instance.height_cm) or 0, 1)
        data["startWeightLb"] = round(lb_from_kg(instance.start_weight_kg) or 0, 1)
        data["currentWeightLb"] = round(lb_from_kg(instance.current_weight_kg) or 0, 1)
        data["goalWeightLb"] = round(lb_from_kg(instance.goal_weight_kg) or 0, 1)
        return data

    def validate_timezone(self, value: str) -> str:
        import zoneinfo

        if value and value not in zoneinfo.available_timezones():
            raise serializers.ValidationError("Not a known IANA timezone name.")
        return value

    def validate(self, attrs: dict) -> dict:
        # The imperial inputs are declared above with `heightInches` style names
        # and no `source`, so they arrive here under those keys; translate them
        # into the canonical metric columns before the model ever sees them.
        mapping = {
            "heightInches": ("height_cm", cm_from_inches),
            "startWeightLb": ("start_weight_kg", kg_from_lb),
            "currentWeightLb": ("current_weight_kg", kg_from_lb),
            "goalWeightLb": ("goal_weight_kg", kg_from_lb),
        }
        for wire_key, (column, convert) in mapping.items():
            if wire_key in attrs:
                attrs[column] = convert(attrs.pop(wire_key))
        return attrs


# --------------------------------------------------------------------------
# Strategy
# --------------------------------------------------------------------------


class StrategySerializer(serializers.ModelSerializer):
    """``StrategyConfig``. The plan it implies is served separately."""

    rate = serializers.FloatField(min_value=-3.0, max_value=3.0)
    expenditure = serializers.IntegerField(min_value=800, max_value=8000)

    class Meta:
        model = Strategy
        fields = ["goal", "rate", "expenditure"]

    def validate(self, attrs: dict) -> dict:
        goal = attrs.get("goal", getattr(self.instance, "goal", Strategy.GoalMode.LOSE))
        rate = attrs.get("rate", getattr(self.instance, "rate", 0.0))
        # The client's slider enforces this, but the API is the contract: a
        # "lose" goal with a positive rate would produce a surplus labelled
        # Deficit, which is worse than an error.
        if goal == Strategy.GoalMode.LOSE and rate > 0:
            raise serializers.ValidationError({"rate": ["Losing weight needs a rate of 0 or less."]})
        if goal == Strategy.GoalMode.BUILD and rate < 0:
            raise serializers.ValidationError({"rate": ["Building needs a rate of 0 or more."]})
        if goal == Strategy.GoalMode.MAINTAIN and rate != 0:
            attrs["rate"] = 0.0
        return attrs


class StrategyAdjustmentSerializer(serializers.ModelSerializer):
    createdAt = serializers.DateTimeField(source="created_at", read_only=True)
    windowStart = serializers.DateField(source="window_start", read_only=True)
    windowEnd = serializers.DateField(source="window_end", read_only=True)
    weighInCount = serializers.IntegerField(source="weigh_in_count", read_only=True)
    intakeDayCount = serializers.IntegerField(source="intake_day_count", read_only=True)
    meanIntake = serializers.FloatField(source="mean_intake", read_only=True)
    trendLbPerWeek = serializers.FloatField(source="trend_lb_per_week", read_only=True)
    observedExpenditure = serializers.FloatField(source="observed_expenditure", read_only=True)
    previousExpenditure = serializers.IntegerField(source="previous_expenditure", read_only=True)
    newExpenditure = serializers.IntegerField(source="new_expenditure", read_only=True)

    class Meta:
        model = StrategyAdjustment
        fields = [
            "id",
            "createdAt",
            "windowStart",
            "windowEnd",
            "weighInCount",
            "intakeDayCount",
            "meanIntake",
            "trendLbPerWeek",
            "observedExpenditure",
            "previousExpenditure",
            "newExpenditure",
            "applied",
            "reason",
            "note",
        ]


# --------------------------------------------------------------------------
# Food log
# --------------------------------------------------------------------------


class LogEntrySerializer(serializers.ModelSerializer):
    """``FoodLogEntry`` plus the provenance the UI does not render yet."""

    id = serializers.SerializerMethodField()
    p = serializers.FloatField(source="protein", min_value=0, max_value=2000, required=False)
    f = serializers.FloatField(source="fat", min_value=0, max_value=2000, required=False)
    c = serializers.FloatField(source="carbs", min_value=0, max_value=2000, required=False)
    kcal = serializers.FloatField(min_value=0, max_value=20000)
    price = serializers.FloatField(min_value=0, max_value=10000, required=False)
    sourceFoodId = serializers.CharField(
        source="source_food_id", required=False, allow_blank=True, max_length=128
    )
    clientId = serializers.CharField(
        source="client_id", required=False, allow_blank=True, max_length=64
    )
    loggedAt = serializers.DateTimeField(source="logged_at", required=False)
    warnings = serializers.SerializerMethodField()

    class Meta:
        model = LogEntry
        fields = [
            "id",
            "name",
            "meta",
            "kcal",
            "p",
            "f",
            "c",
            "price",
            "accent",
            "sourceFoodId",
            "quantity",
            "unit",
            "clientId",
            "loggedAt",
            "warnings",
        ]

    def get_id(self, obj: LogEntry) -> str:
        return str(obj.pk)

    def get_warnings(self, obj: LogEntry) -> list[str]:
        return macro_warnings(obj.kcal, obj.protein, obj.fat, obj.carbs)


class LogDaySerializer(serializers.ModelSerializer):
    """``LogDay``, with ``dayNum``/``dow``/``today`` derived, never stored.

    The viewer's timezone comes in through the serializer context because only
    the request knows whose profile is being rendered.
    """

    id = serializers.SerializerMethodField()
    dayNum = serializers.SerializerMethodField()
    dow = serializers.SerializerMethodField()
    today = serializers.SerializerMethodField()
    items = LogEntrySerializer(source="entries", many=True, read_only=True)
    totals = serializers.SerializerMethodField()

    class Meta:
        model = LogDay
        fields = ["id", "date", "dayNum", "dow", "today", "note", "items", "totals"]
        read_only_fields = ["date"]

    def get_id(self, obj: LogDay) -> str:
        return obj.date.isoformat()

    def get_dayNum(self, obj: LogDay) -> str:  # noqa: N802 - client key
        return f"{obj.date.day:02d}"

    def get_dow(self, obj: LogDay) -> str:
        return obj.date.strftime("%a")

    def get_today(self, obj: LogDay) -> bool:
        return obj.date == self.context.get("local_today")

    def get_totals(self, obj: LogDay) -> dict:
        # Summed from the entries already loaded by `prefetch_related`, so a
        # 30-day list is one extra query rather than thirty aggregates.
        entries = list(obj.entries.all())
        spend = sum(float(entry.price) for entry in entries)
        return {
            "kcal": round(sum(entry.kcal for entry in entries)),
            "p": round(sum(entry.protein for entry in entries)),
            "f": round(sum(entry.fat for entry in entries)),
            "c": round(sum(entry.carbs for entry in entries)),
            "spend": round(spend, 2),
            "items": len(entries),
        }


# --------------------------------------------------------------------------
# Custom foods and weigh-ins
# --------------------------------------------------------------------------


class CustomFoodSerializer(serializers.ModelSerializer):
    """``FoodItem``. ``source`` is pinned so a row cannot claim to be curated."""

    id = serializers.SerializerMethodField()
    sectionMeta = serializers.CharField(
        source="section_meta", required=False, allow_blank=True, max_length=200
    )
    baseUnit = serializers.CharField(source="base_unit", required=False, max_length=40)
    altUnit = serializers.CharField(
        source="alt_unit", required=False, allow_blank=True, max_length=40
    )
    altFactor = serializers.FloatField(source="alt_factor", required=False, min_value=0, max_value=1000)
    p = serializers.FloatField(source="protein", min_value=0, max_value=2000, required=False)
    f = serializers.FloatField(source="fat", min_value=0, max_value=2000, required=False)
    c = serializers.FloatField(source="carbs", min_value=0, max_value=2000, required=False)
    kcal = serializers.FloatField(min_value=0, max_value=20000)
    price = serializers.FloatField(min_value=0, max_value=10000, required=False)
    source = serializers.CharField(read_only=True)
    clientId = serializers.CharField(
        source="client_id", required=False, allow_blank=True, max_length=64
    )
    warnings = serializers.SerializerMethodField()

    class Meta:
        model = CustomFood
        fields = [
            "id",
            "name",
            "source",
            "location",
            "section",
            "sectionMeta",
            "baseUnit",
            "altUnit",
            "altFactor",
            "kcal",
            "p",
            "f",
            "c",
            "price",
            "dominant",
            "clientId",
            "warnings",
        ]

    def get_id(self, obj: CustomFood) -> str:
        return str(obj.pk)

    def get_warnings(self, obj: CustomFood) -> list[str]:
        return macro_warnings(obj.kcal, obj.protein, obj.fat, obj.carbs)


class WeighInSerializer(serializers.ModelSerializer):
    """One reading. The API speaks pounds; the column holds kilograms."""

    weightLb = serializers.FloatField(min_value=50, max_value=1200)
    label = serializers.SerializerMethodField()

    class Meta:
        model = WeighIn
        fields = ["date", "weightLb", "label", "note"]

    def get_label(self, obj: WeighIn) -> str:
        return obj.date.strftime("%b %d")

    def validate_date(self, value):
        return validate_not_far_future(value)

    def to_representation(self, instance: WeighIn) -> dict:
        data = super().to_representation(instance)
        data["weightLb"] = round(instance.weight_lb, 1)
        return data

    def validate(self, attrs: dict) -> dict:
        if "weightLb" in attrs:
            attrs["weight_kg"] = kg_from_lb(attrs.pop("weightLb"))
        return attrs


# --------------------------------------------------------------------------
# Bootstrap
# --------------------------------------------------------------------------


class BootstrapSerializer(serializers.Serializer):
    """The onboarding payload: a profile and a strategy in one round trip.

    Idempotent by construction — both halves are optional partial updates, so
    replaying it (which the offline queue will, after a flaky first run) only
    ever rewrites the same values.
    """

    profile = ProfileSerializer(required=False, partial=True)
    strategy = StrategySerializer(required=False, partial=True)
    #: Marks onboarding done in the same call that supplies its answers.
    completeOnboarding = serializers.BooleanField(required=False, default=True)
