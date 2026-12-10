from django.db import models


class DiningLocation(models.Model):
    """A TAMU dining outlet from Dine On Campus, including halls and retail."""

    external_id = models.CharField(max_length=32, unique=True)
    name = models.CharField(max_length=200)
    slug = models.CharField(max_length=200, blank=True)
    kind = models.CharField(
        max_length=32,
        blank=True,
        help_text="webtrition, concept, or menubuilder",
    )
    area = models.CharField(max_length=120, blank=True)
    listed_for_menus = models.BooleanField(default=False)
    status_label = models.CharField(max_length=32, blank=True)
    status_message = models.CharField(max_length=200, blank=True)
    address = models.CharField(max_length=200, blank=True)
    city = models.CharField(max_length=80, blank=True)
    state = models.CharField(max_length=40, blank=True)
    zip_code = models.CharField(max_length=20, blank=True)
    lat = models.FloatField(null=True, blank=True)
    lon = models.FloatField(null=True, blank=True)
    cuisines = models.JSONField(default=list, blank=True)
    hours = models.JSONField(default=list, blank=True)
    pays_with_dining_dollars = models.BooleanField(null=True, blank=True)
    pays_with_meal_swipe = models.BooleanField(null=True, blank=True)
    source = models.CharField(max_length=32, blank=True)

    class Meta:
        ordering = ["area", "name"]

    def __str__(self) -> str:
        return self.name


class MenuPublication(models.Model):
    """One location's published menu for a single date."""

    class Quality(models.TextChoices):
        OK = "ok", "Usable"
        EMPTY = "empty", "No items published"
        MISASSIGNED = "misassigned", "Drink list on a food station"

    location = models.ForeignKey(DiningLocation, on_delete=models.CASCADE, related_name="menus")
    date = models.DateField(db_index=True)
    quality = models.CharField(max_length=16, choices=Quality.choices)
    periods = models.JSONField(default=list, blank=True)
    fetched_at = models.DateTimeField()

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["location", "date"], name="unique_location_menu_date")
        ]
        ordering = ["date", "location__name"]

    def __str__(self) -> str:
        return f"{self.location.name} {self.date}"


class MenuItem(models.Model):
    publication = models.ForeignKey(MenuPublication, on_delete=models.CASCADE, related_name="items")
    external_id = models.CharField(max_length=32, blank=True)
    name = models.CharField(max_length=300)
    description = models.TextField(blank=True)
    portion = models.CharField(max_length=80, blank=True)
    calories = models.FloatField(null=True, blank=True)
    protein_g = models.FloatField(null=True, blank=True)
    fat_g = models.FloatField(null=True, blank=True)
    carbs_g = models.FloatField(null=True, blank=True)
    fiber_g = models.FloatField(null=True, blank=True)
    sodium_mg = models.FloatField(null=True, blank=True)
    ingredients = models.TextField(blank=True)
    tags = models.JSONField(default=list, blank=True)
    station = models.CharField(max_length=120, blank=True)
    period = models.CharField(max_length=40, blank=True)

    class Meta:
        ordering = ["period", "station", "name"]
        indexes = [
            models.Index(fields=["name"]),
        ]

    def __str__(self) -> str:
        return self.name


# --------------------------------------------------------------------------
# Curation layer
# --------------------------------------------------------------------------
# Everything above is the scrape as Dine On Campus published it: one row per
# item per period per station per day, macros missing on roughly a sixth of
# items overall and on 41 % of dining-hall items. The app cannot show that.
# Everything below is the curated view the API serves: one row per dish per
# location, deduplicated across periods and days, with macros filled in where
# they can be defended and flagged where they cannot.


class MacroSource(models.TextChoices):
    """Where a nutrition number came from. Never collapse these two."""

    MEASURED = "measured", "Published by Dine On Campus"
    ESTIMATED = "estimated", "Estimated from portion and ingredients"
    UNKNOWN = "unknown", "Not known"


class Confidence(models.TextChoices):
    HIGH = "high", "High"
    MEDIUM = "medium", "Medium"
    LOW = "low", "Low"
    NONE = "none", "None"


