"""Everything a signed-in student owns: profile, strategy, food log, weigh-ins.

Three rules shape this module.

**One canonical unit.** Heights are centimetres and weights are kilograms in
the database, always, whatever the user's ``units`` setting says. The imperial
/ metric switch is a *presentation* choice: flipping it must not rewrite a
single row, because a conversion on write is a lossy round trip that drifts a
tenth of a pound every time somebody toggles the switch. The serializers in
``tracker/serializers.py`` convert on the way in and out, and the wire format
is pounds and inches to match the client contract in ``store/types.ts`` which
the UI already codes against.

**A date is the truth.** The UI shows "25", "Tue" and a *today* flag; none of
those are stored. They are a function of the date plus the viewer's timezone,
so storing them would let a row claim to be today forever. ``Profile.timezone``
decides when "today" starts for this user; the rest is derived at render time.

**Every row is owned.** Each model carries a FK to the user *and* names that FK
in its uniqueness constraints, so two accounts can hold the same date, the same
client id or the same custom food name without colliding, and no queryset can
accidentally span users.
"""

from __future__ import annotations

import zoneinfo
from datetime import date as date_cls

from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.utils import timezone

#: Conversions, in one place so no caller invents its own rounding.
LB_PER_KG = 2.2046226218487757
CM_PER_INCH = 2.54

#: Where a user lives if they never say. Texas A&M is in College Station.
DEFAULT_TIMEZONE = "America/Chicago"


def lb_from_kg(kg: float | None) -> float | None:
    return None if kg is None else kg * LB_PER_KG


def kg_from_lb(lb: float | None) -> float | None:
    return None if lb is None else lb / LB_PER_KG


def inches_from_cm(cm: float | None) -> float | None:
    return None if cm is None else cm / CM_PER_INCH


def cm_from_inches(inches: float | None) -> float | None:
    return None if inches is None else inches * CM_PER_INCH


class Profile(models.Model):
    """One row per account: who they are and the body the maths runs on."""

    class Sex(models.TextChoices):
        MALE = "male"
        FEMALE = "female"
        OTHER = "other"

    class ActivityLevel(models.TextChoices):
        SEDENTARY = "sedentary"
        LIGHT = "light"
        MODERATE = "moderate"
        ACTIVE = "active"

    class UnitSystem(models.TextChoices):
        IMPERIAL = "imperial"
        METRIC = "metric"

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="tracker_profile"
    )
    full_name = models.CharField(max_length=200, blank=True)
    username = models.CharField(max_length=64, blank=True)
    sex = models.CharField(max_length=8, choices=Sex.choices, default=Sex.OTHER)
    age = models.PositiveSmallIntegerField(
        default=20, validators=[MinValueValidator(13), MaxValueValidator(120)]
    )

    # Canonical metric. See the module docstring.
    height_cm = models.FloatField(default=172.72)  # 5'8"
    start_weight_kg = models.FloatField(default=75.0)
    current_weight_kg = models.FloatField(default=75.0)
    goal_weight_kg = models.FloatField(default=72.0)

    activity_level = models.CharField(
        max_length=12, choices=ActivityLevel.choices, default=ActivityLevel.MODERATE
    )
    #: Free-text lists, not FKs: ``store/dietary.ts`` offers presets but lets a
    #: user type anything, so a closed vocabulary here would reject real input.
    dietary_tags = models.JSONField(default=list, blank=True)
    allergies = models.JSONField(default=list, blank=True)
    units = models.CharField(
        max_length=8, choices=UnitSystem.choices, default=UnitSystem.IMPERIAL
    )
    meal_reminders = models.BooleanField(default=True)
    #: IANA name. Decides which calendar day a log entry belongs to, so a
    #: midnight snack in College Station is not filed against tomorrow in UTC.
    timezone = models.CharField(max_length=64, default=DEFAULT_TIMEZONE)

    onboarding_completed = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self) -> str:
        return self.full_name or self.username or f"profile:{self.user_id}"

    @property
    def tzinfo(self) -> zoneinfo.ZoneInfo:
        """The user's timezone, falling back rather than raising.

        A bad string here would otherwise break every read of the food log, and
        a stale tz name is not worth a 500.
        """
        try:
            return zoneinfo.ZoneInfo(self.timezone or DEFAULT_TIMEZONE)
        except zoneinfo.ZoneInfoNotFoundError:
            return zoneinfo.ZoneInfo(DEFAULT_TIMEZONE)

    def local_today(self) -> date_cls:
        return timezone.now().astimezone(self.tzinfo).date()

    # -- imperial views of the canonical columns -------------------------
    # The API speaks pounds and inches because the client contract does.
    # Keeping the conversion in settable properties means the serializer never
    # has to know which direction it is going, and there is exactly one place
    # where a factor could be wrong.

    @property
    def height_inches(self) -> float:
        return inches_from_cm(self.height_cm)

    @height_inches.setter
    def height_inches(self, value: float) -> None:
        self.height_cm = cm_from_inches(value)

    @property
    def start_weight_lb(self) -> float:
        return lb_from_kg(self.start_weight_kg)

    @start_weight_lb.setter
    def start_weight_lb(self, value: float) -> None:
        self.start_weight_kg = kg_from_lb(value)

    @property
    def current_weight_lb(self) -> float:
        return lb_from_kg(self.current_weight_kg)

    @current_weight_lb.setter
    def current_weight_lb(self, value: float) -> None:
        self.current_weight_kg = kg_from_lb(value)

    @property
    def goal_weight_lb(self) -> float:
        return lb_from_kg(self.goal_weight_kg)

    @goal_weight_lb.setter
    def goal_weight_lb(self, value: float) -> None:
        self.goal_weight_kg = kg_from_lb(value)


