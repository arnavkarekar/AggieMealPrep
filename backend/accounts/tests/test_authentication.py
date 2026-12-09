"""What ``FirebaseAuthentication`` accepts, refuses, and creates.

These are the tests that matter most in the whole app: everything under
``/api/`` trusts this class to decide who the caller is, and the two failure
modes -- accepting a token it should not, or minting a second Django user for
an account that already has one -- are both silent.
"""

from __future__ import annotations

from django.contrib.auth import get_user_model
from django.test import TestCase
from firebase_admin import auth as fb_auth
from rest_framework.test import APIClient

from accounts.models import FirebaseIdentity

from .support import bearer, claims, firebase_enabled, verifies

User = get_user_model()

ME = "/api/auth/me"


@firebase_enabled
class TokenAcceptanceTests(TestCase):
    def setUp(self):
        self.client = APIClient()

    def test_valid_token_creates_exactly_one_identity(self):
        with verifies(claims()):
            response = self.client.get(ME, **bearer())

        self.assertEqual(response.status_code, 200)
        self.assertEqual(FirebaseIdentity.objects.count(), 1)
        self.assertEqual(User.objects.count(), 1)

        identity = FirebaseIdentity.objects.get()
        self.assertEqual(identity.uid, "uid-alice")
        self.assertEqual(identity.email, "alice@tamu.edu")
        self.assertTrue(identity.email_verified)
        self.assertEqual(identity.display_name, "Alice Aggie")
        self.assertEqual(identity.providers, ["password"])

    def test_response_carries_identity_and_nothing_from_the_tracker(self):
        with verifies(claims()):
            payload = self.client.get(ME, **bearer()).json()

        self.assertEqual(
            set(payload),
            {
                "uid",
                "email",
                "email_verified",
                "display_name",
                "photo_url",
                "providers",
                "created_at",
            },
        )

    def test_second_sign_in_with_the_same_uid_reuses_the_user(self):
        with verifies(claims()):
            self.client.get(ME, **bearer())
        created_at = FirebaseIdentity.objects.get().created_at

        with verifies(claims()):
            self.client.get(ME, **bearer("a-fresher-token"))

        self.assertEqual(FirebaseIdentity.objects.count(), 1)
        self.assertEqual(User.objects.count(), 1)
        self.assertEqual(FirebaseIdentity.objects.get().created_at, created_at)

    def test_providers_accumulate_across_sign_ins(self):
        with verifies(claims(provider="password")):
            self.client.get(ME, **bearer())
        with verifies(claims(provider="google.com")):
            self.client.get(ME, **bearer())
        with verifies(claims(provider="google.com")):
            self.client.get(ME, **bearer())

        self.assertEqual(FirebaseIdentity.objects.get().providers, ["password", "google.com"])

    def test_two_different_uids_are_two_accounts(self):
        with verifies(claims(uid="uid-alice", email="alice@tamu.edu")):
            self.client.get(ME, **bearer())
        with verifies(claims(uid="uid-bob", email="bob@tamu.edu")):
            self.client.get(ME, **bearer())

        self.assertEqual(FirebaseIdentity.objects.count(), 2)
        self.assertEqual(User.objects.count(), 2)

    def test_a_changed_email_follows_onto_the_django_user(self):
        with verifies(claims(email="alice@tamu.edu")):
            self.client.get(ME, **bearer())
        with verifies(claims(email="alice.aggie@tamu.edu")):
            self.client.get(ME, **bearer())

        identity = FirebaseIdentity.objects.get()
        self.assertEqual(identity.email, "alice.aggie@tamu.edu")
        self.assertEqual(identity.user.email, "alice.aggie@tamu.edu")


@firebase_enabled
class TokenRejectionTests(TestCase):
    def setUp(self):
        self.client = APIClient()

    def assertRejected(self, response):
        self.assertEqual(response.status_code, 401)
        # DRF's auth exceptions carry their own default_code, which the frozen
        # error handler prefers over the per-status mapping: a refused token is
        # "authentication_failed", a missing one "not_authenticated".
        self.assertIn(
            response.json()["error"]["code"],
            {"authentication_failed", "not_authenticated"},
        )
        self.assertFalse(FirebaseIdentity.objects.exists())
        self.assertFalse(User.objects.exists())

    def test_no_token_is_401(self):
        response = self.client.get(ME)
        self.assertRejected(response)

    def test_malformed_authorization_header_is_401(self):
        self.assertRejected(self.client.get(ME, HTTP_AUTHORIZATION="Token abc"))
        self.assertRejected(self.client.get(ME, HTTP_AUTHORIZATION="Bearer"))

    def test_expired_token_is_401(self):
        with verifies(fb_auth.ExpiredIdTokenError("expired", None)):
            self.assertRejected(self.client.get(ME, **bearer()))

    def test_invalid_token_is_401(self):
        with verifies(fb_auth.InvalidIdTokenError("not a jwt")):
            self.assertRejected(self.client.get(ME, **bearer()))

    def test_revoked_token_is_401(self):
        with verifies(fb_auth.RevokedIdTokenError("revoked")):
            self.assertRejected(self.client.get(ME, **bearer()))

    def test_disabled_user_is_401(self):
        with verifies(fb_auth.UserDisabledError("disabled")):
            self.assertRejected(self.client.get(ME, **bearer()))

    def test_token_from_another_firebase_project_is_401(self):
        # The signature verifies -- it is a genuine Google-signed token -- but
        # it was minted for someone else's project, so it says nothing about
        # who our caller is.
        with verifies(claims(aud="somebody-elses-project")):
            self.assertRejected(self.client.get(ME, **bearer()))

    def test_token_without_a_uid_is_401(self):
        payload = claims()
        del payload["uid"]
        del payload["sub"]
        with verifies(payload):
            self.assertRejected(self.client.get(ME, **bearer()))


class AdminSdkMissingTests(TestCase):
    """With no service account and no dev fallback, every token is refused."""

    def setUp(self):
        self.client = APIClient()

    def test_token_is_refused_when_verification_is_unavailable(self):
        with self.settings(FIREBASE_READY=False, DEV_FAKE_UID=""):
            response = self.client.get(ME, **bearer())
        self.assertEqual(response.status_code, 401)
        self.assertFalse(User.objects.exists())
