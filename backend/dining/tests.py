import re
from io import StringIO
from pathlib import Path

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core.management import call_command
from django.db.models import Count
from django.test import SimpleTestCase, TestCase, override_settings
from django.urls import reverse

from dining import curation, dietary, nutrition, pricing
from dining.models import (
    Confidence,
    CuratedFood,
    CuratedMenuEntry,
    DiningLocation,
    FoodTag,
    MacroSource,
    MenuItem,
    MenuPublication,
    NutritionEstimate,
)
from dining.store import store_snapshot

User = get_user_model()


class StoreSnapshotTests(TestCase):
    def test_upserts_a_location_and_its_items(self):
        catalog = [
            {
                "id": "abc",
                "name": "Panda Express - MSC",
                "slug": "panda",
                "type": "concept",
                "area": "Central Campus",
                "listed_for_menus": True,
                "status_label": "open",
                "status_message": "Open",
                "address": "275 Joe Routt Blvd",
                "city": "College Station",
                "state": "TX",
                "zip": "77840",
                "lat": 30.61,
                "lon": -96.34,
                "cuisines": ["Chinese"],
                "hours": [],
                "pays_with_dining_dollars": True,
                "pays_with_meal_swipe": False,
            }
        ]
        day = {
            "date": "2026-12-09",
            "fetched_at": "2026-12-09T15:44:52-06:00",
            "locations": [
                {
                    "id": "abc",
                    "name": "Panda Express - MSC",
                    "menu_quality": "ok",
                    "periods": [{"id": "1", "name": "Every Day", "item_count": 1}],
                    "items": [
                        {
                            "id": "item1",
                            "name": "Mongolian Beef",
                            "description": "",
                            "portion": "1 serving",
                            "calories": 420,
                            "protein_g": 22,
                            "fat_g": 18,
                            "carbs_g": 40,
                            "fiber_g": 2,
                            "sodium_mg": 900,
                            "ingredients": "",
                            "tags": [],
                            "station": "Entrees",
                            "period": "Every Day",
                        }
                    ],
                }
            ],
        }
        store_snapshot(catalog, day)
        store_snapshot(catalog, day)
        self.assertEqual(DiningLocation.objects.count(), 1)
        publication = MenuPublication.objects.get()
        self.assertEqual(publication.quality, MenuPublication.Quality.OK)
        self.assertEqual(MenuItem.objects.get().name, "Mongolian Beef")


# --------------------------------------------------------------------------
# Curation, against the real 2026-12-09 snapshot
# --------------------------------------------------------------------------
# These load data/dining/menus/2026-12-09.json off disk through
# `scrape_dining --from-json`. Nothing here touches the network: the snapshot
# is in the repository precisely so the curation rules can be tested against
# the mess the real feed publishes (1 835 item rows, a hall with no nutrition
# at all, seven menus flagged `misassigned`) rather than against a fixture
# written to make them pass.

SNAPSHOT_DATE = "2026-12-09"


def load_and_curate():
    call_command("scrape_dining", "--from-json", "--date", SNAPSHOT_DATE, stdout=StringIO())
    call_command("curate_dining", "--date", SNAPSHOT_DATE, stdout=StringIO())


class SnapshotCurationTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        load_and_curate()

    def setUp(self):
        cache.clear()

    def test_no_duplicate_dishes_per_location(self):
        for field_name in ("normalized_name", "merge_key"):
            duplicates = (
                CuratedFood.objects.values("location_id", field_name)
                .annotate(rows=Count("id"))
                .filter(rows__gt=1)
            )
            self.assertEqual(list(duplicates), [], f"duplicate {field_name} at one location")

    def test_dedup_actually_collapsed_the_snapshot(self):
        # 1 835 raw rows for a few hundred dishes; if a change stops the
        # merging, this is the canary.
        self.assertGreater(MenuItem.objects.count(), 1500)
        self.assertLess(CuratedFood.objects.count(), MenuItem.objects.count() / 1.5)

    def test_dining_hall_food_has_usable_macros(self):
        halls = CuratedFood.objects.filter(
            category=CuratedFood.Category.FOOD, location__area=pricing.AYCTE_AREA
        )
        total = halls.count()
        self.assertGreater(total, 0)
        usable = halls.exclude(macro_source=MacroSource.UNKNOWN).count()
        self.assertGreaterEqual(
            usable / total,
            0.90,
            f"only {usable}/{total} dining-hall foods have usable macros",
        )
        # Usable means the four macros the client renders are all present, not
        # just that the row claims a source.
        for food in halls.exclude(macro_source=MacroSource.UNKNOWN):
            self.assertTrue(food.has_usable_macros, f"{food.name} is {food.macro_source} but partial")

    def test_estimates_are_never_reported_as_measured(self):
        for food in CuratedFood.objects.exclude(macro_source=MacroSource.UNKNOWN):
            estimated = [
                name
                for name, source in food.macro_provenance.items()
                if source == MacroSource.ESTIMATED and name in curation.CORE_MACROS
            ]
            if estimated:
                self.assertEqual(
                    food.macro_source,
                    MacroSource.ESTIMATED,
                    f"{food.name} estimates {estimated} but reports {food.macro_source}",
                )
        # And the other direction: nothing claiming "measured" carries a
        # NutritionEstimate row.
        self.assertFalse(
            NutritionEstimate.objects.filter(food__macro_source=MacroSource.MEASURED).exists()
        )

    def test_unknown_macros_stay_null_rather_than_guessed(self):
        unknown = CuratedFood.objects.filter(macro_source=MacroSource.UNKNOWN)
        self.assertTrue(unknown.exists(), "nothing was left unknown, which means something guessed")
        for food in unknown:
            # "Unknown" is per nutrient: an item can publish calories and
            # nothing else. What must hold is that at least one of the four
            # macros the client renders is genuinely missing, and that not one
            # of them was filled in by the estimator.
            self.assertFalse(food.has_usable_macros, food.name)
            self.assertEqual(food.macro_confidence, Confidence.NONE)
            for name in curation.CORE_MACROS:
                self.assertNotEqual(
                    food.macro_provenance.get(name), MacroSource.ESTIMATED, f"{food.name}.{name}"
                )
            self.assertFalse(NutritionEstimate.objects.filter(food=food).exists())

    def test_no_drinks_or_condiments_on_food_stations(self):
        misfiled = CuratedFood.objects.exclude(category=CuratedFood.Category.FOOD).exclude(
            station__in=[curation.BEVERAGE_STATION, curation.CONDIMENT_STATION]
        )
        self.assertEqual(list(misfiled), [], "a drink or condiment kept a food station")
        # The same must hold on the menu join the browse screen reads.
        entries = CuratedMenuEntry.objects.exclude(
            food__category=CuratedFood.Category.FOOD
        ).exclude(station__in=[curation.BEVERAGE_STATION, curation.CONDIMENT_STATION])
        self.assertEqual(entries.count(), 0)
        # And the flagged publications really were the drink lists: the
        # Starbucks menu published under The Commons' food stations comes out
        # as drinks, not entrees.
        commons = CuratedFood.objects.filter(location__name__startswith="The Commons")
        self.assertGreater(commons.filter(category=CuratedFood.Category.DRINK).count(), 20)

    def test_curating_twice_changes_nothing(self):
        before = self._snapshot_rows()
        call_command("curate_dining", "--date", SNAPSHOT_DATE, stdout=StringIO())
        self.assertEqual(self._snapshot_rows(), before)

    def test_dry_run_writes_nothing(self):
        CuratedFood.objects.all().delete()
        out = StringIO()
        call_command("curate_dining", "--date", SNAPSHOT_DATE, "--dry-run", stdout=out)
        self.assertEqual(CuratedFood.objects.count(), 0)
        self.assertIn("Dry run", out.getvalue())

    def test_ids_are_stable_across_a_rescrape(self):
        ids = set(CuratedFood.objects.values_list("id", flat=True))
        MenuPublication.objects.all().delete()  # cascades the raw items away
        load_and_curate()
        self.assertEqual(set(CuratedFood.objects.values_list("id", flat=True)), ids)

    def test_every_food_has_a_price_and_a_basis(self):
        for food in CuratedFood.objects.all():
            self.assertIsNotNone(food.price, food.name)
            self.assertNotEqual(food.price_basis, CuratedFood.PriceBasis.UNKNOWN, food.name)
        halls = CuratedFood.objects.filter(location__area=pricing.AYCTE_AREA)
        self.assertTrue(
            all(
                food.price_basis == CuratedFood.PriceBasis.SWIPE_SHARE
                for food in halls.filter(category=CuratedFood.Category.FOOD)
            )
        )
        retail = CuratedFood.objects.filter(location__name__startswith="Panda Express")
        self.assertTrue(
            all(
                food.price_basis == CuratedFood.PriceBasis.RETAIL_ESTIMATE
                for food in retail.filter(category=CuratedFood.Category.FOOD)
            )
        )

    def test_tag_rows_mirror_the_json_columns(self):
        # The filter index and the payload must agree, or a food is findable
        # and shows different tags.
        for food in CuratedFood.objects.prefetch_related("tag_rows")[:300]:
            rows = {(row.kind, row.value) for row in food.tag_rows.all()}
            expected = {
                *((FoodTag.Kind.DIETARY, tag) for tag in food.dietary_tags),
                *((FoodTag.Kind.ALLERGEN, tag) for tag in food.allergens),
                *((FoodTag.Kind.ALLERGEN_POSSIBLE, tag) for tag in food.allergens_possible),
            }
            self.assertEqual(rows, expected, food.name)

    def test_tags_stay_inside_the_app_vocabulary(self):
        for food in CuratedFood.objects.all():
            for tag in food.dietary_tags:
                self.assertIn(tag, dietary.DIETARY_VOCABULARY, f"{food.name}: {tag}")
            for allergen in food.allergens + food.allergens_possible:
                self.assertIn(allergen, dietary.ALLERGEN_VOCABULARY, f"{food.name}: {allergen}")

    def test_free_from_claims_only_where_allergens_were_declared(self):
        suspect = CuratedFood.objects.exclude(
            allergen_confidence=CuratedFood.AllergenConfidence.DECLARED
        ).filter(tag_rows__kind=FoodTag.Kind.DIETARY, tag_rows__value="Dairy-Free")
        self.assertEqual(list(suspect), [], "claimed dairy-free without declared allergens")

    @staticmethod
    def _snapshot_rows():
        # curated_at is auto_now, so it is excluded: it is metadata about the
        # run, not about the food.
        fields = [
            field.name
            for field in CuratedFood._meta.fields
            if field.name != "curated_at"
        ]
        return (
            list(CuratedFood.objects.order_by("id").values(*fields)),
            list(
                CuratedMenuEntry.objects.order_by("id").values(
                    "food_id", "date", "period", "station"
                )
            ),
            list(
                NutritionEstimate.objects.order_by("food_id").values(
                    "food_id", "method", "confidence", "components"
                )
            ),
        )


