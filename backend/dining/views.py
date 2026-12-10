"""Read-only dining endpoints: the catalog, a day's menu, and food search.

Three things to know about the shape of this module:

* **These are shared data, not per-user data.** Nothing here is scoped to the
  caller, so there is no object-level permission to get wrong. They still
  require a signed-in user, because the project default is `IsAuthenticated`
  and a public menu API invites someone else's scraper to use ours as a CDN.
  Making them public is a one-line change: see docs/MENUS.md.
* **Caching is keyed, not blanket.** The catalog and a day's menu change once
  a day, right after the scrape-and-curate run, and are cached. Search is not:
  the query space is unbounded, and a cache full of one-hit keys costs memory
  and buys nothing.
* **Search is SQLite-shaped on purpose.** Query tokens are ANDed as
  `icontains` over `CuratedFood.search_text`, which needs no extension here
  and takes a trigram index on Postgres later without the query changing.
"""

from __future__ import annotations

import hashlib
from datetime import date as date_type

from django.core.cache import cache
from django.db.models import Case, Count, IntegerField, Q, Value, When
from django.utils.dateparse import parse_date
from rest_framework import generics
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import CuratedFood, CuratedMenuEntry, DiningLocation, FoodTag, MenuPublication
from .pricing import AYCTE_AREA
from .serializers import CuratedFoodSerializer, DiningLocationSerializer

#: A day's curated menu is rewritten once, by the nightly curate run, so a
#: long TTL is safe; 15 minutes is short enough that a manual re-curate during
#: development shows up before anyone files a bug about it.
MENU_CACHE_SECONDS = 15 * 60
#: The catalog moves even less (a location's hours change between terms) but
#: its open/closed label comes from the last scrape, so it expires sooner.
LOCATION_CACHE_SECONDS = 5 * 60

def _cache_key(prefix: str, *parts) -> str:
    """A key safe for every cache backend.

    Area names carry spaces and parentheses ("Dining Halls
    (All-You-Care-To-Eat)"), which memcached rejects outright and which Django
    warns about even on the local-memory backend, so the variable part is
    hashed rather than interpolated.
    """
    digest = hashlib.sha1("|".join(str(part) for part in parts).encode()).hexdigest()[:16]
    return f"{prefix}:{digest}"


_TRUE = {"1", "true", "yes", "on"}
_FALSE = {"0", "false", "no", "off"}


def _flag(request, name: str) -> bool | None:
    raw = (request.query_params.get(name) or "").strip().lower()
    if raw in _TRUE:
        return True
    if raw in _FALSE:
        return False
    return None


def _as_float(request, name: str) -> float | None:
    raw = (request.query_params.get(name) or "").strip()
    if not raw:
        return None
    try:
        return float(raw)
    except ValueError:
        raise ValidationError({name: "Expected a number."})


class LocationListView(APIView):
    """`GET /api/dining/locations/` -- the campus catalog.

    Not paginated: there are 124 locations in total and the client wants the
    whole list to build its filter chips.
    """

    throttle_scope = "search"

    def get(self, request):
        area = (request.query_params.get("area") or "").strip()
        serves_menus = _flag(request, "serves_menus")
        open_now = _flag(request, "open_now")
        cache_key = _cache_key("dining:locations:v1", area, serves_menus, open_now)
        cached = cache.get(cache_key)
        if cached is not None:
            return Response(cached)

        queryset = DiningLocation.objects.all().annotate(
            curatedFoodCount=Count(
                "curated_foods",
                filter=Q(curated_foods__category=CuratedFood.Category.FOOD),
                distinct=True,
            )
        )
        if area:
            queryset = queryset.filter(area__iexact=area)
        if serves_menus is not None:
            queryset = queryset.filter(listed_for_menus=serves_menus)
        if open_now is True:
            queryset = queryset.filter(status_label__istartswith="open")
        elif open_now is False:
            queryset = queryset.exclude(status_label__istartswith="open")

        payload = {
            "count": queryset.count(),
            # order_by() cleared because DiningLocation.Meta orders by area
            # *and* name, and the trailing column would defeat the DISTINCT.
            "areas": sorted(
                area
                for area in DiningLocation.objects.order_by()
                .values_list("area", flat=True)
                .distinct()
                if area
            ),
            "results": DiningLocationSerializer(queryset, many=True).data,
        }
        cache.set(cache_key, payload, LOCATION_CACHE_SECONDS)
        return Response(payload)


