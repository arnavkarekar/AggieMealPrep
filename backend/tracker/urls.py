"""Per-user CRUD endpoints, all under ``/api/me/``.

``config/urls.py`` mounts this at ``/api/``, so every path here starts with
``me/``: there is no "look at someone else's log" surface to get wrong, and the
URL never carries a user id that the server would have to decide whether to
trust.

Days and weigh-ins are addressed by date (``YYYY-MM-DD``) rather than by a row
id, because that is what the client already knows — it has a calendar, not a
list of primary keys — and it makes a replayed offline write land on the same
row instead of creating a second one.
"""

from django.urls import path

from . import views

app_name = "tracker"

urlpatterns = [
    path("me/profile/", views.ProfileView.as_view(), name="profile"),
    path("me/bootstrap/", views.BootstrapView.as_view(), name="bootstrap"),
    path("me/summary/", views.SummaryView.as_view(), name="summary"),
    path("me/strategy/", views.StrategyView.as_view(), name="strategy"),
    path("me/strategy/plan/", views.StrategyPlanView.as_view(), name="strategy-plan"),
    path("me/strategy/adapt/", views.StrategyAdaptView.as_view(), name="strategy-adapt"),
    path(
        "me/strategy/adjustments/",
        views.StrategyAdjustmentListView.as_view(),
        name="strategy-adjustments",
    ),
    path("me/days/", views.LogDayListView.as_view(), name="day-list"),
    path("me/days/<str:date>/", views.LogDayDetailView.as_view(), name="day-detail"),
    path(
        "me/days/<str:date>/entries/",
        views.LogEntryListCreateView.as_view(),
        name="day-entries",
    ),
    path("me/entries/<int:pk>/", views.LogEntryDetailView.as_view(), name="entry-detail"),
    path("me/foods/", views.CustomFoodListCreateView.as_view(), name="food-list"),
    path("me/foods/<int:pk>/", views.CustomFoodDetailView.as_view(), name="food-detail"),
    path("me/weigh-ins/", views.WeighInListCreateView.as_view(), name="weigh-in-list"),
    path(
        "me/weigh-ins/<str:date>/",
        views.WeighInDetailView.as_view(),
        name="weigh-in-detail",
    ),
]