class Strategy(models.Model):
    """The three inputs the calorie plan is computed from.

    The plan itself (target, protein, fat, carbs, the chip label) is *derived*,
    never stored: ``services.strategy.compute_strategy_plan`` is a pure
    function of these three fields and costs microseconds, while a cached copy
    would be one more thing that can disagree with the inputs that produced it.
    ``expenditure`` is the only field the weekly adaptation writes, and every
    write it makes leaves a ``StrategyAdjustment`` behind.
    """

    class GoalMode(models.TextChoices):
        LOSE = "lose"
        MAINTAIN = "maintain"
        BUILD = "build"

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="tracker_strategy"
    )
    goal = models.CharField(max_length=10, choices=GoalMode.choices, default=GoalMode.LOSE)
    #: lb/week. Negative to lose, 0 to maintain, positive to build — the same
    #: sign convention as ``StrategyConfig.rate`` in the client.
    rate = models.FloatField(default=-1.0)
    #: kcal/day. A starting estimate until the adaptation has data to re-fit it.
    expenditure = models.IntegerField(default=2350)
    #: When the adaptation last *applied* a correction, so it can refuse to run
    #: twice in one week without scanning the adjustment table.
    last_adapted_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self) -> str:
        return f"{self.goal} {self.rate:+.2f} lb/wk @ {self.expenditure} kcal"


class StrategyAdjustment(models.Model):
    """An audit row for one run of the weekly adaptation.

    Written whether or not a correction was applied: a refusal ("only 4 weigh-
    ins in the window") is the thing a user most needs to see, and without the
    row the screen could only say "nothing happened".
    """

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="tracker_adjustments"
    )
    created_at = models.DateTimeField(auto_now_add=True)
    window_start = models.DateField()
    window_end = models.DateField()
    weigh_in_count = models.PositiveSmallIntegerField(default=0)
    intake_day_count = models.PositiveSmallIntegerField(default=0)
    #: Mean kcal/day over the days that had any entry logged.
    mean_intake = models.FloatField(default=0.0)
    #: Least-squares slope of the weigh-ins, lb/week.
    trend_lb_per_week = models.FloatField(default=0.0)
    #: intake - trend x 3500/7. What the data says they burn.
    observed_expenditure = models.FloatField(default=0.0)
    previous_expenditure = models.IntegerField(default=0)
    new_expenditure = models.IntegerField(default=0)
    applied = models.BooleanField(default=False)
    #: Machine-readable reason when ``applied`` is false, e.g. ``thin_data``.
    reason = models.CharField(max_length=40, blank=True)
    note = models.CharField(max_length=300, blank=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["user", "-created_at"])]

    def __str__(self) -> str:
        verb = "applied" if self.applied else f"skipped ({self.reason})"
        return f"adaptation {self.window_start}..{self.window_end} {verb}"