class MenuView(APIView):
    """`GET /api/dining/menus/?date=&location=` -- one day, grouped for display.

    Grouped server-side into period -> station -> items because that is the
    only shape the browse screen uses, and doing it here keeps the client from
    re-deriving it on every render.
    """

    throttle_scope = "search"

    def get(self, request):
        day = self._date(request)
        location = (request.query_params.get("location") or "").strip()
        include = (request.query_params.get("include") or "food").strip().lower()
        cache_key = _cache_key("dining:menu:v1", day, location, include)
        cached = cache.get(cache_key)
        if cached is not None:
            return Response(cached)

        entries = (
            CuratedMenuEntry.objects.filter(date=day)
            .select_related("food", "food__location", "publication__location")
            .order_by("period", "station", "food__name")
        )
        if include != "all":
            entries = entries.filter(food__category=CuratedFood.Category.FOOD)
        if location:
            entries = entries.filter(self._location_filter(location))

        publications = MenuPublication.objects.filter(date=day).select_related("location")
        if location:
            publications = publications.filter(self._location_filter(location, prefix=""))

        payload = {
            "date": day.isoformat(),
            "locations": self._group(entries, publications),
        }
        cache.set(cache_key, payload, MENU_CACHE_SECONDS)
        return Response(payload)

    @staticmethod
    def _date(request) -> date_type:
        raw = (request.query_params.get("date") or "").strip()
        if not raw:
            # The newest day we hold, which is what a client asking "what's on
            # today" wants and what it gets after the nightly run.
            latest = MenuPublication.objects.order_by("-date").values_list("date", flat=True).first()
            if latest is None:
                raise ValidationError({"date": "No menus have been scraped yet."})
            return latest
        day = parse_date(raw)
        if day is None:
            raise ValidationError({"date": "Expected YYYY-MM-DD."})
        return day

    @staticmethod
    def _location_filter(location: str, prefix: str = "food__") -> Q:
        """Accept an external id, a slug or our own pk, for both querysets.

        The client holds whichever of the three it was last served, and the
        three spaces cannot collide: Dine On Campus ids are 24-character hex,
        slugs are hyphenated words, our pks are short integers.
        """
        query = Q(**{f"{prefix}location__external_id": location}) | Q(
            **{f"{prefix}location__slug": location}
        )
        if location.isdigit():
            query |= Q(**{f"{prefix}location_id": int(location)})
        return query

    @staticmethod
    def _group(entries, publications) -> list[dict]:
        serializer_cache: dict[str, dict] = {}
        buckets: dict[int, dict] = {}
        for publication in publications:
            buckets[publication.location_id] = {
                "locationId": publication.location_id,
                "externalId": publication.location.external_id,
                "name": publication.location.name,
                "area": publication.location.area,
                "quality": publication.quality,
                "allYouCareToEat": publication.location.area == AYCTE_AREA,
                "periods": [],
            }
        for entry in entries:
            bucket = buckets.setdefault(
                entry.food.location_id,
                {
                    "locationId": entry.food.location_id,
                    "externalId": entry.food.location.external_id,
                    "name": entry.food.location.name,
                    "area": entry.food.location.area,
                    "quality": MenuPublication.Quality.OK,
                    "allYouCareToEat": entry.food.location.area == AYCTE_AREA,
                    "periods": [],
                },
            )
            period = next(
                (item for item in bucket["periods"] if item["name"] == entry.period), None
            )
            if period is None:
                period = {"name": entry.period, "stations": []}
                bucket["periods"].append(period)
            station = next(
                (item for item in period["stations"] if item["name"] == entry.station), None
            )
            if station is None:
                station = {"name": entry.station, "items": []}
                period["stations"].append(station)
            if entry.food_id not in serializer_cache:
                serializer_cache[entry.food_id] = CuratedFoodSerializer(entry.food).data
            station["items"].append(serializer_cache[entry.food_id])
        return list(buckets.values())


