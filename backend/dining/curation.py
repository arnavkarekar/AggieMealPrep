"""Turn the raw scrape into one row per dish per location.

The scrape is shaped for the publisher, not for an app: Dine On Campus repeats
a dish for every period and station it appears under, respells it between
periods ("Field House Greens " and "Field House Greens"), files drink lists on
food stations, and leaves nutrition blank wherever the outlet never entered it.
The 2026-12-09 snapshot is 1 835 item rows for a few hundred actual dishes.

This module collapses that:

1. **Normalise** the name -- case, accents, punctuation, portion noise
   ("(6 oz)", "- GF", "w/") -- into `normalized_name`.
2. **Signature** the normalised name into a `merge_key`, so word-order and
   plural variants of the same dish land on the same row while a genuinely
   different variant (a Venti instead of a Grande, a gluten-free crust) stays
   its own row. Variant markers are part of the key on purpose: they change
   the macros, so merging them would corrupt the numbers.
3. **Classify** food vs drink vs condiment, and move drinks and condiments off
   whatever food station the feed filed them under.
4. **Merge**, keeping the most complete nutrition record in the group.
5. **Backfill** missing macros from `nutrition`, labelled as estimates.
6. **Tag** from `dietary` and **price** from `pricing`.

Everything is derived from the raw rows and the date, so a second run writes
the same values: the command is safe to put on a cron next to the scraper.
"""

from __future__ import annotations

import hashlib
import re
import unicodedata
from collections import Counter
from dataclasses import dataclass, field
from datetime import date as date_type

from django.db import transaction
from django.db.models import Count, Max, Min
from django.utils.text import slugify

from . import dietary, nutrition, pricing
from .models import (
    Confidence,
    CuratedFood,
    CuratedMenuEntry,
    DiningLocation,
    FoodTag,
    MacroSource,
    MenuItem,
    MenuPublication,
    NutritionEstimate,
)

# --------------------------------------------------------------------------
# Name normalisation
# --------------------------------------------------------------------------

#: Lifted out of the name and kept in the merge key. A Venti is not a Grande
#: and a gluten-free crust is not a regular one, so these must not be allowed
#: to collapse into each other -- but they also should not clutter the display
#: name or the search text.
VARIANT_MARKERS: list[tuple[str, str]] = [
    (r"\bgluten[\s-]?free\b|\bg\.?f\.?\b", "gf"),
    (r"\bdairy[\s-]?free\b", "df"),
    (r"\bvegan\b", "vegan"),
    (r"\bdecaf(?:f?einated)?\b", "decaf"),
    (r"\bventi\b", "venti"),
    (r"\bgrande\b", "grande"),
    (r"\btall\b", "tall"),
    (r"\bsolo\b", "solo"),
    (r"\bdoppio\b|\bdouble\b", "double"),
    (r"\btriple\b", "triple"),
    (r"\bjumbo\b|\bextra[\s-]?large\b|\bx-?large\b", "xl"),
    (r"\blarge\b", "large"),
    (r"\bmedium\b", "medium"),
    (r"\bsmall\b|\bmini\b|\bkids?\b", "small"),
    (r"\bhalf\b", "half"),
    (r"\biced\b", "iced"),
]

_COMPILED_MARKERS = [(re.compile(pattern, re.I), label) for pattern, label in VARIANT_MARKERS]

#: Measurement noise inside the name. The portion lives in its own field; a
#: name that repeats it only splits the dish in two.
_PAREN_MEASURE = re.compile(
    r"\((?=[^()]*\d)[^()]*\b(?:oz|ounce|ounces|floz|fl\.?\s?oz|g|gram|grams|ml|l|lb|ct|count|pc|pcs|"
    r"piece|pieces|slice|slices|cup|cups|inch|in|\")\b[^()]*\)",
    re.I,
)
_BARE_MEASURE = re.compile(
    r"\b\d+(?:\.\d+)?\s*(?:oz|ounce|ounces|floz|fl\.?\s?oz|ml|lb|ct|count|pc|pcs)\b", re.I
)
_EMPTY_PARENS = re.compile(r"\(\s*\)")

