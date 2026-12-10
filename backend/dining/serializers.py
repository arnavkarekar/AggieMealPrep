"""Payloads shaped for the client's own types, not for the database.

`CuratedFoodSerializer` emits every key of `FoodItem` in
`frontend/aggie-meal-prep/store/types.ts` -- id, name, source, location,
section, sectionMeta, baseUnit, altUnit, altFactor, kcal, p, f, c, price,
dominant -- in camelCase, so the Add Food screen can use a row as-is. The
extra keys after those are the honesty layer: `macroSource`,
`macroConfidence`, `priceBasis`, `allergenConfidence` and `allergensUnknown`
exist so the UI can label an estimate as an estimate and say "unknown" where
we do not know, which an older client simply ignores.
"""

from __future__ import annotations

from rest_framework import serializers

from .models import CuratedFood, CuratedMenuEntry, DiningLocation, MacroSource
from .pricing import is_all_you_care_to_eat

#: `FoodSource` in types.ts. 'My Foods' is the tracker's own, never ours.
SOURCE_DINING_HALL = "Dining halls"
SOURCE_RETAIL = "Restaurants"


class DiningLocationSerializer(serializers.ModelSerializer):
    servesMenus = serializers.BooleanField(source="listed_for_menus")
    isOpen = serializers.SerializerMethodField()
    statusMessage = serializers.CharField(source="status_message")
    paysWithSwipe = serializers.BooleanField(source="pays_with_meal_swipe", allow_null=True)
    paysWithDiningDollars = serializers.BooleanField(
        source="pays_with_dining_dollars", allow_null=True
    )
    allYouCareToEat = serializers.SerializerMethodField()
    foodSource = serializers.SerializerMethodField()
    curatedFoodCount = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = DiningLocation
        fields = [
            "id",
            "external_id",
            "name",
            "slug",
            "kind",
            "area",
            "servesMenus",
            "isOpen",
            "statusMessage",
            "address",
            "city",
            "lat",
            "lon",
            "cuisines",
            "hours",
            "paysWithSwipe",
            "paysWithDiningDollars",
            "allYouCareToEat",
            "foodSource",
            "curatedFoodCount",
        ]

    def get_isOpen(self, obj: DiningLocation) -> bool | None:  # noqa: N802 - client casing
        # The feed's own status at scrape time. Null rather than false when it
        # said nothing, so the client does not grey out a place that is open.
        label = (obj.status_label or "").strip().lower()
        if label in {"open", "openlate", "open late"}:
            return True
        if label in {"closed", "closing", "closedtoday"}:
            return False
        return None

    def get_allYouCareToEat(self, obj: DiningLocation) -> bool:  # noqa: N802
        return is_all_you_care_to_eat(obj)

    def get_foodSource(self, obj: DiningLocation) -> str:  # noqa: N802
        return SOURCE_DINING_HALL if is_all_you_care_to_eat(obj) else SOURCE_RETAIL