class FoodSearchView(generics.ListAPIView):
    """`GET /api/dining/foods/` -- what the Add Food screen searches."""

    serializer_class = CuratedFoodSerializer
    throttle_scope = "search"
    filter_backends: list = []

    def get_queryset(self):
        request = self.request
        params = request.query_params
        queryset = CuratedFood.objects.select_related("location")

        category = (params.get("category") or CuratedFood.Category.FOOD).strip().lower()
        if category != "all":
            # Default to food: a tracker's search box should not answer
            # "chicken" with nine dipping sauces.
            queryset = queryset.filter(category=category)

        location = (params.get("location") or "").strip()
        if location:
            location_query = Q(location__external_id=location) | Q(location__slug=location)
            if location.isdigit():
                location_query |= Q(location_id=int(location))
            queryset = queryset.filter(location_query)

        area = (params.get("area") or "").strip()
        if area:
            queryset = queryset.filter(location__area__iexact=area)

        for tag in params.getlist("tag"):
            if tag.strip():
                # Through FoodTag rather than the JSON column: see FoodTag's
                # docstring. Repeating `tag` ANDs the tags, one join each,
                # which is what "vegetarian AND high protein" should mean.
                queryset = queryset.filter(
                    tag_rows__kind=FoodTag.Kind.DIETARY, tag_rows__value=tag.strip()
                )

        for allergen in params.getlist("exclude_allergen"):
            allergen = allergen.strip()
            if not allergen:
                continue
            # Conservative by design: a food is excluded when it declares the
            # allergen, when it warns of traces, *and* when nobody ever tagged
            # it. Someone with a peanut allergy is better served a short list
            # than a confident one.
            queryset = queryset.exclude(
                Q(
                    tag_rows__kind__in=[
                        FoodTag.Kind.ALLERGEN,
                        FoodTag.Kind.ALLERGEN_POSSIBLE,
                    ],
                    tag_rows__value=allergen,
                )
                | Q(allergen_confidence=CuratedFood.AllergenConfidence.UNKNOWN)
            )

        source = (params.get("source") or "").strip().lower()
        if source:
            queryset = queryset.filter(macro_source=source)

        min_protein = _as_float(request, "min_protein")
        if min_protein is not None:
            queryset = queryset.filter(protein_g__gte=min_protein)
        max_kcal = _as_float(request, "max_kcal")
        if max_kcal is not None:
            queryset = queryset.filter(calories__lte=max_kcal)
        max_price = _as_float(request, "max_price")
        if max_price is not None:
            queryset = queryset.filter(price__lte=max_price)

        on_menu = _flag(request, "on_menu")
        if on_menu is not None:
            queryset = queryset.filter(on_menu=on_menu)
        if _flag(request, "has_macros") is True:
            queryset = queryset.exclude(
                Q(calories__isnull=True)
                | Q(protein_g__isnull=True)
                | Q(fat_g__isnull=True)
                | Q(carbs_g__isnull=True)
            )

        query = (params.get("q") or "").strip()
        if query:
            for token in query.lower().split()[:6]:
                queryset = queryset.filter(search_text__icontains=token)
            first = query.lower().split()[0]
            # Rank before ordering: a name that starts with the query is what
            # the user meant, a name that merely contains it comes next, and an
            # ingredient-only match comes last.
            queryset = queryset.annotate(
                rank=Case(
                    When(normalized_name__startswith=first, then=Value(0)),
                    When(normalized_name__icontains=first, then=Value(1)),
                    default=Value(2),
                    output_field=IntegerField(),
                )
            ).order_by("rank", "-on_menu", "-times_seen", "name")
        else:
            queryset = queryset.order_by("-on_menu", "-times_seen", "location__name", "name")
        return queryset
