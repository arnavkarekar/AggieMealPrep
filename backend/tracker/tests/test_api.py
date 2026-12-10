"""The endpoint surface: isolation, validation, idempotence, and 401s.

``IsolationTests`` is the important one. It walks *every* path under
``/api/me/`` as user B against user A's rows and insists on a 404 or an empty
result each time — never a 403, because confirming that a row exists is itself
a leak. If a new endpoint is added and not listed there, that is the gap this
file exists to close.
"""

from datetime import date, timedelta

from django.contrib.auth import get_user_model
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APIClient, APITestCase

from tracker.models import (
    CustomFood,
    LogDay,
    LogEntry,
    Profile,
    Strategy,
    WeighIn,
    kg_from_lb,
)

User = get_user_model()


def _today_for(user) -> date:
    profile, _ = Profile.objects.get_or_create(user=user)
    return profile.local_today()


class TrackerApiTestCase(APITestCase):
    def setUp(self):
        self.user = User.objects.create(username="alice", email="alice@tamu.edu")
        self.client.force_authenticate(user=self.user)
        self.today = _today_for(self.user)


# --------------------------------------------------------------------------
# Auth
# --------------------------------------------------------------------------


class UnauthenticatedTests(APITestCase):
    def test_every_endpoint_needs_a_token(self):
        anonymous = APIClient()
        paths = [
            "/api/me/profile/",
            "/api/me/strategy/",
            "/api/me/strategy/plan/",
            "/api/me/strategy/adjustments/",
            "/api/me/days/",
            "/api/me/days/2026-12-09/",
            "/api/me/days/2026-12-09/entries/",
            "/api/me/entries/1/",
            "/api/me/foods/",
            "/api/me/foods/1/",
            "/api/me/weigh-ins/",
            "/api/me/summary/",
        ]
        for path in paths:
            with self.subTest(path=path):
                self.assertEqual(anonymous.get(path).status_code, 401)
        for path in ("/api/me/bootstrap/", "/api/me/strategy/adapt/"):
            with self.subTest(path=path):
                self.assertEqual(anonymous.post(path, {}, format="json").status_code, 401)

    def test_the_error_envelope_is_used_for_401(self):
        response = APIClient().get("/api/me/profile/")
        self.assertEqual(response.status_code, 401)
        self.assertEqual(response.data["error"]["code"], "not_authenticated")


# --------------------------------------------------------------------------
# Profile
# --------------------------------------------------------------------------


