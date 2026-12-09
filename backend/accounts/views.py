"""Identity endpoints under ``/api/auth/``.

Three calls, each answering a question the client cannot answer for itself:

* ``GET  /api/auth/me``                -- "does the server know me yet?"  The
  app makes this call immediately after a Firebase sign-in; the identity row is
  created by the authentication class on the way in, so a 200 here *is* the
  registration.
* ``POST /api/auth/providers/refresh`` -- "I just linked a provider / verified
  my email; re-read the Firebase user record."  An ID token only carries the
  provider used for *this* sign-in, so the full list has to come from the
  Admin SDK.
* ``DELETE /api/auth/account``         -- "delete everything."  Irreversible,
  so it needs a sign-in from the last five minutes.

Nothing here touches ``tracker``: deleting the Django user cascades into it.
"""

from __future__ import annotations

import logging
import time

from django.conf import settings
from django.db import transaction
from rest_framework import status
from rest_framework.exceptions import APIException, NotFound
from rest_framework.generics import RetrieveAPIView
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import FirebaseIdentity
from .serializers import FirebaseIdentitySerializer

logger = logging.getLogger(__name__)

#: How recently the caller must have proved who they are before the server will
#: destroy their account. Firebase's own re-auth window for sensitive
#: operations is five minutes, so matching it means the client can simply
#: re-authenticate and retry rather than guess.
REAUTH_MAX_AGE_SECONDS = 5 * 60


class ReauthRequired(APIException):
    """The call is destructive and the caller's sign-in is too old."""

    status_code = status.HTTP_403_FORBIDDEN
    default_code = "reauth_required"
    default_detail = (
        "Confirm it is you before deleting your account: sign in again, then retry."
    )


class FirebaseUnavailable(APIException):
    """The Admin SDK is not configured, so Firebase cannot be read or written."""

    status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    default_code = "firebase_unavailable"
    default_detail = "Firebase is not reachable from the server right now. Try again later."


def _identity(request) -> FirebaseIdentity:
    """The caller's identity row.

    ``FirebaseAuthentication`` creates it, so a missing row means the request
    authenticated some other way -- a Django session on the admin site, say.
    That is a real user but not a Firebase one, and there is no identity to
    return rather than an empty one to invent.
    """
    identity = FirebaseIdentity.objects.filter(user=request.user).first()
    if identity is None:
        raise NotFound("This login is not linked to a Firebase account.")
    return identity


def _firebase_auth():
    if not settings.FIREBASE_READY:
        raise FirebaseUnavailable()
    from firebase_admin import auth as fb_auth

    return fb_auth


class IdentityView(RetrieveAPIView):
    """``GET /api/auth/me`` -- the caller's own Firebase identity."""

    serializer_class = FirebaseIdentitySerializer

    def get_object(self) -> FirebaseIdentity:
        return _identity(self.request)


class ProviderRefreshView(APIView):
    """``POST /api/auth/providers/refresh`` -- re-read the Firebase user record.

    The ID token names only the provider that produced *it*, so after the
    client links Google to an existing password account the identity row still
    lists one provider. This re-reads the authoritative list, and picks up a
    just-confirmed email verification in the same round trip.
    """

    throttle_scope = "write"

    def post(self, request):
        identity = _identity(request)
        fb_auth = _firebase_auth()

        try:
            record = fb_auth.get_user(identity.uid)
        except fb_auth.UserNotFoundError:
            # The Firebase account is gone but the Django rows are not: someone
            # deleted it in the console. Say so plainly instead of 500-ing.
            raise NotFound("That Firebase account no longer exists.")

        providers = [info.provider_id for info in (record.provider_data or []) if info.provider_id]
        # A provider the token told us about but the record does not list (the
        # custom "dev" marker, say) is kept: dropping it would lose history.
        merged = providers + [p for p in identity.providers if p not in providers]

        identity.providers = merged
        identity.email_verified = bool(record.email_verified)
        if record.email:
            identity.email = record.email
        if record.display_name:
            identity.display_name = record.display_name[:200]
        if record.photo_url:
            identity.photo_url = record.photo_url[:500]
        identity.save()

        return Response(FirebaseIdentitySerializer(identity).data)


class AccountDeleteView(APIView):
    """``DELETE /api/auth/account`` -- erase the account, here and in Firebase."""

    throttle_scope = "write"

    def delete(self, request):
        identity = _identity(request)
        self._require_recent_login(request)
        fb_auth = _firebase_auth()
        uid = identity.uid

        # Firebase first. If this half fails we have deleted nothing and the
        # user can retry; if we deleted the Django rows first and then failed
        # here, the next sign-in would mint a brand-new empty account and look
        # like success while the real data was already gone.
        try:
            fb_auth.delete_user(uid)
        except fb_auth.UserNotFoundError:
            logger.info("Firebase user already absent while deleting account; continuing.")

        with transaction.atomic():
            # Cascades through FirebaseIdentity and everything the tracker app
            # scopes to this user.
            identity.user.delete()

        return Response(status=status.HTTP_204_NO_CONTENT)

    @staticmethod
    def _require_recent_login(request) -> None:
        claims = request.auth
        if not isinstance(claims, dict):
            # No verified claims means no way to date the sign-in -- a session
            # login or the dev fallback. Fail closed: this is the one endpoint
            # where guessing wrong is unrecoverable.
            raise ReauthRequired()

        auth_time = claims.get("auth_time")
        if not isinstance(auth_time, (int, float)):
            raise ReauthRequired()
        if time.time() - float(auth_time) > REAUTH_MAX_AGE_SECONDS:
            raise ReauthRequired()