#: Words that carry no identity. Dropped before signing so "Fresh House Salad"
#: and "Salad" are one dish.
STOPWORDS = {
    "a",
    "an",
    "and",
    "of",
    "on",
    "or",
    "the",
    "with",
    "w",
    "your",
    "our",
    "choice",
    "fresh",
    "freshly",
    "homemade",
    "house",
    "made",
    "served",
    "side",
    "style",
}


def normalize_name(raw: str) -> tuple[str, list[str]]:
    """Return ``(normalized_name, markers)`` for a scraped item name."""
    text = unicodedata.normalize("NFKD", raw or "")
    text = "".join(char for char in text if not unicodedata.combining(char))
    text = text.lower()
    text = re.sub(r"\bw/\s*", "with ", text)
    # "w/" is expanded rather than cut: what follows it changes the dish, so
    # "chicken with rice" must not collapse onto "chicken".
    text = text.replace("&", " and ")

    markers: list[str] = []
    for pattern, label in _COMPILED_MARKERS:
        if pattern.search(text):
            markers.append(label)
            text = pattern.sub(" ", text)

    text = _PAREN_MEASURE.sub(" ", text)
    text = _BARE_MEASURE.sub(" ", text)
    text = _EMPTY_PARENS.sub(" ", text)
    text = re.sub(r"[‐-―]", "-", text)
    text = re.sub(r"[^a-z0-9%+/]+", " ", text)
    text = re.sub(r"\s+", " ", text).strip(" -/")

    markers = sorted(set(markers))
    if markers:
        # Folded back in so that `normalized_name` is itself unique per
        # location: the client shows it in debug views and the test that
        # forbids duplicate (location, normalised name) pairs reads it.
        text = f"{text} ({', '.join(markers)})".strip()
    return text, markers


def _singular(token: str) -> str:
    if len(token) > 3 and token.endswith("ies"):
        return token[:-3] + "y"
    if len(token) > 3 and token.endswith("es") and not token.endswith("ses"):
        return token[:-2]
    if len(token) > 3 and token.endswith("s") and not token.endswith("ss"):
        return token[:-1]
    return token


def merge_key(normalized: str, markers: list[str]) -> str:
    """A word-order- and plural-insensitive signature of the dish.

    Sorting the tokens is what merges "Chicken Caesar Wrap" with "Caesar
    Chicken Wrap"; singularising merges "Chicken Tender" with "Chicken
    Tenders". Markers are appended rather than sorted in, so they can never be
    mistaken for a word of the name.
    """
    base = re.sub(r"\(.*?\)", " ", normalized)
    tokens = [_singular(token) for token in base.split() if token and token not in STOPWORDS]
    signature = "-".join(sorted(set(tokens))) or "unnamed"
    return f"{signature}|{'+'.join(sorted(set(markers)))}"


def food_id(location: DiningLocation, key: str) -> str:
    """A stable primary key: readable prefix, deterministic suffix.

    Derived purely from the location's external id and the merge key, so
    tomorrow's scrape re-derives the identical string and a logged meal keeps
    pointing at the right food. The hash is there because the readable prefix
    is truncated and lossy.
    """
    digest = hashlib.sha1(f"{location.external_id}|{key}".encode()).hexdigest()[:10]
    prefix = slugify(key.split("|")[0])[:48].strip("-") or "food"
    return f"{prefix}-{digest}"


# --------------------------------------------------------------------------
# Food / drink / condiment
# --------------------------------------------------------------------------