class CuratedFoodSerializer(serializers.ModelSerializer):
    source = serializers.SerializerMethodField()
    location = serializers.CharField(source="location.name")
    locationId = serializers.IntegerField(source="location.id")
    section = serializers.SerializerMethodField()
    sectionMeta = serializers.SerializerMethodField()
    baseUnit = serializers.SerializerMethodField()
    altUnit = serializers.SerializerMethodField()
    altFactor = serializers.SerializerMethodField()
    kcal = serializers.FloatField(source="calories")
    p = serializers.FloatField(source="protein_g")
    f = serializers.FloatField(source="fat_g")
    c = serializers.FloatField(source="carbs_g")
    fiber = serializers.FloatField(source="fiber_g")
    sodium = serializers.FloatField(source="sodium_mg")
    price = serializers.SerializerMethodField()
    dominant = serializers.SerializerMethodField()
    macroSource = serializers.CharField(source="macro_source")
    macroConfidence = serializers.CharField(source="macro_confidence")
    macroProvenance = serializers.JSONField(source="macro_provenance")
    macrosEstimated = serializers.SerializerMethodField()
    priceBasis = serializers.CharField(source="price_basis")
    priceNote = serializers.CharField(source="price_note")
    tags = serializers.JSONField(source="dietary_tags")
    allergensPossible = serializers.JSONField(source="allergens_possible")
    allergenConfidence = serializers.CharField(source="allergen_confidence")
    allergensUnknown = serializers.SerializerMethodField()
    servingGrams = serializers.FloatField(source="serving_grams")
    onMenu = serializers.BooleanField(source="on_menu")
    timesSeen = serializers.IntegerField(source="times_seen")
    lastSeen = serializers.DateField(source="last_seen")

    class Meta:
        model = CuratedFood
        fields = [
            # FoodItem, exactly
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
            # Everything the client needs to tell truth from estimate
            "locationId",
            "category",
            "fiber",
            "sodium",
            "macroSource",
            "macroConfidence",
            "macroProvenance",
            "macrosEstimated",
            "priceBasis",
            "priceNote",
            "tags",
            "allergens",
            "allergensPossible",
            "allergenConfidence",
            "allergensUnknown",
            "servingGrams",
            "periods",
            "onMenu",
            "timesSeen",
            "lastSeen",
        ]

    def get_source(self, obj: CuratedFood) -> str:
        return SOURCE_DINING_HALL if is_all_you_care_to_eat(obj.location) else SOURCE_RETAIL

    def get_section(self, obj: CuratedFood) -> str:
        return obj.station or obj.location.area or "Menu"

    def get_sectionMeta(self, obj: CuratedFood) -> str:  # noqa: N802
        # What the Add Food row prints under the name: where on campus, and
        # when it is served.
        parts = [obj.location.area or "", ", ".join(obj.periods[:2])]
        return " · ".join(part for part in parts if part)

    def get_baseUnit(self, obj: CuratedFood) -> str:  # noqa: N802
        return obj.serving_label or "1 serving"

    def get_altUnit(self, obj: CuratedFood) -> str:  # noqa: N802
        # The client's second unit chip. Grams when we know the serving weight
        # (seedData does the same), otherwise a half serving, which is the one
        # conversion that is always true.
        return "100 g" if obj.serving_grams else "1/2 serving"

    def get_altFactor(self, obj: CuratedFood) -> float:  # noqa: N802
        if obj.serving_grams:
            return round(100.0 / obj.serving_grams, 3)
        return 0.5

    def get_price(self, obj: CuratedFood) -> float:
        return float(obj.price) if obj.price is not None else 0.0

    def get_dominant(self, obj: CuratedFood) -> str:
        """`MacroAccent` in types.ts: which macro this food is really about."""
        protein = (obj.protein_g or 0) * 4
        fat = (obj.fat_g or 0) * 9
        carbs = (obj.carbs_g or 0) * 4
        total = protein + fat + carbs
        if total <= 0:
            return "k"
        largest = max(protein, fat, carbs)
        if largest / total < 0.45:
            return "k"
        return {protein: "p", fat: "f", carbs: "c"}[largest]

    def get_macrosEstimated(self, obj: CuratedFood) -> bool:  # noqa: N802
        return obj.macro_source == MacroSource.ESTIMATED

    def get_allergensUnknown(self, obj: CuratedFood) -> bool:  # noqa: N802
        """True when an empty `allergens` means "we do not know".

        Without this the client cannot tell a salad declared free of the nine
        major allergens from a dish nobody ever tagged.
        """
        return obj.allergen_confidence == CuratedFood.AllergenConfidence.UNKNOWN


class CuratedMenuEntrySerializer(serializers.ModelSerializer):
    food = CuratedFoodSerializer(read_only=True)

    class Meta:
        model = CuratedMenuEntry
        fields = ["period", "station", "food"]