class CuratedFood(models.Model):
    """One dish at one location, as the Add Food screen wants it.

    The primary key is derived, not auto-numbered: ``<name-slug>-<hash>`` over
    the location's external id and the dish's merge key. Tomorrow's scrape
    re-derives the same string for the same dish, so a logged meal that stores
    this id keeps pointing at the right food even though every ``MenuItem`` row
    behind it was deleted and rebuilt overnight.
    """

    class Category(models.TextChoices):
        FOOD = "food", "Food"
        DRINK = "drink", "Drink"
        CONDIMENT = "condiment", "Condiment or dressing"

    class PriceBasis(models.TextChoices):
        SWIPE_SHARE = "swipe_share", "Modelled share of a meal swipe"
        RETAIL_ESTIMATE = "retail_estimate", "Estimated retail menu price"
        UNKNOWN = "unknown", "Not known"

    class AllergenConfidence(models.TextChoices):
        DECLARED = "declared", "From the location's own allergen tags"
        INFERRED = "inferred", "Read out of the ingredient text"
        UNKNOWN = "unknown", "No allergen information at all"

    id = models.CharField(max_length=72, primary_key=True)
    location = models.ForeignKey(
        DiningLocation, on_delete=models.CASCADE, related_name="curated_foods"
    )
    name = models.CharField(max_length=300)
    #: Lower-cased, punctuation-stripped, portion-noise-free name. Two scraped
    #: spellings that normalise to this are the same dish.
    normalized_name = models.CharField(max_length=300, db_index=True)
    #: ``normalized_name`` plus any dietary marker lifted out of the raw name,
    #: so a "- GF" variant cannot be absorbed into the ordinary one.
    merge_key = models.CharField(max_length=320)
    description = models.TextField(blank=True)
    ingredients = models.TextField(blank=True)
    category = models.CharField(max_length=16, choices=Category.choices, default=Category.FOOD)

    #: Canonical station for this dish. Drinks and condiments are moved off
    #: whatever food station the feed filed them under; see curation.py.
    station = models.CharField(max_length=120, blank=True)
    stations = models.JSONField(default=list, blank=True)
    periods = models.JSONField(default=list, blank=True)

    serving_label = models.CharField(max_length=80, blank=True)
    serving_grams = models.FloatField(null=True, blank=True)

    calories = models.FloatField(null=True, blank=True)
    protein_g = models.FloatField(null=True, blank=True)
    fat_g = models.FloatField(null=True, blank=True)
    carbs_g = models.FloatField(null=True, blank=True)
    fiber_g = models.FloatField(null=True, blank=True)
    sodium_mg = models.FloatField(null=True, blank=True)

    #: Worst source across the four macros the client displays, so a client
    #: that reads one field still never calls an estimate measured.
    macro_source = models.CharField(
        max_length=16, choices=MacroSource.choices, default=MacroSource.UNKNOWN
    )
    macro_confidence = models.CharField(
        max_length=8, choices=Confidence.choices, default=Confidence.NONE
    )
    #: Per-nutrient provenance, ``{"calories": "measured", "fiber_g": "unknown", ...}``.
    #: A fixed six-key map read on every serialization: a column of its own per
    #: nutrient would mean six joins to render one search result, and the audit
    #: trail that *is* bulky lives in NutritionEstimate instead.
    macro_provenance = models.JSONField(default=dict, blank=True)

    price = models.DecimalField(max_digits=6, decimal_places=2, null=True, blank=True)
    price_basis = models.CharField(
        max_length=20, choices=PriceBasis.choices, default=PriceBasis.UNKNOWN
    )
    price_note = models.CharField(max_length=200, blank=True)

    dietary_tags = models.JSONField(default=list, blank=True)
    allergens = models.JSONField(default=list, blank=True)
    #: "May contain" style tags (the feed marks these with a trailing ``*``).
    allergens_possible = models.JSONField(default=list, blank=True)
    allergen_confidence = models.CharField(
        max_length=12,
        choices=AllergenConfidence.choices,
        default=AllergenConfidence.UNKNOWN,
    )
    #: Allergen tags exactly as the location published them, kept so a future
    #: vocabulary change can be re-derived without another scrape.
    source_tags = models.JSONField(default=list, blank=True)

    times_seen = models.PositiveIntegerField(default=0)
    first_seen = models.DateField(null=True, blank=True)
    last_seen = models.DateField(null=True, blank=True)
    on_menu = models.BooleanField(default=False, help_text="On the most recently curated menu.")
    #: Name + station + description + ingredient head, lower-cased. The search
    #: endpoint ANDs an icontains per query token over this: no extension to
    #: install on SQLite, and a trigram or tsvector index drops straight onto
    #: it on Postgres without the query changing.
    search_text = models.TextField(blank=True)

    curated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["location__name", "name"]
        constraints = [
            models.UniqueConstraint(
                fields=["location", "merge_key"], name="unique_curated_food_per_location"
            )
        ]
        indexes = [
            models.Index(fields=["category", "on_menu"]),
            models.Index(fields=["location", "category"]),
            models.Index(fields=["macro_source"]),
        ]

    def __str__(self) -> str:
        return f"{self.name} @ {self.location.name}"

    @property
    def has_usable_macros(self) -> bool:
        """True when the four macros the client renders are all present."""
        return None not in (self.calories, self.protein_g, self.fat_g, self.carbs_g)