#: Drinks the feed files under food stations. The scraper has its own list for
#: deciding a *publication* is `misassigned`; this one decides per item and is
#: wider, because here a false positive only moves an item to the Beverages
#: station rather than discarding a whole menu.
DRINK_WORDS = [
    r"latte",
    r"mocha",
    r"cappuccino",
    r"macchiat",
    r"americano",
    r"espresso",
    r"cortado",
    r"flat white",
    r"affogato",
    r"coffee",
    r"cold brew",
    r"nitro",
    r"cafe au lait",
    r"\bchai\b",
    r"matcha",
    r"london fog",
    r"\btea\b",
    r"hot chocolate",
    r"\bcocoa\b",
    r"smoothie",
    r"\bshake\b",
    r"frappe",
    r"frappuccino",
    r"refresher",
    r"lemonade",
    r"\bsoda\b",
    r"\bcola\b",
    r"pepsi",
    r"\bcoke\b",
    r"sprite",
    r"starry",
    r"dr\.?\s*pepper",
    r"mountain dew",
    r"root beer",
    r"fanta",
    r"gatorade",
    r"powerade",
    r"\bjuice\b",
    r"\bwater\b",
    r"kombucha",
    r"horchata",
    r"agua fresca",
    r"\bslush",
    r"red bull",
    r"energy drink",
    r"\belixir\b",
    r"\bbrew\b",
    r"\bsteamer\b",
    r"hot tea",
    r"iced tea",
    r"\bbeverage\b",
    r"frappuccino",
    r"doubleshot",
    r"oatmilk",
    r"\b(blonde|dark|light|featured|house) roast\b",
    r"pike place",
]

#: Sauces, dressings and spreads: real items, but a condiment's macros belong
#: to the plate it goes on, and a tracker that lists them beside entrees makes
#: the Add Food screen useless.
CONDIMENT_WORDS = [
    r"dressing",
    r"vinaigrette",
    r"\bsauce\b",
    r"\bdip\b",
    r"dipping",
    r"\baioli\b",
    r"\bmayo\b",
    r"mayonnaise",
    r"ketchup",
    r"mustard",
    r"\bsyrup\b",
    r"\bjam\b",
    r"\bjelly\b",
    r"\bhoney\b",
    r"\bcreamer\b",
    r"sweetener",
    r"whipped cream",
    r"sour cream",
    r"\bsalsa\b",
    r"hot sauce",
    r"sriracha",
    r"\bseasoning\b",
    r"\bspread\b",
    r"\bbutter packet\b",
    r"\btopping\b",
    r"sprinkles",
    r"\brelish\b",
    r"\bpickles?\b",
]

DRINK_RE = re.compile("|".join(DRINK_WORDS), re.I)
CONDIMENT_RE = re.compile("|".join(CONDIMENT_WORDS), re.I)

#: Stations whose own name settles the question.
BEVERAGE_STATIONS = {
    "beverages",
    "beverage",
    "drinks",
    "drink",
    "refreshers",
    "craft your cup",
    "polite coffee",
    "coffee",
    "cold brew frozen shakes",
    "classic shakes",
    "specialty shakes",
    "exotic shake",
    "blended bowls",
    "smoothies",
    "hot beverages",
    "espresso bar",
}
CONDIMENT_STATIONS = {
    "dressings",
    "dipping sauces",
    "sauces",
    "condiments",
    "toppings",
    "extras",
}

#: Canonical stations the curated rows use for everything moved off a food
#: station, so "no drinks on food stations" is enforceable with one query.
BEVERAGE_STATION = "Beverages"
CONDIMENT_STATION = "Condiments"

_SMALL_PORTION = re.compile(r"\b(tbsp|tablespoon|tsp|teaspoon|ladle|packet|pump)\b", re.I)
_VOLUME_PORTION = re.compile(r"\b(\d+(?:\.\d+)?)\s*(fl\s*oz|floz|oz)\b", re.I)
#: "Blended Bowls" at Shake Smart is a drink station, but an acai bowl eaten
#: with a spoon is food; "Cinnamon Coffee Cake" is cake, not coffee. A name
#: that says what you chew wins over the station and over a drink keyword.
_FOOD_OVERRIDE = re.compile(
    r"\bbowl\b|\bparfait\b|\boatmeal\b|\bwrap\b|\bsandwich\b|\btoast\b|\bcake\b|\bcookie"
    r"|\bmuffin\b|\bscone\b|\bbagel\b|\bcroissant\b|\bpastr|\bdonut\b|\bdoughnut\b|\bpie\b"
    r"|\bbread\b|\bbrownie\b|\bsalad\b|\bburrito\b|\btaco\b|\bquesadilla\b|\bpizza\b"
    r"|\bkolache\b|\bbiscuit\b|\bmelt\b|\bsub\b|\bburger\b|\bbar\b",
    re.I,
)
#: A description that calls the item a beverage settles it. Several dishes at
#: Sbisa are named like sandwiches ("Design Building Special") and described as
#: "Iced Beverage with espresso, chocolate and spices".
_BEVERAGE_DESCRIPTION = re.compile(r"\b(beverage|drink|latte|espresso|brewed|smoothie)\b", re.I)


