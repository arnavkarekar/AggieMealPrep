"""Firebase ID token authentication for DRF.

The Expo app never sends a password here. It signs in with Firebase, gets an ID
token, and sends it as ``Authorization: Bearer <token>``. This class verifies
that token with the Admin SDK and returns the Django user the uid maps to,
creating the mapping on first contact.

Why not Django sessions: the client is a mobile app on someone else's network,
tokens rotate hourly on their own, and revoking access means disabling the
Firebase account rather than hunting session rows.
"""

from __future__ import annotations

import logging

from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import transaction
from rest_framework import authentication, exceptions

from .models import FirebaseIdentity

logger = logging.getLogger(__name__)
User = get_user_model()

#: Firebase allows a little clock drift; the Admin SDK's own tolerance.
_CLOCK_SKEW_SECONDS = 10


class FirebaseAuthentication(authentication.BaseAuthentication):
    keyword = "bearer"

    def authenticate(self, request):
        header = authentication.get_authorization_header(request).decode("latin-1")
        if not header:
            return self._dev_fallback(request)

        parts = header.split()
        if len(parts) != 2 or parts[0].lower() != self.keyword:
            raise exceptions.AuthenticationFailed("Send 'Authorization: Bearer <id-token>'.")

        token = parts[1]

        if not settings.FIREBASE_READY:
            # Without the Admin SDK there is no way to tell a real token from a
            # forged one, so the only safe answers are "reject" or, on a
            # developer's own machine, "pretend this is DEV_FAKE_UID".
            fallback = self._dev_fallback(request)
            if fallback is not None:
                return fallback
            raise exceptions.AuthenticationFailed(
                "Token verification is unavailable: the server has no Firebase service account."
            )

        claims = self._verify(token)
        uid = claims.get("uid") or claims.get("sub")
        if not uid:
            raise exceptions.AuthenticationFailed("Token carries no uid.")

        if settings.FIREBASE_PROJECT_ID and claims.get("aud") not in (
            None,
            settings.FIREBASE_PROJECT_ID,
        ):
            raise exceptions.AuthenticationFailed("Token was issued for another Firebase project.")

        identity = self.sync_identity(uid, claims)
        return (identity.user, claims)

    # -- helpers ---------------------------------------------------------
    def _verify(self, token: str) -> dict:
        from firebase_admin import auth as fb_auth

        try:
            return fb_auth.verify_id_token(token, clock_skew_seconds=_CLOCK_SKEW_SECONDS)
        except fb_auth.ExpiredIdTokenError:
            raise exceptions.AuthenticationFailed("Session expired. Sign in again.")
        except fb_auth.RevokedIdTokenError:
            raise exceptions.AuthenticationFailed("Session was revoked. Sign in again.")
        except fb_auth.UserDisabledError:
            raise exceptions.AuthenticationFailed("This account is disabled.")
        except (fb_auth.InvalidIdTokenError, ValueError) as exc:
            logger.info("Rejected Firebase token: %s", exc)
            raise exceptions.AuthenticationFailed("Could not verify that sign-in.")

    @staticmethod
    def sync_identity(uid: str, claims: dict) -> FirebaseIdentity:
        """Return the identity for ``uid``, creating or refreshing it."""
        email = (claims.get("email") or "").strip()
        provider_data = claims.get("firebase") or {}
        sign_in_provider = provider_data.get("sign_in_provider") or ""

        with transaction.atomic():
            identity = FirebaseIdentity.objects.select_for_update().filter(uid=uid).first()
            if identity is None:
                # Django's username column is 150 chars and unique; the uid is
                # 28 and already unique, so it makes a stable username that no
                # email change can collide with.
                user, _ = User.objects.get_or_create(
                    username=f"fb_{uid}"[:150],
                    defaults={"email": email, "is_active": True},
                )
                identity = FirebaseIdentity(user=user, uid=uid)

            identity.email = email or identity.email
            identity.email_verified = bool(claims.get("email_verified", identity.email_verified))
            identity.display_name = (claims.get("name") or identity.display_name or "")[:200]
            identity.photo_url = (claims.get("picture") or identity.photo_url or "")[:500]
            if sign_in_provider and sign_in_provider not in identity.providers:
                identity.providers = [*identity.providers, sign_in_provider]
            identity.save()

            if email and identity.user.email != email:
                identity.user.email = email
                identity.user.save(update_fields=["email"])

        return identity

    def _dev_fallback(self, request):
        """Stand in for a verified token on a developer's machine.

        Only ever active with DEBUG on *and* DEV_FAKE_UID set, so a deployed
        instance that loses its service account fails closed.
        """
        if not (settings.DEBUG and settings.DEV_FAKE_UID):
            return None
        uid = request.headers.get("X-Dev-Uid") or settings.DEV_FAKE_UID
        identity = self.sync_identity(
            uid,
            {"uid": uid, "email": f"{uid}@dev.local", "firebase": {"sign_in_provider": "dev"}},
        )
        logger.warning("Serving request as dev user %s (DEV_FAKE_UID)", uid)
        return (identity.user, None)

    def authenticate_header(self, request):
        return 'Bearer realm="api"'