class ProfileTests(TrackerApiTestCase):
    def test_get_creates_a_profile_on_first_contact(self):
        self.assertEqual(Profile.objects.filter(user=self.user).count(), 1)
        response = self.client.get("/api/me/profile/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["email"], "alice@tamu.edu")
        self.assertIn("heightInches", response.data)
        self.assertIn("currentWeightLb", response.data)

    def test_patch_round_trips_imperial_through_metric_storage(self):
        response = self.client.patch(
            "/api/me/profile/",
            {"heightInches": 68, "currentWeightLb": 164.2, "fullName": "Alice Ramirez"},
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["heightInches"], 68.0)
        self.assertEqual(response.data["currentWeightLb"], 164.2)

        profile = Profile.objects.get(user=self.user)
        # Stored metric, to the precision the conversion allows.
        self.assertAlmostEqual(profile.height_cm, 172.72, places=2)
        self.assertAlmostEqual(profile.current_weight_kg, 74.479, places=2)

    def test_switching_units_does_not_change_a_stored_weight(self):
        self.client.patch("/api/me/profile/", {"currentWeightLb": 164.2}, format="json")
        before = Profile.objects.get(user=self.user).current_weight_kg

        self.client.patch("/api/me/profile/", {"units": "metric"}, format="json")
        self.client.patch("/api/me/profile/", {"units": "imperial"}, format="json")

        self.assertEqual(Profile.objects.get(user=self.user).current_weight_kg, before)

    def test_rejects_an_impossible_age(self):
        response = self.client.patch("/api/me/profile/", {"age": 4}, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertIn("age", response.data["error"]["fields"])

    def test_rejects_an_impossible_weight(self):
        response = self.client.patch("/api/me/profile/", {"currentWeightLb": 3}, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertIn("currentWeightLb", response.data["error"]["fields"])

    def test_rejects_an_unknown_timezone(self):
        response = self.client.patch("/api/me/profile/", {"timezone": "Mars/Olympus"}, format="json")
        self.assertEqual(response.status_code, 400)


# --------------------------------------------------------------------------
# Strategy
# --------------------------------------------------------------------------


class StrategyTests(TrackerApiTestCase):
    def test_get_returns_the_config_and_put_replaces_it(self):
        self.assertEqual(self.client.get("/api/me/strategy/").status_code, 200)

        response = self.client.put(
            "/api/me/strategy/",
            {"goal": "build", "rate": 0.5, "expenditure": 2800},
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["goal"], "build")

    def test_plan_matches_the_pinned_maths(self):
        self.client.put(
            "/api/me/strategy/",
            {"goal": "lose", "rate": -1.0, "expenditure": 2350},
            format="json",
        )
        response = self.client.get("/api/me/strategy/plan/")

        self.assertEqual(response.data["plan"]["target"], 1850)
        self.assertEqual(response.data["plan"]["goalChip"], "Goal: Lose 1 lb / week")

    def test_rejects_a_rate_that_contradicts_the_goal(self):
        response = self.client.put(
            "/api/me/strategy/",
            {"goal": "lose", "rate": 1.0, "expenditure": 2350},
            format="json",
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("rate", response.data["error"]["fields"])

    def test_maintain_forces_the_rate_to_zero(self):
        response = self.client.put(
            "/api/me/strategy/",
            {"goal": "maintain", "rate": -1.0, "expenditure": 2350},
            format="json",
        )
        self.assertEqual(response.data["rate"], 0.0)

    def test_rejects_an_absurd_expenditure(self):
        response = self.client.put(
            "/api/me/strategy/",
            {"goal": "lose", "rate": -1.0, "expenditure": 99000},
            format="json",
        )
        self.assertEqual(response.status_code, 400)

    def test_adapt_declines_politely_on_thin_data(self):
        response = self.client.post("/api/me/strategy/adapt/", {}, format="json")

        self.assertEqual(response.status_code, 200)
        self.assertFalse(response.data["applied"])
        self.assertEqual(response.data["reason"], "thin_data")

    def test_adjustments_are_listed_for_the_owner(self):
        self.client.post("/api/me/strategy/adapt/", {}, format="json")
        response = self.client.get("/api/me/strategy/adjustments/")

        self.assertEqual(response.data["count"], 1)
        self.assertFalse(response.data["results"][0]["applied"])


# --------------------------------------------------------------------------
# Food log
# --------------------------------------------------------------------------


class FoodLogTests(TrackerApiTestCase):
    ENTRY = {
        "name": "Egg White & Spinach Scramble",
        "meta": "7:42 AM · Duncan",
        "kcal": 230,
        "p": 28,
        "f": 5,
        "c": 6,
        "price": 2.75,
        "accent": "k",
    }

    def test_posting_an_entry_creates_the_day_for_free(self):
        iso = self.today.isoformat()
        response = self.client.post(f"/api/me/days/{iso}/entries/", self.ENTRY, format="json")

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["name"], self.ENTRY["name"])
        self.assertTrue(LogDay.objects.filter(user=self.user, date=self.today).exists())

    def test_day_num_dow_and_today_are_derived(self):
        iso = self.today.isoformat()
        self.client.post(f"/api/me/days/{iso}/entries/", self.ENTRY, format="json")

        response = self.client.get(f"/api/me/days/{iso}/")

        self.assertEqual(response.data["id"], iso)
        self.assertEqual(response.data["dayNum"], f"{self.today.day:02d}")
        self.assertEqual(response.data["dow"], self.today.strftime("%a"))
        self.assertTrue(response.data["today"])

        yesterday = (self.today - timedelta(days=1)).isoformat()
        self.client.post(f"/api/me/days/{yesterday}/entries/", self.ENTRY, format="json")
        self.assertFalse(self.client.get(f"/api/me/days/{yesterday}/").data["today"])

    def test_a_replayed_client_id_does_not_double_log_lunch(self):
        iso = self.today.isoformat()
        payload = {**self.ENTRY, "clientId": "queued-abc-123"}

        first = self.client.post(f"/api/me/days/{iso}/entries/", payload, format="json")
        second = self.client.post(f"/api/me/days/{iso}/entries/", payload, format="json")

        self.assertEqual(first.status_code, 201)
        self.assertEqual(second.status_code, 200)
        self.assertEqual(first.data["id"], second.data["id"])
        self.assertEqual(LogEntry.objects.filter(day__user=self.user).count(), 1)

    def test_entries_without_a_client_id_are_not_deduped(self):
        iso = self.today.isoformat()
        self.client.post(f"/api/me/days/{iso}/entries/", self.ENTRY, format="json")
        self.client.post(f"/api/me/days/{iso}/entries/", self.ENTRY, format="json")

        self.assertEqual(LogEntry.objects.filter(day__user=self.user).count(), 2)

    def test_a_calorie_count_its_macros_cannot_explain_is_warned_not_rejected(self):
        iso = self.today.isoformat()
        response = self.client.post(
            f"/api/me/days/{iso}/entries/",
            {**self.ENTRY, "kcal": 1200, "p": 10, "f": 2, "c": 5},
            format="json",
        )

        self.assertEqual(response.status_code, 201)
        self.assertTrue(response.data["warnings"])

    def test_consistent_macros_produce_no_warning(self):
        iso = self.today.isoformat()
        response = self.client.post(
            f"/api/me/days/{iso}/entries/",
            {**self.ENTRY, "kcal": 230, "p": 28, "f": 5, "c": 6},
            format="json",
        )
        self.assertEqual(response.data["warnings"], [])

    def test_rejects_a_negative_price(self):
        iso = self.today.isoformat()
        response = self.client.post(
            f"/api/me/days/{iso}/entries/", {**self.ENTRY, "price": -1}, format="json"
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("price", response.data["error"]["fields"])

    def test_rejects_an_entry_logged_far_in_the_future(self):
        far = (self.today + timedelta(days=30)).isoformat()
        response = self.client.post(f"/api/me/days/{far}/entries/", self.ENTRY, format="json")
        self.assertEqual(response.status_code, 400)

    def test_rejects_a_malformed_date(self):
        self.assertEqual(self.client.get("/api/me/days/2026-13-45/").status_code, 400)

    def test_patch_and_delete_an_entry(self):
        iso = self.today.isoformat()
        created = self.client.post(f"/api/me/days/{iso}/entries/", self.ENTRY, format="json")
        entry_id = created.data["id"]

        patched = self.client.patch(f"/api/me/entries/{entry_id}/", {"price": 3.5}, format="json")
        self.assertEqual(patched.data["price"], 3.5)

        self.assertEqual(self.client.delete(f"/api/me/entries/{entry_id}/").status_code, 204)
        self.assertEqual(LogEntry.objects.filter(day__user=self.user).count(), 0)

    def test_day_list_is_bounded_and_ordered_newest_first(self):
        for offset in range(3):
            iso = (self.today - timedelta(days=offset)).isoformat()
            self.client.post(f"/api/me/days/{iso}/entries/", self.ENTRY, format="json")

        response = self.client.get(
            "/api/me/days/",
            {"from": (self.today - timedelta(days=5)).isoformat(), "to": self.today.isoformat()},
        )

        dates = [day["id"] for day in response.data["days"]]
        self.assertEqual(dates, sorted(dates, reverse=True))
        self.assertEqual(response.data["days"][0]["totals"]["kcal"], 230)

    def test_day_list_refuses_a_silly_range(self):
        response = self.client.get("/api/me/days/", {"from": "2000-01-01", "to": "2026-01-01"})
        self.assertEqual(response.status_code, 400)

    def test_deleting_a_day_takes_its_entries_with_it(self):
        iso = self.today.isoformat()
        self.client.post(f"/api/me/days/{iso}/entries/", self.ENTRY, format="json")

        self.assertEqual(self.client.delete(f"/api/me/days/{iso}/").status_code, 204)
        self.assertEqual(LogEntry.objects.filter(day__user=self.user).count(), 0)

    def test_an_unlogged_day_is_a_404_not_an_empty_object(self):
        far_past = (self.today - timedelta(days=90)).isoformat()
        self.assertEqual(self.client.get(f"/api/me/days/{far_past}/").status_code, 404)


# --------------------------------------------------------------------------
# Custom foods
# --------------------------------------------------------------------------


class CustomFoodTests(TrackerApiTestCase):
    FOOD = {
        "name": "Whey isolate shake",
        "location": "My Foods · 1 scoop",
        "section": "My Foods",
        "sectionMeta": "Saved recipe",
        "baseUnit": "1 scoop",
        "altUnit": "2 scoops",
        "altFactor": 2.0,
        "kcal": 130,
        "p": 27,
        "f": 1,
        "c": 2,
        "price": 1.5,
        "dominant": "p",
    }

    def test_create_and_list(self):
        created = self.client.post("/api/me/foods/", self.FOOD, format="json")
        self.assertEqual(created.status_code, 201)
        # `source` is server-controlled: a saved food cannot claim to be curated.
        self.assertEqual(created.data["source"], "My Foods")

        listed = self.client.get("/api/me/foods/")
        self.assertEqual(listed.data["count"], 1)
        self.assertEqual(listed.data["results"][0]["baseUnit"], "1 scoop")

    def test_search_filters_by_name(self):
        self.client.post("/api/me/foods/", self.FOOD, format="json")
        self.client.post("/api/me/foods/", {**self.FOOD, "name": "Chicken alfredo"}, format="json")

        self.assertEqual(self.client.get("/api/me/foods/", {"q": "whey"}).data["count"], 1)

    def test_a_replayed_client_id_saves_one_food(self):
        payload = {**self.FOOD, "clientId": "food-xyz"}
        first = self.client.post("/api/me/foods/", payload, format="json")
        second = self.client.post("/api/me/foods/", payload, format="json")

        self.assertEqual(first.status_code, 201)
        self.assertEqual(second.status_code, 200)
        self.assertEqual(CustomFood.objects.filter(user=self.user).count(), 1)

    def test_patch_and_delete(self):
        food_id = self.client.post("/api/me/foods/", self.FOOD, format="json").data["id"]

        patched = self.client.patch(f"/api/me/foods/{food_id}/", {"price": 2.0}, format="json")
        self.assertEqual(patched.data["price"], 2.0)
        self.assertEqual(self.client.delete(f"/api/me/foods/{food_id}/").status_code, 204)


# --------------------------------------------------------------------------
# Weigh-ins
# --------------------------------------------------------------------------


class WeighInTests(TrackerApiTestCase):
    def test_posting_a_weigh_in_updates_the_profile_weight(self):
        response = self.client.post(
            "/api/me/weigh-ins/",
            {"date": self.today.isoformat(), "weightLb": 164.2},
            format="json",
        )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["weightLb"], 164.2)
        self.assertEqual(self.client.get("/api/me/profile/").data["currentWeightLb"], 164.2)

    def test_a_second_reading_on_the_same_day_corrects_the_first(self):
        payload = {"date": self.today.isoformat(), "weightLb": 164.2}
        self.client.post("/api/me/weigh-ins/", payload, format="json")
        second = self.client.post("/api/me/weigh-ins/", {**payload, "weightLb": 163.8}, format="json")

        self.assertEqual(second.status_code, 200)
        self.assertEqual(WeighIn.objects.filter(user=self.user).count(), 1)
        self.assertEqual(second.data["weightLb"], 163.8)

    def test_an_older_reading_does_not_overwrite_the_current_weight(self):
        self.client.post(
            "/api/me/weigh-ins/",
            {"date": self.today.isoformat(), "weightLb": 164.2},
            format="json",
        )
        self.client.post(
            "/api/me/weigh-ins/",
            {"date": (self.today - timedelta(days=10)).isoformat(), "weightLb": 178.0},
            format="json",
        )

        self.assertEqual(self.client.get("/api/me/profile/").data["currentWeightLb"], 164.2)

    def test_rejects_a_future_date(self):
        response = self.client.post(
            "/api/me/weigh-ins/",
            {"date": (self.today + timedelta(days=5)).isoformat(), "weightLb": 164.2},
            format="json",
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("date", response.data["error"]["fields"])

    def test_rejects_an_impossible_weight(self):
        response = self.client.post(
            "/api/me/weigh-ins/",
            {"date": self.today.isoformat(), "weightLb": 4},
            format="json",
        )
        self.assertEqual(response.status_code, 400)

    def test_delete_by_date(self):
        iso = self.today.isoformat()
        self.client.post("/api/me/weigh-ins/", {"date": iso, "weightLb": 164.2}, format="json")

        self.assertEqual(self.client.delete(f"/api/me/weigh-ins/{iso}/").status_code, 204)
        self.assertEqual(self.client.delete(f"/api/me/weigh-ins/{iso}/").status_code, 404)


# --------------------------------------------------------------------------
# Summary and bootstrap
# --------------------------------------------------------------------------


class SummaryTests(TrackerApiTestCase):
    def test_everything_the_dashboard_needs_in_one_call(self):
        self.client.put(
            "/api/me/strategy/",
            {"goal": "lose", "rate": -1.0, "expenditure": 2350},
            format="json",
        )
        iso = self.today.isoformat()
        self.client.post(
            f"/api/me/days/{iso}/entries/",
            {"name": "Oats", "kcal": 180, "p": 6, "f": 3, "c": 32, "price": 2.25, "accent": "k"},
            format="json",
        )
        self.client.post("/api/me/weigh-ins/", {"date": iso, "weightLb": 164.2}, format="json")

        response = self.client.get("/api/me/summary/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["totals"]["kcal"], 180)
        self.assertEqual(response.data["spend"]["day"], 2.25)
        self.assertEqual(response.data["plan"]["target"], 1850)
        self.assertEqual(response.data["streak"], 1)
        self.assertTrue(response.data["isToday"])
        self.assertEqual(response.data["progress"]["protein"]["target"], 165.0)
        self.assertEqual(len(response.data["weightSeries"]["7D"]), 1)
        self.assertEqual(response.data["day"]["items"][0]["name"], "Oats")

    def test_summary_for_a_day_with_nothing_logged(self):
        response = self.client.get(
            "/api/me/summary/", {"date": (self.today - timedelta(days=40)).isoformat()}
        )

        self.assertEqual(response.data["totals"]["kcal"], 0)
        self.assertIsNone(response.data["day"])
        self.assertFalse(response.data["isToday"])


class BootstrapTests(TrackerApiTestCase):
    PAYLOAD = {
        "profile": {
            "fullName": "Jordan Ramirez",
            "username": "jramirez",
            "sex": "male",
            "age": 20,
            "heightInches": 68,
            "startWeightLb": 178,
            "currentWeightLb": 164.2,
            "goalWeightLb": 150,
            "activityLevel": "moderate",
            "dietaryTags": ["Vegetarian"],
            "allergies": ["Peanuts"],
            "units": "imperial",
            "mealReminders": True,
        },
        "strategy": {"goal": "lose", "rate": -1.0, "expenditure": 2350},
    }

    def test_creates_profile_and_strategy_in_one_shot(self):
        response = self.client.post("/api/me/bootstrap/", self.PAYLOAD, format="json")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["profile"]["fullName"], "Jordan Ramirez")
        self.assertTrue(response.data["profile"]["hasCompletedOnboarding"])
        self.assertEqual(response.data["plan"]["target"], 1850)

    def test_is_idempotent(self):
        first = self.client.post("/api/me/bootstrap/", self.PAYLOAD, format="json")
        second = self.client.post("/api/me/bootstrap/", self.PAYLOAD, format="json")

        self.assertEqual(first.data, second.data)
        self.assertEqual(Profile.objects.filter(user=self.user).count(), 1)
        self.assertEqual(Strategy.objects.filter(user=self.user).count(), 1)

    def test_a_partial_payload_leaves_the_rest_alone(self):
        self.client.post("/api/me/bootstrap/", self.PAYLOAD, format="json")
        self.client.post("/api/me/bootstrap/", {"profile": {"age": 21}}, format="json")

        profile = self.client.get("/api/me/profile/").data
        self.assertEqual(profile["age"], 21)
        self.assertEqual(profile["fullName"], "Jordan Ramirez")

    def test_rejects_a_bad_nested_value(self):
        response = self.client.post(
            "/api/me/bootstrap/",
            {"profile": {"age": 2}, "strategy": {"goal": "lose", "rate": -1.0, "expenditure": 2350}},
            format="json",
        )
        self.assertEqual(response.status_code, 400)


# --------------------------------------------------------------------------
# Per-user isolation
# --------------------------------------------------------------------------


class IsolationTests(APITestCase):
    """User B must not be able to read or write a single one of A's rows."""

    def setUp(self):
        self.alice = User.objects.create(username="alice", email="alice@tamu.edu")
        self.bob = User.objects.create(username="bob", email="bob@tamu.edu")

        self.alice_client = APIClient()
        self.alice_client.force_authenticate(user=self.alice)
        self.bob_client = APIClient()
        self.bob_client.force_authenticate(user=self.bob)

        self.today = _today_for(self.alice)
        self.iso = self.today.isoformat()

        # Alice's data.
        self.alice_client.post("/api/me/bootstrap/", {"profile": {"fullName": "Alice"}}, format="json")
        self.alice_client.put(
            "/api/me/strategy/",
            {"goal": "build", "rate": 1.0, "expenditure": 3100},
            format="json",
        )
        self.entry_id = self.alice_client.post(
            f"/api/me/days/{self.iso}/entries/",
            {"name": "Alice's lunch", "kcal": 700, "p": 40, "f": 20, "c": 60, "price": 9.0},
            format="json",
        ).data["id"]
        self.food_id = self.alice_client.post(
            "/api/me/foods/", {"name": "Alice's shake", "kcal": 130}, format="json"
        ).data["id"]
        self.alice_client.post(
            "/api/me/weigh-ins/", {"date": self.iso, "weightLb": 164.2}, format="json"
        )
        self.alice_client.post("/api/me/strategy/adapt/", {}, format="json")

    def test_bob_gets_his_own_profile_not_alices(self):
        response = self.bob_client.get("/api/me/profile/")
        self.assertEqual(response.status_code, 200)
        self.assertNotEqual(response.data["fullName"], "Alice")
        self.assertEqual(response.data["email"], "bob@tamu.edu")

    def test_bob_gets_his_own_strategy_and_plan(self):
        self.assertEqual(self.bob_client.get("/api/me/strategy/").data["goal"], "lose")
        self.assertEqual(
            self.bob_client.get("/api/me/strategy/plan/").data["config"]["expenditure"], 2350
        )

    def test_bob_cannot_read_alices_day(self):
        self.assertEqual(self.bob_client.get(f"/api/me/days/{self.iso}/").status_code, 404)
        self.assertEqual(self.bob_client.get("/api/me/days/").data["days"], [])
        self.assertEqual(self.bob_client.get(f"/api/me/days/{self.iso}/entries/").data, [])

    def test_bob_cannot_delete_alices_day(self):
        self.assertEqual(self.bob_client.delete(f"/api/me/days/{self.iso}/").status_code, 404)
        self.assertTrue(LogDay.objects.filter(user=self.alice, date=self.today).exists())

    def test_bob_cannot_touch_alices_entry(self):
        path = f"/api/me/entries/{self.entry_id}/"
        self.assertEqual(self.bob_client.get(path).status_code, 404)
        self.assertEqual(self.bob_client.patch(path, {"kcal": 1}, format="json").status_code, 404)
        self.assertEqual(self.bob_client.delete(path).status_code, 404)

        entry = LogEntry.objects.get(pk=self.entry_id)
        self.assertEqual(entry.kcal, 700)

    def test_bob_writing_to_the_same_date_builds_his_own_day(self):
        self.bob_client.post(
            f"/api/me/days/{self.iso}/entries/",
            {"name": "Bob's lunch", "kcal": 500},
            format="json",
        )

        self.assertEqual(LogDay.objects.filter(date=self.today).count(), 2)
        alice_day = self.alice_client.get(f"/api/me/days/{self.iso}/").data
        self.assertEqual([item["name"] for item in alice_day["items"]], ["Alice's lunch"])

    def test_the_same_client_id_from_two_users_is_two_entries(self):
        payload = {"name": "Shared id", "kcal": 300, "clientId": "same-queue-id"}
        self.assertEqual(
            self.alice_client.post(f"/api/me/days/{self.iso}/entries/", payload, format="json").status_code,
            201,
        )
        self.assertEqual(
            self.bob_client.post(f"/api/me/days/{self.iso}/entries/", payload, format="json").status_code,
            201,
        )
        self.assertEqual(LogEntry.objects.filter(client_id="same-queue-id").count(), 2)

    def test_bob_cannot_touch_alices_custom_food(self):
        path = f"/api/me/foods/{self.food_id}/"
        self.assertEqual(self.bob_client.get(path).status_code, 404)
        self.assertEqual(self.bob_client.patch(path, {"kcal": 1}, format="json").status_code, 404)
        self.assertEqual(self.bob_client.delete(path).status_code, 404)
        self.assertEqual(self.bob_client.get("/api/me/foods/").data["count"], 0)
        self.assertEqual(CustomFood.objects.get(pk=self.food_id).kcal, 130)

    def test_bob_cannot_read_or_delete_alices_weigh_in(self):
        self.assertEqual(self.bob_client.get("/api/me/weigh-ins/").data, [])
        self.assertEqual(self.bob_client.delete(f"/api/me/weigh-ins/{self.iso}/").status_code, 404)
        self.assertTrue(WeighIn.objects.filter(user=self.alice, date=self.today).exists())

    def test_bob_sees_none_of_alices_adjustments(self):
        self.assertEqual(self.bob_client.get("/api/me/strategy/adjustments/").data["count"], 0)

    def test_bobs_summary_is_empty(self):
        response = self.bob_client.get("/api/me/summary/")
        self.assertEqual(response.data["totals"]["kcal"], 0)
        self.assertEqual(response.data["streak"], 0)
        self.assertIsNone(response.data["day"])

    def test_bobs_bootstrap_does_not_touch_alices_profile(self):
        self.bob_client.post("/api/me/bootstrap/", {"profile": {"fullName": "Bob"}}, format="json")

        self.assertEqual(Profile.objects.get(user=self.alice).full_name, "Alice")
        self.assertEqual(Profile.objects.get(user=self.bob).full_name, "Bob")

    def test_bobs_adapt_only_reads_his_own_rows(self):
        # Alice has a weigh-in and a logged day; Bob has neither, so his
        # adaptation must refuse rather than borrow her history.
        response = self.bob_client.post("/api/me/strategy/adapt/", {}, format="json")
        self.assertFalse(response.data["applied"])
        self.assertEqual(response.data["weighInCount"], 0)
        self.assertEqual(response.data["intakeDayCount"], 0)


class TimezoneTests(TrackerApiTestCase):
    """"Today" is resolved against the profile timezone, not the server's."""

    def test_today_follows_the_profile_timezone(self):
        self.client.patch("/api/me/profile/", {"timezone": "Pacific/Kiritimati"}, format="json")
        far_east_today = timezone.now().astimezone(
            Profile.objects.get(user=self.user).tzinfo
        ).date()

        response = self.client.get("/api/me/summary/")

        self.assertEqual(response.data["date"], far_east_today.isoformat())
        self.assertEqual(response.data["timezone"], "Pacific/Kiritimati")

    def test_a_broken_timezone_string_falls_back_rather_than_500ing(self):
        Profile.objects.filter(user=self.user).update(timezone="Nowhere/Nothing")
        self.assertEqual(self.client.get("/api/me/summary/").status_code, 200)