class LogDay(models.Model):
    """One calendar day of eating, in the user's own timezone."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="tracker_log_days"
    )
    date = models.DateField()
    note = models.CharField(max_length=300, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-date"]
        constraints = [
            models.UniqueConstraint(fields=["user", "date"], name="tracker_logday_user_date")
        ]
        indexes = [models.Index(fields=["user", "-date"])]

    def __str__(self) -> str:
        return f"{self.date} ({self.user_id})"


class LogEntry(models.Model):
    """One thing eaten. The row the whole offline queue exists to protect."""

    class Accent(models.TextChoices):
        KCAL = "k"
        PROTEIN = "p"
        FAT = "f"
        CARBS = "c"
        BRAND = "brand"

    day = models.ForeignKey(LogDay, on_delete=models.CASCADE, related_name="entries")
    name = models.CharField(max_length=200)
    #: The grey line under the name, e.g. "7:42 AM · Duncan". Rendered as given
    #: because only the client knows the wall-clock time it was logged at.
    meta = models.CharField(max_length=200, blank=True)
    kcal = models.FloatField(default=0, validators=[MinValueValidator(0)])
    protein = models.FloatField(default=0, validators=[MinValueValidator(0)])
    fat = models.FloatField(default=0, validators=[MinValueValidator(0)])
    carbs = models.FloatField(default=0, validators=[MinValueValidator(0)])
    price = models.DecimalField(
        max_digits=7, decimal_places=2, default=0, validators=[MinValueValidator(0)]
    )
    accent = models.CharField(max_length=5, choices=Accent.choices, default=Accent.BRAND)
    #: The curated dining food this came from, as a *plain string*. Deliberately
    #: not a FK: `dining` owns its own curation tree and re-runs it daily, and a
    #: hard reference would either block a re-curation or cascade a user's log
    #: away with it. A dangling id costs nothing — the macros are copied here.
    source_food_id = models.CharField(max_length=128, blank=True)
    quantity = models.FloatField(default=1.0, validators=[MinValueValidator(0)])
    unit = models.CharField(max_length=40, blank=True)
    #: Client-generated id from the offline queue. Makes a replayed create
    #: idempotent: the same meal enqueued once and flushed twice lands once.
    client_id = models.CharField(max_length=64, blank=True)
    logged_at = models.DateTimeField(default=timezone.now)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["logged_at", "id"]
        constraints = [
            # Scoped to the day, which is itself scoped to the user, so two
            # accounts can hand us the same client id. Blank is exempt: a write
            # that did not come through the queue has no id to dedupe on.
            models.UniqueConstraint(
                fields=["day", "client_id"],
                condition=~models.Q(client_id=""),
                name="tracker_logentry_day_client_id",
            )
        ]
        verbose_name_plural = "log entries"

    def __str__(self) -> str:
        return f"{self.name} ({self.kcal:.0f} kcal)"


class CustomFood(models.Model):
    """A food the user saved themselves. Mirrors ``FoodItem`` in the client."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="tracker_custom_foods"
    )
    name = models.CharField(max_length=200)
    #: ``FoodSource`` in the client. A row here is always "My Foods"; the field
    #: exists so a saved copy of a dining dish keeps its provenance if we ever
    #: let users fork one.
    source = models.CharField(max_length=32, default="My Foods")
    location = models.CharField(max_length=200, blank=True)
    section = models.CharField(max_length=200, blank=True)
    section_meta = models.CharField(max_length=200, blank=True)
    base_unit = models.CharField(max_length=40, default="1 serving")
    alt_unit = models.CharField(max_length=40, blank=True)
    alt_factor = models.FloatField(default=1.0, validators=[MinValueValidator(0)])
    kcal = models.FloatField(default=0, validators=[MinValueValidator(0)])
    protein = models.FloatField(default=0, validators=[MinValueValidator(0)])
    fat = models.FloatField(default=0, validators=[MinValueValidator(0)])
    carbs = models.FloatField(default=0, validators=[MinValueValidator(0)])
    #: USD per ``base_unit``.
    price = models.DecimalField(
        max_digits=7, decimal_places=2, default=0, validators=[MinValueValidator(0)]
    )
    dominant = models.CharField(
        max_length=5, choices=LogEntry.Accent.choices, default=LogEntry.Accent.BRAND
    )
    client_id = models.CharField(max_length=64, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        constraints = [
            models.UniqueConstraint(
                fields=["user", "client_id"],
                condition=~models.Q(client_id=""),
                name="tracker_customfood_user_client_id",
            )
        ]

    def __str__(self) -> str:
        return self.name


class WeighIn(models.Model):
    """One reading on one day. Re-weighing the same day replaces the reading."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="tracker_weigh_ins"
    )
    date = models.DateField()
    #: Canonical kilograms; the API speaks pounds. See the module docstring.
    weight_kg = models.FloatField()
    note = models.CharField(max_length=200, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["date"]
        constraints = [
            models.UniqueConstraint(fields=["user", "date"], name="tracker_weighin_user_date")
        ]
        indexes = [models.Index(fields=["user", "date"])]

    def __str__(self) -> str:
        return f"{self.date}: {self.weight_kg:.2f} kg"

    @property
    def weight_lb(self) -> float:
        return self.weight_kg * LB_PER_KG

    @weight_lb.setter
    def weight_lb(self, value: float) -> None:
        self.weight_kg = kg_from_lb(value)
