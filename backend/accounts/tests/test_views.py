"""The three endpoints under ``/api/auth/``."""

from __future__ import annotations

from types import SimpleNamespace
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import TestCase
from firebase_admin import auth as fb_auth
from rest_framework.test import APIClient

from accounts.models import FirebaseIdentity
from accounts.views import REAUTH_MAX_AGE_SECONDS

from .support import bearer, claims, firebase_enabled, tracker_tables_missing, verifies

User = get_user_model()

ME = "/api/auth/me"
REFRESH = "/api/auth/providers/refresh"
ACCOUNT = "/api/auth/account"


def user_record(
    uid: str = "uid-alice",
    *,
    email: str = "alice@tamu.edu",
    email_verified: bool = True,
    providers: tuple[str, ...] = ("password",),
    display_name: str = "Alice Aggie",
    photo_url: str = "",
) -> SimpleNamespace:
    """Enough of ``firebase_admin.auth.UserRecord`` for the views to read."""
    return SimpleNamespace(
        uid=uid,
        email=email,
        email_verified=email_verified,
        display_name=display_name,
        photo_url=photo_url,
        provider_data=[SimpleNamespace(provider_id=p) for p in providers],
    )


@firebase_enabled
class IdentityViewTests(TestCase):
    def setUp(self):
        self.client = APIClient()

    def test_me_requires_a_token(self):
        response = self.client.get(ME)
        self.assertEqual(response.status_code, 401)

    def test_me_accepts_the_trailing_slash_too(self):
        with verifies(claims()):
            self.assertEqual(self.client.get(ME + "/", **bearer()).status_code, 200)

    def test_me_is_the_callers_own_identity_only(self):
        with verifies(claims(uid="uid-bob", email="bob@tamu.edu")):
            self.client.get(ME, **bearer())
        with verifies(claims(uid="uid-alice", email="alice@tamu.edu")):
            payload = self.client.get(ME, **bearer()).json()

        self.assertEqual(payload["uid"], "uid-alice")

    def test_a_session_login_without_a_firebase_account_is_404(self):
        # The admin site's own superuser is a real Django user with no uid.
        staff = User.objects.create_user("staff", password="not-a-firebase-user")
        self.client.force_authenticate(user=staff)
        response = self.client.get(ME)
        self.assertEqual(response.status_code, 404)
        self.assertEqual(response.json()["error"]["code"], "not_found")


@firebase_enabled
class ProviderRefreshTests(TestCase):
    def setUp(self):
        self.client = APIClient()

    def _sign_in(self, **kwargs):
        with verifies(claims(**kwargs)):
            self.client.get(ME, **bearer())

    def test_refresh_replaces_providers_from_the_admin_sdk(self):
        self._sign_in(provider="password", email_verified=False)
        self.assertEqual(FirebaseIdentity.objects.get().providers, ["password"])

        record = user_record(providers=("password", "google.com"), email_verified=True)
        with verifies(claims(email_verified=False)), mock.patch(
            "firebase_admin.auth.get_user", return_value=record
        ) as get_user:
            response = self.client.post(REFRESH, **bearer())

        get_user.assert_called_once_with("uid-alice")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["providers"], ["password", "google.com"])
        identity = FirebaseIdentity.objects.get()
        self.assertEqual(identity.providers, ["password", "google.com"])
        self.assertTrue(identity.email_verified)

    def test_refresh_keeps_a_provider_the_record_does_not_list(self):
        self._sign_in(provider="password")
        with verifies(claims()), mock.patch(
            "firebase_admin.auth.get_user", return_value=user_record(providers=("google.com",))
        ):
            payload = self.client.post(REFRESH, **bearer()).json()

        self.assertEqual(payload["providers"], ["google.com", "password"])

    def test_refresh_is_404_when_firebase_no_longer_has_the_user(self):
        self._sign_in()
        with verifies(claims()), mock.patch(
            "firebase_admin.auth.get_user",
            side_effect=fb_auth.UserNotFoundError("gone"),
        ):
            response = self.client.post(REFRESH, **bearer())

        self.assertEqual(response.status_code, 404)

    def test_refresh_needs_a_token(self):
        self.assertEqual(self.client.post(REFRESH).status_code, 401)

    def test_refresh_reports_a_missing_admin_sdk_rather_than_failing_obscurely(self):
        self._sign_in()
        with verifies(claims()), self.settings(FIREBASE_READY=True):
            # Authentication needs FIREBASE_READY on the way in; the view then
            # sees it off, which is the shape of a server that lost its key
            # mid-request.
            with mock.patch("accounts.views.settings") as view_settings:
                view_settings.FIREBASE_READY = False
                response = self.client.post(REFRESH, **bearer())

        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.json()["error"]["code"], "firebase_unavailable")


@firebase_enabled
class AccountDeleteTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        with verifies(claims()):
            self.client.get(ME, **bearer())

    def _needs_tracker_tables(self):
        if tracker_tables_missing():
            self.skipTest("tracker app has models but no migration yet; cascade cannot run")

    def test_a_fresh_sign_in_deletes_both_sides(self):
        self._needs_tracker_tables()
        with verifies(claims(auth_age_seconds=10)), mock.patch(
            "firebase_admin.auth.delete_user"
        ) as delete_user:
            response = self.client.delete(ACCOUNT, **bearer())

        self.assertEqual(response.status_code, 204)
        delete_user.assert_called_once_with("uid-alice")
        self.assertFalse(FirebaseIdentity.objects.exists())
        self.assertFalse(User.objects.exists())

    def test_a_stale_auth_time_is_refused(self):
        stale = REAUTH_MAX_AGE_SECONDS + 30
        with verifies(claims(auth_age_seconds=stale)), mock.patch(
            "firebase_admin.auth.delete_user"
        ) as delete_user:
            response = self.client.delete(ACCOUNT, **bearer())

        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.json()["error"]["code"], "reauth_required")
        delete_user.assert_not_called()
        self.assertTrue(User.objects.exists())

    def test_a_token_without_auth_time_is_refused(self):
        payload = claims()
        del payload["auth_time"]
        with verifies(payload), mock.patch("firebase_admin.auth.delete_user") as delete_user:
            response = self.client.delete(ACCOUNT, **bearer())

        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.json()["error"]["code"], "reauth_required")
        delete_user.assert_not_called()

    def test_an_already_deleted_firebase_user_still_clears_the_django_rows(self):
        self._needs_tracker_tables()
        with verifies(claims(auth_age_seconds=5)), mock.patch(
            "firebase_admin.auth.delete_user",
            side_effect=fb_auth.UserNotFoundError("gone"),
        ):
            response = self.client.delete(ACCOUNT, **bearer())

        self.assertEqual(response.status_code, 204)
        self.assertFalse(User.objects.exists())

    def test_delete_needs_a_token(self):
        self.assertEqual(self.client.delete(ACCOUNT).status_code, 401)

    def test_a_session_login_can_never_delete_an_account(self):
        # No verified claims, so no way to date the sign-in. Fail closed.
        self.client.force_authenticate(user=User.objects.get())
        with mock.patch("firebase_admin.auth.delete_user") as delete_user:
            response = self.client.delete(ACCOUNT)

        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.json()["error"]["code"], "reauth_required")
        delete_user.assert_not_called()
