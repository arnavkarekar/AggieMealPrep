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