def classify_category(
    name: str,
    station: str,
    portion: str,
    publication_quality: str = MenuPublication.Quality.OK,
    description: str = "",
) -> str:
    """Food, drink or condiment for one scraped item."""
    station_key = (station or "").strip().lower()
    lowered = (name or "").lower()

    if station_key in CONDIMENT_STATIONS or CONDIMENT_RE.search(lowered):
        return CuratedFood.Category.CONDIMENT
    if _SMALL_PORTION.search(portion or ""):
        # A tablespoon of anything is a condiment however it is named.
        return CuratedFood.Category.CONDIMENT

    if _FOOD_OVERRIDE.search(lowered):
        return CuratedFood.Category.FOOD
    if DRINK_RE.search(lowered):
        return CuratedFood.Category.DRINK
    if _BEVERAGE_DESCRIPTION.search(description or ""):
        return CuratedFood.Category.DRINK
    if station_key in BEVERAGE_STATIONS:
        return CuratedFood.Category.DRINK

    if publication_quality == MenuPublication.Quality.MISASSIGNED:
        # The publication-level flag says this outlet's stations are a drink
        # list wearing food station names, so the station proves nothing and a
        # big liquid portion is the deciding evidence.
        volume = _VOLUME_PORTION.search(portion or "")
        if volume and float(volume.group(1)) >= 8:
            return CuratedFood.Category.DRINK

    return CuratedFood.Category.FOOD


def canonical_station(category: str, stations: list[str]) -> str:
    """The station a curated row is filed under.

    Drinks and condiments get a station of their own regardless of where the
    feed put them: that is the whole fix for the `misassigned` publications,
    where lattes arrive filed under "Pasta & Co.".
    """
    if category == CuratedFood.Category.DRINK:
        return BEVERAGE_STATION
    if category == CuratedFood.Category.CONDIMENT:
        return CONDIMENT_STATION
    usable = [station for station in stations if station and station.strip()]
    if not usable:
        return ""
    # Most frequent, ties broken alphabetically so the choice is deterministic.
    counts = Counter(usable)
    best = max(counts.items(), key=lambda pair: (pair[1], -ord(pair[0][0]), pair[0]))
    return sorted(station for station, count in counts.items() if count == best[1])[0]


# --------------------------------------------------------------------------
# Merging
# --------------------------------------------------------------------------

CORE_MACROS = ("calories", "protein_g", "fat_g", "carbs_g")
ALL_MACROS = nutrition.NUTRIENTS


@dataclass
class Group:
    """Every scraped row for one dish at one location."""

    location: DiningLocation
    key: str
    normalized_name: str
    markers: list[str]
    category: str
    items: list[MenuItem] = field(default_factory=list)
    appearances: list[tuple[MenuPublication, str, str]] = field(default_factory=list)

    @property
    def best(self) -> MenuItem:
        """The row whose nutrition we keep.

        Completeness first, because a row with four macros beats one with
        calories only; then a parseable portion, because it makes any estimate
        for the remaining fields better; then the longest ingredient text,
        which drives the allergen inference.
        """
        return max(
            self.items,
            key=lambda item: (
                sum(1 for field_name in ALL_MACROS if getattr(item, field_name) is not None),
                1 if nutrition.parse_portion_grams(item.portion) else 0,
                len(item.ingredients or ""),
                len(item.description or ""),
                item.id,
            ),
        )

    @property
    def display_name(self) -> str:
        """The most common raw spelling, shortest on a tie."""
        counts = Counter((item.name or "").strip() for item in self.items if (item.name or "").strip())
        if not counts:
            return self.normalized_name
        top = max(counts.values())
        return sorted((name for name, count in counts.items() if count == top), key=lambda n: (len(n), n))[0]