class NutritionEstimate(models.Model):
    """Why a food's macros say what they say, for the rows we estimated.

    Split off CuratedFood because it is write-once, read-almost-never (admin,
    tests, the odd "where did 540 kcal come from?") and because the component
    breakdown is far bulkier than the six numbers it explains.
    """

    food = models.OneToOneField(CuratedFood, on_delete=models.CASCADE, related_name="estimate")
    method = models.CharField(max_length=40)
    confidence = models.CharField(max_length=8, choices=Confidence.choices)
    assumed_serving_grams = models.FloatField(null=True, blank=True)
    #: ``[{"component": "bread_white", "grams": 56}, ...]`` -- the recipe the
    #: numbers were summed from.
    components = models.JSONField(default=list, blank=True)
    basis = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now=True)

    def __str__(self) -> str:
        return f"{self.food_id} ({self.method}, {self.confidence})"


class CuratedMenuEntry(models.Model):
    """A curated dish's appearance on one date, at one period and station.

    The join that lets ``/menus/?date=`` answer "what is at Sbisa for lunch"
    without re-reading the raw items, and the only place a date lives after
    curation: CuratedFood itself is date-less on purpose so a logged meal's
    food id does not rot.
    """

    publication = models.ForeignKey(
        MenuPublication, on_delete=models.CASCADE, related_name="curated_entries"
    )
    food = models.ForeignKey(CuratedFood, on_delete=models.CASCADE, related_name="appearances")
    date = models.DateField(db_index=True)
    period = models.CharField(max_length=40, blank=True)
    station = models.CharField(max_length=120, blank=True)

    class Meta:
        ordering = ["date", "period", "station", "food__name"]
        constraints = [
            models.UniqueConstraint(
                fields=["publication", "food", "period", "station"],
                name="unique_curated_entry",
            )
        ]
        indexes = [models.Index(fields=["date", "period"])]

    def __str__(self) -> str:
        return f"{self.food_id} {self.date} {self.period}"


class FoodTag(models.Model):
    """One dietary tag or allergen of one curated food, as a queryable row.

    CuratedFood keeps the same values in JSON columns because that is what the
    API serialises and what the client reads. This table exists because a
    *filter* over them cannot be served from JSON: Django's ``contains`` lookup
    on a JSONField is Postgres-only, and SQLite is the development and CI
    database. An ``icontains`` over the serialised text would be worse than a
    join -- "Nut" would match "Nut-Free" -- and ``exclude_allergen`` is a
    safety-adjacent filter that has to be exact.

    Written by `curation` in the same transaction as the JSON columns, so the
    two cannot drift.
    """

    class Kind(models.TextChoices):
        DIETARY = "dietary", "Dietary tag"
        ALLERGEN = "allergen", "Contains allergen"
        ALLERGEN_POSSIBLE = "allergen_possible", "May contain allergen"

    food = models.ForeignKey(CuratedFood, on_delete=models.CASCADE, related_name="tag_rows")
    kind = models.CharField(max_length=20, choices=Kind.choices)
    value = models.CharField(max_length=40)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["food", "kind", "value"], name="unique_food_tag")
        ]
        indexes = [models.Index(fields=["kind", "value"])]

    def __str__(self) -> str:
        return f"{self.food_id} {self.kind}={self.value}"
