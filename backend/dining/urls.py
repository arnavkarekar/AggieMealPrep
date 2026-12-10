"""Campus dining read endpoints. Owned by the menu-curation work-stream.

Mounted at ``/api/dining/`` by config.urls:

* ``locations/`` -- the catalog, filterable by area / open_now / serves_menus
* ``menus/``     -- one date's periods and stations with curated items
* ``foods/``     -- the paginated search behind the Add Food screen
"""

from django.urls import path

from .views import FoodSearchView, LocationListView, MenuView

app_name = "dining"

urlpatterns = [
    path("locations/", LocationListView.as_view(), name="locations"),
    path("menus/", MenuView.as_view(), name="menus"),
    path("foods/", FoodSearchView.as_view(), name="foods"),
]