def group_publications(publications) -> dict[tuple[int, str], Group]:
    """Bucket every item of every publication by (location, merge key)."""
    groups: dict[tuple[int, str], Group] = {}
    for publication in publications:
        for item in publication.items.all():
            if not (item.name or "").strip():
                continue
            normalized, markers = normalize_name(item.name)
            if not normalized:
                continue
            category = classify_category(
                item.name,
                item.station,
                item.portion,
                publication.quality,
                item.description,
            )
            key = merge_key(normalized, markers)
            bucket = groups.get((publication.location_id, key))
            if bucket is None:
                bucket = Group(
                    location=publication.location,
                    key=key,
                    normalized_name=normalized,
                    markers=markers,
                    category=category,
                )
                groups[(publication.location_id, key)] = bucket
            bucket.items.append(item)
            bucket.appearances.append((publication, item.period or "", item.station or ""))
            # A dish seen as a drink in one period is a drink: the flagged
            # publications mislabel inconsistently, and the stricter reading
            # keeps lattes out of the entree list.
            if bucket.category == CuratedFood.Category.FOOD and category != CuratedFood.Category.FOOD:
                bucket.category = category
    return groups


# --------------------------------------------------------------------------
# One group -> one CuratedFood
# --------------------------------------------------------------------------


@dataclass
class Resolved:
    values: dict[str, float | None]
    provenance: dict[str, str]
    macro_source: str
    macro_confidence: str
    estimate: nutrition.MacroEstimate | None


_SOURCE_RANK = {MacroSource.MEASURED: 0, MacroSource.ESTIMATED: 1, MacroSource.UNKNOWN: 2}


def resolve_nutrition(group: Group) -> Resolved:
    """Fill in what the feed left blank, and record which is which."""
    best = group.best
    values: dict[str, float | None] = {name: getattr(best, name) for name in ALL_MACROS}
    provenance = {
        name: MacroSource.MEASURED if values[name] is not None else MacroSource.UNKNOWN
        for name in ALL_MACROS
    }

    estimate = None
    if any(values[name] is None for name in CORE_MACROS):
        estimate = nutrition.estimate(
            name=best.name,
            description=best.description,
            ingredients=best.ingredients,
            portion=best.portion,
        )
    if estimate is not None:
        for name in ALL_MACROS:
            if values[name] is None and estimate.values.get(name) is not None:
                values[name] = estimate.values[name]
                provenance[name] = MacroSource.ESTIMATED

    # The headline source is the *worst* of the four macros the client renders,
    # so a client that reads one field can never show an estimate as measured.
    worst = max((provenance[name] for name in CORE_MACROS), key=lambda value: _SOURCE_RANK[value])
    if worst == MacroSource.MEASURED:
        confidence = Confidence.HIGH
    elif worst == MacroSource.ESTIMATED:
        confidence = estimate.confidence if estimate else Confidence.LOW
    else:
        confidence = Confidence.NONE
    return Resolved(values, provenance, worst, confidence, estimate)


def _serving(group: Group) -> tuple[str, float | None]:
    best = group.best
    label = (best.portion or "").strip()
    if label in {"", "—", "-", "--"}:
        label = "1 serving"
    grams = nutrition.parse_portion_grams(best.portion)
    return label[:80], grams


def _search_text(name: str, station: str, description: str, ingredients: str) -> str:
    # Ingredients are truncated: the long statements are mostly additives that
    # match everything and would make every query look like a hit.
    return " ".join(
        part for part in (name, station, description[:200], (ingredients or "")[:200]) if part
    ).lower()


@dataclass
class RunStats:
    items_in: int = 0
    groups: int = 0
    foods: int = 0
    drinks: int = 0
    condiments: int = 0
    measured: int = 0
    estimated: int = 0
    unknown: int = 0
    tagged: int = 0
    allergens_declared: int = 0
    allergens_inferred: int = 0
    allergens_unknown: int = 0
    entries: int = 0
    dates: list[str] = field(default_factory=list)

    def merge(self, other: "RunStats") -> None:
        for name in (
            "items_in",
            "groups",
            "foods",
            "drinks",
            "condiments",
            "measured",
            "estimated",
            "unknown",
            "tagged",
            "allergens_declared",
            "allergens_inferred",
            "allergens_unknown",
            "entries",
        ):
            setattr(self, name, getattr(self, name) + getattr(other, name))
        self.dates.extend(other.dates)