class VocabularyMirrorTests(SimpleTestCase):
    """The TypeScript is the source of truth; dietary.py mirrors it."""

    def test_mirrors_the_clients_option_lists(self):
        source = (
            Path(settings.REPO_ROOT)
            / "frontend"
            / "aggie-meal-prep"
            / "store"
            / "dietary.ts"
        ).read_text()
        for name, mirror in (
            ("DIETARY_OPTIONS", dietary.DIETARY_VOCABULARY),
            ("ALLERGY_OPTIONS", dietary.ALLERGEN_VOCABULARY),
        ):
            block = source.split(f"export const {name} = [", 1)[1].split("];", 1)[0]
            options = re.findall(r"'([^']+)'", block)
            self.assertEqual(options, mirror, f"{name} drifted from dining/dietary.py")


class NormalisationTests(SimpleTestCase):
    def test_strips_portion_noise_and_keeps_variant_markers(self):
        normalized, markers = curation.normalize_name("Mongolian Beef (6 oz)")
        self.assertEqual(normalized, "mongolian beef")
        self.assertEqual(markers, [])
        normalized, markers = curation.normalize_name("Cheese Pizza - GF")
        self.assertEqual(markers, ["gf"])
        self.assertIn("gf", normalized)

    def test_merges_word_order_and_plurals_but_not_sizes(self):
        key = curation.merge_key(*curation.normalize_name("Chicken Caesar Wraps"))
        self.assertEqual(key, curation.merge_key(*curation.normalize_name("Caesar Chicken Wrap")))
        grande = curation.merge_key(*curation.normalize_name("Caffe Latte (Grande)"))
        venti = curation.merge_key(*curation.normalize_name("Caffe Latte (Venti)"))
        self.assertNotEqual(grande, venti)

    def test_with_is_expanded_not_dropped(self):
        plain = curation.merge_key(*curation.normalize_name("Grilled Chicken"))
        with_rice = curation.merge_key(*curation.normalize_name("Grilled Chicken w/ Rice"))
        self.assertNotEqual(plain, with_rice)

    def test_portion_parsing(self):
        self.assertAlmostEqual(nutrition.parse_portion_grams("16 oz"), 453.6, places=1)
        self.assertAlmostEqual(nutrition.parse_portion_grams("Grande (16oz)"), 453.6, places=1)
        self.assertAlmostEqual(nutrition.parse_portion_grams("1/2 cup"), 90.0, places=1)
        self.assertIsNone(nutrition.parse_portion_grams("—"))

    def test_an_unplaceable_dish_is_not_guessed(self):
        self.assertIsNone(nutrition.estimate("Design Building Special"))
        self.assertIsNone(nutrition.estimate("Big Pig"))

    def test_a_named_dish_is_estimated_and_labelled(self):
        estimate = nutrition.estimate("Grilled Cheese", portion="—")
        self.assertIsNotNone(estimate)
        self.assertEqual(estimate.method, "dish_recipe")
        self.assertIn(estimate.confidence, {"medium", "low"})
        self.assertGreater(estimate.values["calories"], 200)
        self.assertTrue(estimate.components)


