import logging

from django.apps import AppConfig
from django.conf import settings

logger = logging.getLogger(__name__)


class AccountsConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "accounts"
    verbose_name = "Accounts"

    def ready(self) -> None:
        """Say out loud whether token verification is working.

        Without this, a server with no usable Admin SDK key looks perfectly
        healthy — it boots, it serves `/api/health/`, and then it rejects every
        authenticated request with a message about credentials that reads like
        the *client* forgot to send a token. The one-line answer belongs in the
        log at startup, not in a stack trace an hour later.
        """
        if settings.FIREBASE_READY:
            logger.info(
                "Firebase token verification is live (project %s).",
                settings.FIREBASE_PROJECT_ID or "unknown",
            )
            return

        for path in getattr(settings, "FIREBASE_REJECTED_FILES", []):
            logger.warning(
                "%s is not an Admin SDK key: it has no 'type': 'service_account' "
                "and no private key. The Firebase *web* config (apiKey, appId, "
                "authDomain) is a different file and belongs in the Expo app's "
                ".env, not here.",
                path,
            )

        if settings.DEBUG and settings.DEV_FAKE_UID:
            logger.warning(
                "No Firebase service account, so tokens cannot be verified. "
                "DEV_FAKE_UID=%s is set, so every request is treated as that "
                "one user. Never the case outside DEBUG.",
                settings.DEV_FAKE_UID,
            )
        else:
            logger.error(
                "No Firebase service account: every authenticated request will "
                "be rejected. Download one from the Firebase console under "
                "Project Settings -> Service accounts -> Generate new private "
                "key, then save it as backend/secrets/firebase-admin.json or set "
                "FIREBASE_SERVICE_ACCOUNT_JSON."
            )