class _Rollback(Exception):
    """Raised to unwind a --dry-run transaction once the counting is done."""


def curate_dates(dates: list[date_type], dry_run: bool = False) -> RunStats:
    """Curate the given menu dates. Re-running changes nothing."""
    stats = RunStats()
    try:
        with transaction.atomic():
            for day in dates:
                stats.merge(_curate_one_date(day))
            _refresh_appearance_windows()
            if dry_run:
                raise _Rollback
    except _Rollback:
        pass
    return stats


def _curate_one_date(day: date_type) -> RunStats:
    stats = RunStats(dates=[day.isoformat()])
    publications = list(
        MenuPublication.objects.filter(date=day)
        .select_related("location")
        .prefetch_related("items")
    )
    groups = group_publications(publications)
    stats.items_in = sum(len(group.items) for group in groups.values())
    stats.groups = len(groups)

    kept_food_ids: list[str] = []
    for (location_id, key), group in groups.items():
        food, resolved, profile = _upsert_food(group, key)
        kept_food_ids.append(food.pk)

        if group.category == CuratedFood.Category.DRINK:
            stats.drinks += 1
        elif group.category == CuratedFood.Category.CONDIMENT:
            stats.condiments += 1
        else:
            stats.foods += 1
        if resolved.macro_source == MacroSource.MEASURED:
            stats.measured += 1
        elif resolved.macro_source == MacroSource.ESTIMATED:
            stats.estimated += 1
        else:
            stats.unknown += 1
        if profile.dietary_tags or profile.allergens:
            stats.tagged += 1
        if profile.confidence == "declared":
            stats.allergens_declared += 1
        elif profile.confidence == "inferred":
            stats.allergens_inferred += 1
        else:
            stats.allergens_unknown += 1

        stats.entries += _write_appearances(group, food, day)

    # Appearances for this date that no longer correspond to a curated group
    # (a renamed dish, a re-scraped menu) would otherwise linger and show up
    # on the menu endpoint.
    CuratedMenuEntry.objects.filter(date=day).exclude(food_id__in=kept_food_ids).delete()
    return stats


def _upsert_food(group: Group, key: str):
    resolved = resolve_nutrition(group)
    best = group.best
    source_tags = sorted({tag for item in group.items for tag in (item.tags or []) if tag})
    profile = dietary.classify(source_tags, best.ingredients, resolved.values)
    station = canonical_station(group.category, [item.station for item in group.items])
    serving_label, serving_grams = _serving(group)
    if serving_grams is None and resolved.estimate is not None:
        serving_grams = resolved.estimate.serving_grams
    price, basis, note = pricing.price_for(
        group.location,
        group.display_name,
        station,
        group.category,
        resolved.values["calories"],
    )

    defaults = {
        "location": group.location,
        "name": group.display_name[:300],
        "normalized_name": group.normalized_name[:300],
        "merge_key": key[:320],
        "description": best.description or "",
        "ingredients": best.ingredients or "",
        "category": group.category,
        "station": station,
        "stations": sorted({item.station for item in group.items if item.station}),
        "periods": sorted({item.period for item in group.items if item.period}),
        "serving_label": serving_label,
        "serving_grams": serving_grams,
        "macro_source": resolved.macro_source,
        "macro_confidence": resolved.macro_confidence,
        "macro_provenance": dict(resolved.provenance),
        "price": price,
        "price_basis": basis,
        "price_note": note[:200],
        "dietary_tags": profile.dietary_tags,
        "allergens": profile.allergens,
        "allergens_possible": profile.allergens_possible,
        "allergen_confidence": profile.confidence,
        "source_tags": source_tags,
        "search_text": _search_text(
            group.display_name, station, best.description or "", best.ingredients or ""
        ),
    }
    defaults.update({name: resolved.values[name] for name in ALL_MACROS})

    food, _ = CuratedFood.objects.update_or_create(
        pk=food_id(group.location, key), defaults=defaults
    )
    _sync_tag_rows(food, profile)

    if resolved.estimate is not None and resolved.macro_source == MacroSource.ESTIMATED:
        NutritionEstimate.objects.update_or_create(
            food=food,
            defaults={
                "method": resolved.estimate.method,
                "confidence": resolved.estimate.confidence,
                "assumed_serving_grams": resolved.estimate.serving_grams,
                "components": resolved.estimate.components,
                "basis": resolved.estimate.basis,
            },
        )
    else:
        # A dish that started out estimated and now publishes real numbers
        # must not keep an orphaned explanation of the old guess.
        NutritionEstimate.objects.filter(food=food).delete()

    return food, resolved, profile