class DietaryTests(SimpleTestCase):
    def test_asterisk_tags_are_may_contain(self):
        profile = dietary.classify(["Milk", "Celery*"])
        self.assertEqual(profile.allergens, ["Dairy"])
        self.assertEqual(profile.allergens_possible, ["Celery"])
        self.assertEqual(profile.confidence, "declared")

    def test_no_tags_and_no_ingredients_is_unknown_not_safe(self):
        profile = dietary.classify([], "")
        self.assertEqual(profile.confidence, "unknown")
        self.assertEqual(profile.allergens, [])
        self.assertNotIn("Nut-Free", profile.dietary_tags)

    def test_ingredients_only_infers_but_claims_nothing_free(self):
        profile = dietary.classify([], "Wheat flour, cheddar cheese, butter")
        self.assertEqual(profile.confidence, "inferred")
        self.assertIn("Dairy", profile.allergens)
        self.assertIn("Gluten", profile.allergens)
        self.assertNotIn("Dairy-Free", profile.dietary_tags)

    def test_macro_tags_follow_the_numbers(self):
        profile = dietary.classify(
            ["Vegan"], "", {"calories": 300, "protein_g": 32, "fat_g": 6, "carbs_g": 9, "sodium_mg": 90}
        )
        self.assertIn("Vegan", profile.dietary_tags)
        self.assertIn("Vegetarian", profile.dietary_tags)
        self.assertIn("High Protein", profile.dietary_tags)
        self.assertIn("Low Carb", profile.dietary_tags)
        self.assertIn("Low Sodium", profile.dietary_tags)


