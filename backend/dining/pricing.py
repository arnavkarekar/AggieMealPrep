"""A price for every curated food, and an honest label for where it came from.

Dine On Campus publishes no prices at all, and the client's `FoodItem` wants
`price: number`. So every price here is modelled. There are two models,
because TAMU dining has two economics:

* **All-you-care-to-eat halls** (The Commons, Sbisa, Duncan -- the
  "Dining Halls (All-You-Care-To-Eat)" area, which is also the set where
  `pays_with_meal_swipe` is true and the cuisine is "Buffet"). A plate has no
  price; a *visit* costs one meal swipe. So an item's price is a modelled
  **share of that swipe**, apportioned by calories: a 600 kcal entree is most
  of a visit, a 90 kcal side is a tenth of one. `price_basis` says
  ``swipe_share`` and the client should present it as a share, not a till
  price.
* **Retail outlets** (Panda Express, Chick-fil-A, the subs counters) are a la
  carte and take dining dollars. Their prices are estimated from the dish
  category against a board of current TAMU-plausible retail prices.
  `price_basis` says ``retail_estimate``.

Every number below is an assumption, listed in docs/MENUS.md so it can be
replaced with real prices (a POS export, or a term's worth of photographed
menu boards) without touching this logic.
"""

from __future__ import annotations

import re
from decimal import ROUND_HALF_UP, Decimal

from .models import CuratedFood, DiningLocation

#: Assumed cash price of one meal swipe, 2026-27 academic year. TAMU publishes
#: block plans rather than a per-meal rate, so this is the plan cost divided by
#: its block size, rounded to the nearest quarter. ASSUMPTION.
MEAL_SWIPE_USD = Decimal("11.50")

#: Assumed calories a student takes on one dining-hall visit. Used as the
#: denominator for the swipe share, so the shares of a typical plate
#: (entree + starch + vegetable + dessert) add up to about one swipe.
VISIT_KCAL = 900.0

#: Floor and ceiling on a share, so a 20 kcal garnish is not free and a
#: 1 400 kcal platter does not cost two swipes.
MIN_SHARE = Decimal("0.60")

#: Retail price board. (regex over the dish name and station, price). First
#: match wins. ASSUMPTIONS, chosen to sit inside the range seen on campus
#: boards in 2026: subs and bowls around nine dollars, sides around three.
RETAIL_PRICES: list[tuple[str, str]] = [
    (r"\bcombo|\bplate\b|\bplatter\b|\bmeal\b", "11.49"),
    (r"\b(entree|bigger plate|bowl)\b", "9.49"),
    (r"\b(burrito|quesadilla|burger|cheeseburger|sandwich|sub|hoagie|panini|club|melt|cubano)\b", "8.99"),
    (r"\bwrap\b", "8.49"),
    (r"\b(salad|greens)\b", "7.99"),
    (r"\b(tender|nugget|strip)s?\b", "7.49"),
    (r"\b(shake|smoothie|frappe|blended)\b", "6.49"),
    (r"\b(pizza|slice|flatbread)\b", "4.49"),
    (r"\b(parfait|oatmeal|bagel|kolache|croissant|biscuit|taco)\b", "4.29"),
    (r"\b(latte|cappuccino|mocha|chai|matcha|cortado|macchiat|cold brew|americano)\b", "4.99"),
    (r"\b(coffee|tea|refresher|lemonade|soda|juice|water)\b", "2.99"),
    (r"\b(fries|chips|side|sides|rice|beans|vegetable|fruit)\b", "3.29"),
    (r"\b(cookie|brownie|cake|donut|doughnut|pastry|pastries|dessert|treat)\b", "3.49"),
]

_COMPILED_RETAIL = [(re.compile(pattern, re.I), Decimal(price)) for pattern, price in RETAIL_PRICES]

#: Fallbacks when nothing on the board matches, by category.
RETAIL_FALLBACK = {
    CuratedFood.Category.FOOD: Decimal("7.99"),
    CuratedFood.Category.DRINK: Decimal("3.49"),
    CuratedFood.Category.CONDIMENT: Decimal("0.00"),
}

#: Area name Dine On Campus uses for the buffet halls.
AYCTE_AREA = "Dining Halls (All-You-Care-To-Eat)"


def is_all_you_care_to_eat(location: DiningLocation) -> bool:
    """True for the buffet halls, where a plate has no individual price.

    The area string is the primary signal because it is what the feed is
    actually consistent about. `pays_with_meal_swipe` alone is not enough:
    several retail outlets in the food halls take a swipe as an equivalency
    trade and still charge a la carte for anything else.
    """
    if (location.area or "").strip() == AYCTE_AREA:
        return True
    buffet = any("buffet" in str(cuisine).lower() for cuisine in location.cuisines or [])
    return bool(location.pays_with_meal_swipe) and buffet


def _money(value: Decimal) -> Decimal:
    return value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def price_for(
    location: DiningLocation,
    name: str,
    station: str,
    category: str,
    calories: float | None,
) -> tuple[Decimal | None, str, str]:
    """Return ``(price, basis, note)`` for one curated food."""
    if category == CuratedFood.Category.CONDIMENT:
        # Dressings, sauces and syrups are free at the point of service in both
        # models, and charging for them would quietly inflate a day's spend.
        return Decimal("0.00"), CuratedFood.PriceBasis.RETAIL_ESTIMATE, "Included; no separate charge."

    if is_all_you_care_to_eat(location):
        if calories is None:
            # No calories means no basis for apportioning. A quarter of a swipe
            # is the flat "one of four things on the tray" assumption.
            price = _money(MEAL_SWIPE_USD / 4)
            note = (
                f"Modelled share of an assumed ${MEAL_SWIPE_USD} meal swipe: "
                "a flat quarter, because this item's calories are unknown."
            )
        else:
            share = Decimal(str(min(max(calories / VISIT_KCAL, 0.0), 1.0)))
            price = max(_money(MEAL_SWIPE_USD * share), MIN_SHARE)
            note = (
                f"Modelled share of an assumed ${MEAL_SWIPE_USD} meal swipe: "
                f"{calories:.0f} kcal of an assumed {VISIT_KCAL:.0f} kcal visit. "
                "All-you-care-to-eat, so this is not a till price."
            )
        return price, CuratedFood.PriceBasis.SWIPE_SHARE, note

    haystack = f"{name} {station}"
    for pattern, price in _COMPILED_RETAIL:
        if pattern.search(haystack):
            return (
                _money(price),
                CuratedFood.PriceBasis.RETAIL_ESTIMATE,
                "Estimated a la carte price for this kind of item; not published by the outlet.",
            )
    return (
        _money(RETAIL_FALLBACK.get(category, Decimal("7.99"))),
        CuratedFood.PriceBasis.RETAIL_ESTIMATE,
        "Estimated a la carte price from the category average; not published by the outlet.",
    )