def _sync_tag_rows(food: CuratedFood, profile: dietary.DietaryProfile) -> None:
    """Mirror the JSON tag columns into FoodTag so the API can filter on them."""
    wanted = {
        *((FoodTag.Kind.DIETARY, tag) for tag in profile.dietary_tags),
        *((FoodTag.Kind.ALLERGEN, tag) for tag in profile.allergens),
        *((FoodTag.Kind.ALLERGEN_POSSIBLE, tag) for tag in profile.allergens_possible),
    }
    existing = {(row.kind, row.value): row for row in food.tag_rows.all()}
    for kind, value in wanted - set(existing):
        FoodTag.objects.create(food=food, kind=kind, value=value)
    stale = [row.pk for pair, row in existing.items() if pair not in wanted]
    if stale:
        FoodTag.objects.filter(pk__in=stale).delete()


def _write_appearances(group: Group, food: CuratedFood, day: date_type) -> int:
    wanted = set()
    for publication, period, station in group.appearances:
        wanted.add(
            (
                publication.pk,
                period,
                CONDIMENT_STATION
                if group.category == CuratedFood.Category.CONDIMENT
                else (BEVERAGE_STATION if group.category == CuratedFood.Category.DRINK else station),
            )
        )
    existing = {
        (entry.publication_id, entry.period, entry.station): entry
        for entry in CuratedMenuEntry.objects.filter(food=food, date=day)
    }
    for triple in wanted - set(existing):
        CuratedMenuEntry.objects.create(
            publication_id=triple[0], food=food, date=day, period=triple[1], station=triple[2]
        )
    for triple, entry in existing.items():
        if triple not in wanted:
            entry.delete()
    return len(wanted)


def _refresh_appearance_windows() -> None:
    """Recompute times_seen / first_seen / last_seen / on_menu from the joins.

    Derived from the appearance rows rather than incremented, which is what
    makes a re-run a no-op instead of doubling every counter.
    """
    latest = CuratedMenuEntry.objects.aggregate(day=Max("date"))["day"]
    rows = CuratedMenuEntry.objects.values("food_id").annotate(
        seen=Count("id"), first=Min("date"), last=Max("date")
    )
    by_food = {row["food_id"]: row for row in rows}

    updates = []
    for food in CuratedFood.objects.all().only(
        "id", "times_seen", "first_seen", "last_seen", "on_menu"
    ):
        row = by_food.get(food.pk)
        seen = row["seen"] if row else 0
        first = row["first"] if row else None
        last = row["last"] if row else None
        on_menu = bool(latest and last == latest)
        if (food.times_seen, food.first_seen, food.last_seen, food.on_menu) == (
            seen,
            first,
            last,
            on_menu,
        ):
            continue
        food.times_seen = seen
        food.first_seen = first
        food.last_seen = last
        food.on_menu = on_menu
        updates.append(food)
    if updates:
        CuratedFood.objects.bulk_update(
            updates, ["times_seen", "first_seen", "last_seen", "on_menu"], batch_size=500
        )


def available_dates() -> list[date_type]:
    # order_by() cleared first: MenuPublication.Meta orders by location name as
    # well, and that trailing column defeats the DISTINCT, which would hand
    # back one row per publication instead of one per date.
    return sorted(
        MenuPublication.objects.order_by().values_list("date", flat=True).distinct()
    )
