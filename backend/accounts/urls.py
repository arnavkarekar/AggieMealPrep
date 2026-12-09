"""Account endpoints. Owned by the auth work-stream.

Paths are matched with and without a trailing slash: the client in
``lib/api.ts`` builds ``/api/auth/me`` while DRF's own browsable API and most
Django habits add the slash, and a 301 in the middle of a bearer-token request
is a needless round trip.
"""

from django.urls import re_path

from .views import AccountDeleteView, IdentityView, ProviderRefreshView

app_name = "accounts"

urlpatterns = [
    re_path(r"^me/?$", IdentityView.as_view(), name="me"),
    re_path(r"^providers/refresh/?$", ProviderRefreshView.as_view(), name="providers-refresh"),
    re_path(r"^account/?$", AccountDeleteView.as_view(), name="account"),
]
