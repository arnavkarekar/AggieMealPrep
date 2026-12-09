from django.test import TestCase

from dining.models import DiningLocation, MenuItem, MenuPublication
from dining.store import store_snapshot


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
