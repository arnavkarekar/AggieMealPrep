"""Shared scaffolding for the accounts tests.

There is no service account on a developer's machine (and there must not be one
in CI), so every test stands in for ``firebase_admin.auth.verify_id_token``
rather than asking Firebase anything. ``verify_id_token`` is patched on its own
and not the whole ``firebase_admin.auth`` module: ``authentication._verify``
catches real exception classes off that module, and a MagicMock would hand it
mocks that ``except`` cannot use.
"""

from __future__ import annotations

import time
from contextlib import contextmanager
from unittest import mock

from django.test import override_settings

PROJECT_ID = "test-project"

#: Tests run as if the Admin SDK came up, with no dev fallback to fall through
#: to -- otherwise "rejects this token" would silently mean "served it as the
#: dev user" on a machine where DEV_FAKE_UID happens to be set.
firebase_enabled = override_settings(
    FIREBASE_READY=True,
    FIREBASE_PROJECT_ID=PROJECT_ID,
    DEV_FAKE_UID="",
)


def claims(
    uid: str = "uid-alice",
    *,
    email: str = "alice@tamu.edu",
    provider: str = "password",
    email_verified: bool = True,
    auth_age_seconds: float = 0.0,
    aud: str = PROJECT_ID,
    name: str = "Alice Aggie",
) -> dict:
    """A decoded ID token of the shape ``verify_id_token`` returns."""
    now = time.time()
    return {
        "uid": uid,
        "sub": uid,
        "aud": aud,
        "email": email,
        "email_verified": email_verified,
        "name": name,
        "auth_time": now - auth_age_seconds,
        "iat": now,
        "exp": now + 3600,
        "firebase": {"sign_in_provider": provider},
    }


@contextmanager
def verifies(*results):
    """Patch token verification to return (or raise) ``results`` in order.

    An exception instance is raised, anything else returned. The last result is
    reused once exhausted, so a test that makes two identical calls only has to
    say what a token decodes to once.
    """
    sequence = list(results)

    def side_effect(_token, **_kwargs):
        value = sequence.pop(0) if len(sequence) > 1 else sequence[0]
        if isinstance(value, BaseException):
            raise value
        return value

    with mock.patch("firebase_admin.auth.verify_id_token", side_effect=side_effect) as patched:
        yield patched


def bearer(token: str = "any-token") -> dict:
    """Request kwargs carrying an Authorization header."""
    return {"HTTP_AUTHORIZATION": f"Bearer {token}"}


def tracker_tables_missing() -> bool:
    """True while the tracker app has models but no migration for them.

    Deleting a user cascades into every row the tracker app scopes to them, so
    the delete tests need those tables to exist. ``tracker/migrations/`` holds
    only ``__init__.py`` at the time of writing, which makes it a migrated app
    with zero migrations -- the test runner's ``run_syncdb`` skips it and the
    tables are absent. This is the other work-stream's to land; the check is
    here so the suite reports that honestly instead of failing on their behalf,
    and un-skips itself the moment the migration appears.
    """
    from django.db import connection

    with connection.cursor() as cursor:
        existing = connection.introspection.table_names(cursor)
    return "tracker_logday" not in existing
