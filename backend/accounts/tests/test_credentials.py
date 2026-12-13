"""How the Admin SDK key is found on disk, and what happens when it is not.

This exists because of a real afternoon lost. Firebase's console saves the
Admin SDK key under a name like
``aggiemealprep-firebase-adminsdk-fbsvc-ceb8748ae7.json``, while the *web*
config — apiKey, appId, authDomain, which is public and belongs in the Expo
app — is often hand-saved as ``serviceAccountKey.json`` because the name
sounds right. The server then boots happily, serves ``/api/health/``, and
rejects every authenticated request with a message that reads as though the
client forgot to send a token.

So two behaviours are pinned here: the loader accepts the key under the name
Firebase actually gives it, and it never mistakes the web config for a
credential.
"""

from __future__ import annotations

import json
from pathlib import Path

from django.test import SimpleTestCase

from config import settings as app_settings

# A structurally valid service account. The key is not a real one — it only has
# to be a non-empty PEM-looking string, since nothing here calls Google.
FAKE_KEY = {
    "type": "service_account",
    "project_id": "aggiemealprep",
    "private_key_id": "0" * 40,
    "private_key": "-----BEGIN PRIVATE KEY-----\nnot-a-real-key\n-----END PRIVATE KEY-----\n",
    "client_email": "firebase-adminsdk-fbsvc@aggiemealprep.iam.gserviceaccount.com",
    "client_id": "1" * 21,
    "token_uri": "https://oauth2.googleapis.com/token",
}

# What the Firebase console hands you for the *client*. Public, and useless here.
WEB_CONFIG = {
    "apiKey": "AIzaSy-not-a-real-key",
    "authDomain": "aggiemealprep.firebaseapp.com",
    "projectId": "aggiemealprep",
    "storageBucket": "aggiemealprep.appspot.com",
    "messagingSenderId": "000000000000",
    "appId": "1:000000000000:web:abc123",
}


class LooksLikeServiceAccountTests(SimpleTestCase):
    def test_accepts_a_real_shape(self):
        self.assertTrue(app_settings._looks_like_service_account(FAKE_KEY))

    def test_rejects_the_web_config(self):
        self.assertFalse(app_settings._looks_like_service_account(WEB_CONFIG))

    def test_rejects_a_key_with_the_right_type_but_no_private_key(self):
        self.assertFalse(
            app_settings._looks_like_service_account({"type": "service_account"})
        )

    def test_rejects_an_empty_private_key(self):
        # A truncated download is worse than a missing one: the type field
        # looks right, so a check on `type` alone would pass it through.
        self.assertFalse(
            app_settings._looks_like_service_account({**FAKE_KEY, "private_key": ""})
        )

    def test_rejects_non_objects(self):
        for value in (None, [], "", 0, [FAKE_KEY]):
            self.assertFalse(app_settings._looks_like_service_account(value), value)


class DiscoveryTests(SimpleTestCase):
    """`_discover_service_account` reads the real BASE_DIR, so these drive the
    helpers against a temp tree instead of monkeypatching module state."""

    def _write(self, directory: Path, name: str, payload: dict) -> Path:
        directory.mkdir(parents=True, exist_ok=True)
        path = directory / name
        path.write_text(json.dumps(payload))
        return path

    def test_reads_a_key_under_firebases_own_download_name(self):
        import tempfile

        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            path = self._write(
                root, "aggiemealprep-firebase-adminsdk-fbsvc-ceb8748ae7.json", FAKE_KEY
            )
            self.assertEqual(app_settings._read_json(path), FAKE_KEY)
            self.assertTrue(
                any(root.glob(pattern) for pattern in app_settings.FIREBASE_KEY_GLOBS)
            )

    def test_the_download_name_matches_the_glob(self):
        # The whole point of the glob: nobody should have to rename the file.
        import fnmatch

        self.assertTrue(
            fnmatch.fnmatch(
                "aggiemealprep-firebase-adminsdk-fbsvc-ceb8748ae7.json",
                "*-firebase-adminsdk-*.json",
            )
        )

    def test_read_json_returns_none_for_junk_rather_than_raising(self):
        import tempfile

        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "broken.json"
            path.write_text("{not json")
            self.assertIsNone(app_settings._read_json(path))

    def test_read_json_returns_none_for_a_missing_file(self):
        self.assertIsNone(app_settings._read_json(Path("/nonexistent/key.json")))


class NearMissReportingTests(SimpleTestCase):
    def test_a_file_is_reported_once_even_though_settings_reads_it_twice(self):
        original = list(app_settings.FIREBASE_REJECTED_FILES)
        try:
            app_settings.FIREBASE_REJECTED_FILES.clear()
            path = Path("/tmp/some-web-config.json")
            app_settings._note_rejected(path)
            app_settings._note_rejected(path)
            self.assertEqual(app_settings.FIREBASE_REJECTED_FILES, [path])
        finally:
            app_settings.FIREBASE_REJECTED_FILES[:] = original


class ConfiguredCheckoutTests(SimpleTestCase):
    """Only meaningful where a key exists.

    CI has no Admin SDK key and should not need one — nothing in the suite
    calls Google. So these skip rather than fail there; the startup warning in
    `accounts.apps` is what catches a *server* running without a key, which is
    the case that actually hurt.
    """

    def setUp(self):
        from django.conf import settings

        if not settings.FIREBASE_READY:
            self.skipTest("no Admin SDK key on this machine (expected in CI)")

    def test_a_loaded_key_pins_tokens_to_one_project(self):
        from django.conf import settings

        # Without a project id, a token minted by *any* Firebase project would
        # verify — an authentication bypass, not a configuration nit.
        self.assertTrue(settings.FIREBASE_PROJECT_ID)

    def test_what_got_loaded_is_a_credential_not_a_client_config(self):
        # If this fails, the loader accepted a web config as a credential —
        # the exact mix-up this module exists to prevent.
        self.assertTrue(
            app_settings._looks_like_service_account(
                app_settings._firebase_service_account()
            )
        )

    def test_a_file_at_the_default_path_is_never_silently_ignored(self):
        from django.conf import settings

        # Whatever sits at the path settings tries first, exactly one of two
        # things must be true of it: it loaded, or it is named in the rejected
        # list. The third outcome -- parsed, discarded, unmentioned -- is the
        # one that costs an afternoon, because the server then 401s everything
        # and says nothing about why.
        path = settings.FIREBASE_CREDENTIALS_PATH
        if not path.is_file():
            self.skipTest(f"No file at {path}; nothing to account for.")
        loaded = settings.FIREBASE_READY and app_settings._looks_like_service_account(
            app_settings._read_json(path)
        )
        self.assertTrue(
            loaded or path in settings.FIREBASE_REJECTED_FILES,
            f"{path} exists but neither loaded nor got reported as a near-miss.",
        )
