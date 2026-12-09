"""URL map.

``/api/`` is the only surface the Expo app talks to. Everything under it is
JSON and authenticated with a Firebase ID token except ``/api/health/``.

* ``/api/auth/``   -- accounts: who am I, link a provider, delete my account
* ``/api/me/``     -- tracker: profile, strategy, log, weigh-ins, custom foods
* ``/api/dining/`` -- dining: campus locations, curated menus, food search
"""

from django.contrib import admin
from django.http import JsonResponse
from django.urls import include, path


def health(_request):
    """Liveness probe for App Runner. Deliberately unauthenticated and cheap."""
    return JsonResponse({"status": "ok"})


urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/health/", health, name="health"),
    path("api/auth/", include("accounts.urls")),
    path("api/", include("tracker.urls")),
    path("api/dining/", include("dining.urls")),
]