@override_settings(DEV_FAKE_UID="", FIREBASE_READY=False)
class DiningApiTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        load_and_curate()
        cls.user = User.objects.create_user("curation-tests", password="x")

    def setUp(self):
        cache.clear()
        self.client.force_login(self.user)

    # -- auth ------------------------------------------------------------
    def test_every_endpoint_requires_a_signed_in_user(self):
        self.client.logout()
        for name, params in (
            ("dining:locations", ""),
            ("dining:menus", f"?date={SNAPSHOT_DATE}"),
            ("dining:foods", "?q=chicken"),
        ):
            response = self.client.get(reverse(name) + params)
            self.assertEqual(response.status_code, 401, name)
            self.assertIn("error", response.json())

    # -- locations -------------------------------------------------------
    def test_locations_shape_and_filters(self):
        response = self.client.get(reverse("dining:locations"))
        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertGreater(payload["count"], 50)
        self.assertIn(pricing.AYCTE_AREA, payload["areas"])
        row = payload["results"][0]
        for key in ("name", "area", "servesMenus", "foodSource", "allYouCareToEat", "hours"):
            self.assertIn(key, row)

        halls = self.client.get(
            reverse("dining:locations"), {"area": pricing.AYCTE_AREA}
        ).json()
        self.assertTrue(halls["results"])
        self.assertTrue(all(row["allYouCareToEat"] for row in halls["results"]))
        self.assertLess(halls["count"], payload["count"])

        with_menus = self.client.get(reverse("dining:locations"), {"serves_menus": "true"}).json()
        self.assertTrue(all(row["servesMenus"] for row in with_menus["results"]))

    # -- menus -----------------------------------------------------------
    def test_menu_day_groups_periods_and_stations(self):
        response = self.client.get(reverse("dining:menus"), {"date": SNAPSHOT_DATE})
        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertEqual(payload["date"], SNAPSHOT_DATE)
        self.assertGreater(len(payload["locations"]), 20)
        with_items = [
            block for block in payload["locations"] if any(p["stations"] for p in block["periods"])
        ]
        self.assertTrue(with_items)
        station = with_items[0]["periods"][0]["stations"][0]
        self.assertIn("items", station)
        item = station["items"][0]
        for key in ("id", "name", "kcal", "p", "f", "c", "price", "dominant", "macroSource"):
            self.assertIn(key, item)

    def test_menu_location_filter_and_bad_date(self):
        sbisa = DiningLocation.objects.get(name__startswith="Sbisa")
        payload = self.client.get(
            reverse("dining:menus"), {"date": SNAPSHOT_DATE, "location": sbisa.external_id}
        ).json()
        self.assertEqual([block["name"] for block in payload["locations"]], [sbisa.name])

        bad = self.client.get(reverse("dining:menus"), {"date": "not-a-date"})
        self.assertEqual(bad.status_code, 400)
        self.assertEqual(bad.json()["error"]["code"], "invalid")

    # -- food search -----------------------------------------------------
    def test_food_search_is_paginated_and_food_only_by_default(self):
        response = self.client.get(reverse("dining:foods"), {"limit": 5})
        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertIn("count", payload)
        self.assertEqual(len(payload["results"]), 5)
        self.assertTrue(all(row["category"] == "food" for row in payload["results"]))

    def test_query_matches_names_and_ranks_prefixes_first(self):
        payload = self.client.get(reverse("dining:foods"), {"q": "chicken", "limit": 50}).json()
        self.assertGreater(payload["count"], 5)
        names = [row["name"].lower() for row in payload["results"]]
        self.assertTrue(any(name.startswith("chicken") for name in names))
        self.assertTrue(names[0].startswith("chicken"))

    def test_filters_actually_filter(self):
        base = self.client.get(reverse("dining:foods"), {"limit": 1}).json()["count"]

        protein = self.client.get(
            reverse("dining:foods"), {"min_protein": 30, "limit": 100}
        ).json()
        self.assertLess(protein["count"], base)
        self.assertTrue(all(row["p"] >= 30 for row in protein["results"]))

        light = self.client.get(reverse("dining:foods"), {"max_kcal": 200, "limit": 100}).json()
        self.assertTrue(all(row["kcal"] <= 200 for row in light["results"]))

        estimated = self.client.get(
            reverse("dining:foods"), {"source": "estimated", "limit": 100}
        ).json()
        self.assertGreater(estimated["count"], 0)
        self.assertTrue(all(row["macroSource"] == "estimated" for row in estimated["results"]))
        self.assertTrue(all(row["macrosEstimated"] for row in estimated["results"]))

        tagged = self.client.get(
            reverse("dining:foods"), {"tag": "Vegetarian", "limit": 100}
        ).json()
        self.assertGreater(tagged["count"], 0)
        self.assertTrue(all("Vegetarian" in row["tags"] for row in tagged["results"]))

        hall = DiningLocation.objects.get(name__startswith="Sbisa")
        scoped = self.client.get(
            reverse("dining:foods"), {"location": hall.external_id, "limit": 100}
        ).json()
        self.assertGreater(scoped["count"], 0)
        self.assertTrue(all(row["location"] == hall.name for row in scoped["results"]))

    def test_excluding_an_allergen_drops_the_unknowns_too(self):
        payload = self.client.get(
            reverse("dining:foods"), {"exclude_allergen": "Dairy", "limit": 200}
        ).json()
        self.assertGreater(payload["count"], 0)
        for row in payload["results"]:
            self.assertNotIn("Dairy", row["allergens"])
            self.assertNotIn("Dairy", row["allergensPossible"])
            self.assertFalse(row["allergensUnknown"])

    def test_food_payload_maps_onto_the_clients_food_item(self):
        payload = self.client.get(
            reverse("dining:foods"), {"q": "wrap", "limit": 1, "has_macros": "true"}
        ).json()
        row = payload["results"][0]
        for key in (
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
        ):
            self.assertIn(key, row)
        self.assertIn(row["source"], {"Dining halls", "Restaurants"})
        self.assertIn(row["dominant"], {"k", "p", "f", "c", "brand"})
        self.assertIsInstance(row["price"], (int, float))
        self.assertGreater(row["altFactor"], 0)

    def test_a_days_menu_is_cached_until_curation_clears_it(self):
        url = reverse("dining:menus") + f"?date={SNAPSHOT_DATE}"
        first = self.client.get(url).json()
        CuratedMenuEntry.objects.all().delete()
        self.assertEqual(self.client.get(url).json(), first)
        cache.clear()
        self.assertEqual(self.client.get(url).json()["locations"][0]["periods"], [])
