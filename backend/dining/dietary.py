"""Dietary tags and allergens, in the vocabulary the app already speaks.

The client's filter chips come from ``store/dietary.ts`` -- `DIETARY_OPTIONS`
and `ALLERGY_OPTIONS`. Everything this module emits is one of those exact
strings, so a saved profile's "Tree Nuts" matches a food's "Tree Nuts" with no
translation layer anywhere in between. The two lists are mirrored in
`DIETARY_VOCABULARY` / `ALLERGEN_VOCABULARY` below and a test asserts the
mirror still matches the TypeScript, which is the only way a drift gets caught
across the API boundary.

The rule that drives the design: **absence of evidence is not "free of".**
Dine On Campus tags are patchy -- some outlets declare nine allergens, some
declare none -- so an item with no peanut tag may be a peanut-free salad or an
untagged satay. Three confidence levels keep those apart:

* ``declared``  -- the location published allergen tags for this item, so a
  tag that is missing is meaningfully missing.
* ``inferred``  -- no tags, but an ingredient statement we could read. Only
  positive findings are reported; nothing is declared free of anything.
* ``unknown``   -- neither. `allergens` is empty because we know nothing, and
  the API says so rather than letting an empty list read as "safe".

Exclusion-style tags (Gluten-Free, Dairy-Free, Nut-Free) are therefore only
ever emitted at ``declared`` confidence.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field

#: Mirror of DIETARY_OPTIONS in frontend/aggie-meal-prep/store/dietary.ts.
DIETARY_VOCABULARY = [
    "Vegetarian",
    "Vegan",
    "Eggetarian",
    "Jain",
    "Chickenatarian",
    "Pescatarian",
    "Flexitarian",
    "No Beef",
    "No Pork",
    "No Red Meat",
    "Halal",
    "Kosher",
    "High Protein",
    "Low Carb",
    "Keto",
    "Paleo",
    "Mediterranean",
    "Low Sodium",
    "Low FODMAP",
    "Diabetic-Friendly",
    "Heart-Healthy",
    "Gluten-Free",
    "Dairy-Free",
    "Nut-Free",
    "Sugar-Free",
    "No Fried Food",
    "No Caffeine",
    "No Alcohol",
]

#: Mirror of ALLERGY_OPTIONS in frontend/aggie-meal-prep/store/dietary.ts.
ALLERGEN_VOCABULARY = [
    "Peanuts",
    "Tree Nuts",
    "Dairy",
    "Eggs",
    "Fish",
    "Shellfish",
    "Soy",
    "Wheat",
    "Sesame",
    "Gluten",
    "Corn",
    "Mustard",
    "Celery",
    "Lupin",
    "Molluscs",
    "Sulfites",
    "Gelatin",
    "Nightshades",
    "Avocado",
    "Banana",
    "Kiwi",
    "Mango",
    "Strawberry",
    "Garlic",
    "Onion",
    "Coconut",
    "Pork",
    "Beef",
    "Yeast",
    "MSG",
]

#: Dine On Campus allergen tag -> app vocabulary. One source tag can mean two
#: app allergens ("Shellfish - Mollusk" is both), hence the tuples. Tags the
#: app has no chip for (Mushroom, Orange, Tomato beyond nightshades) are
#: dropped rather than invented: an allergen the client cannot filter on is
#: noise in the payload.
SOURCE_ALLERGEN_MAP: dict[str, tuple[str, ...]] = {
    "milk": ("Dairy",),
    "egg": ("Eggs",),
    "eggs": ("Eggs",),
    "wheat": ("Wheat",),
    "gluten": ("Gluten",),
    "soy": ("Soy",),
    "soybean": ("Soy",),
    "sesame": ("Sesame",),
    "peanut": ("Peanuts",),
    "peanuts": ("Peanuts",),
    "tree nuts": ("Tree Nuts",),
    "fish": ("Fish",),
    "shellfish": ("Shellfish",),
    "shellfish - mollusk": ("Shellfish", "Molluscs"),
    "shellfish - crustacean": ("Shellfish",),
    "mollusk": ("Molluscs",),
    "celery": ("Celery",),
    "mustard": ("Mustard",),
    "sulphites": ("Sulfites",),
    "sulfites": ("Sulfites",),
    "msg": ("MSG",),
    "pork": ("Pork",),
    "beef": ("Beef",),
    "onion": ("Onion",),
    "garlic": ("Garlic",),
    "strawberry": ("Strawberry",),
    "banana": ("Banana",),
    "kiwi": ("Kiwi",),
    "mango": ("Mango",),
    "avocado": ("Avocado",),
    "coconut": ("Coconut",),
    "corn": ("Corn",),
    "gelatin": ("Gelatin",),
    "lupin": ("Lupin",),
    "yeast": ("Yeast",),
    "tomato": ("Nightshades",),
    "nightshade": ("Nightshades",),
    "lupine": ("Lupin",),
}

#: Source tags that are dietary claims rather than allergens.
SOURCE_DIETARY_MAP: dict[str, tuple[str, ...]] = {
    "vegetarian": ("Vegetarian",),
    "vegan": ("Vegan", "Vegetarian"),
    "avoiding gluten": ("Gluten-Free",),
    "gluten free": ("Gluten-Free",),
    "halal": ("Halal",),
    "kosher": ("Kosher",),
    "good source of protein": ("High Protein",),
}

#: Ingredient keywords, for items with no declared tags at all. Deliberately
#: broad on the allergen side: a false positive costs a student one food they
#: could have eaten, a false negative costs them an allergic reaction.
INGREDIENT_ALLERGENS: list[tuple[str, str]] = [
    (r"\bpeanut", "Peanuts"),
    (r"almond|cashew|pecan|walnut|hazelnut|filbert|pistachio|macadamia|brazil nut|pine nut", "Tree Nuts"),
    (r"\bmilk\b|butter|cheese|cream|yogurt|whey|casein|ghee|custard", "Dairy"),
    (r"\begg\b|\beggs\b|albumen|mayonnaise|\bmayo\b|meringue", "Eggs"),
    (r"\bfish\b|anchov|tuna|salmon|cod\b|tilapia|halibut|worcestershire", "Fish"),
    (r"shrimp|prawn|crab|lobster|crawfish|langostino", "Shellfish"),
    (r"clam|mussel|oyster|scallop|squid|calamari|octopus|snail", "Molluscs"),
    (r"\bsoy\b|soybean|soya|tofu|edamame|tempeh|miso", "Soy"),
    (r"\bwheat\b|semolina|durum|farina|spelt|couscous", "Wheat"),
    (r"\bwheat\b|barley|\brye\b|malt\b|gluten|\bflour\b|bread|bun\b|tortilla|pasta|noodle", "Gluten"),
    (r"sesame|tahini|benne", "Sesame"),
    (r"\bcorn\b|cornstarch|corn syrup|masa|hominy|polenta|maize", "Corn"),
    (r"mustard", "Mustard"),
    (r"celery", "Celery"),
    (r"sulphite|sulfite|sulfur dioxide", "Sulfites"),
    (r"gelatin", "Gelatin"),
    (r"tomato|\bpotato\b|bell pepper|paprika|eggplant|cayenne|chili pepper", "Nightshades"),
    (r"avocado|guacamole", "Avocado"),
    (r"banana|plantain", "Banana"),
    (r"\bkiwi", "Kiwi"),
    (r"\bmango", "Mango"),
    (r"strawberr", "Strawberry"),
    (r"garlic", "Garlic"),
    (r"onion|shallot|scallion|leek|chive", "Onion"),
    (r"coconut", "Coconut"),
    (r"\bpork\b|bacon|ham\b|prosciutto|chorizo|pancetta|lard", "Pork"),
    (r"\bbeef\b|steak|brisket|\bveal\b", "Beef"),
    (r"\byeast\b", "Yeast"),
    (r"monosodium glutamate|\bmsg\b", "MSG"),
]

_COMPILED_INGREDIENT_ALLERGENS = [(re.compile(p, re.I), a) for p, a in INGREDIENT_ALLERGENS]

#: FDA's "low sodium" threshold per serving, 21 CFR 101.61.
LOW_SODIUM_MG = 140
#: "High protein" here means a serving a lifter would count: 20 g, or a fifth
#: of a 100 g-protein day. Not the FDA's %DV claim, which lets a 90 kcal
#: yoghurt qualify.
HIGH_PROTEIN_G = 20
LOW_CARB_G = 15
KETO_CARB_G = 10


@dataclass
class DietaryProfile:
    dietary_tags: list[str] = field(default_factory=list)
    allergens: list[str] = field(default_factory=list)
    allergens_possible: list[str] = field(default_factory=list)
    confidence: str = "unknown"


def _canonical(tag: str) -> tuple[str, bool]:
    """Split a source tag into its name and whether it was a "may contain".

    Dine On Campus marks traces with a trailing asterisk ("Celery*"), which is
    the difference between "contains celery" and "made on shared equipment".
    """
    cleaned = tag.strip()
    possible = cleaned.endswith("*")
    cleaned = cleaned.rstrip("*").strip()
    # "Tree Nuts (Almond, Pecan)" and "Fish (Tuna)" are the same allergen with
    # the species spelled out.
    cleaned = re.sub(r"\s*\(.*\)\s*$", "", cleaned)
    return cleaned.lower(), possible


def classify(
    source_tags: list[str] | None,
    ingredients: str = "",
    macros: dict | None = None,
) -> DietaryProfile:
    """Map one item's tags, ingredients and macros onto the app's vocabulary."""
    source_tags = [tag for tag in (source_tags or []) if tag and tag.strip()]
    contains: list[str] = []
    possible: list[str] = []
    dietary: list[str] = []
    saw_allergen_vocabulary = False

    for tag in source_tags:
        name, is_possible = _canonical(tag)
        if name in SOURCE_DIETARY_MAP:
            for mapped in SOURCE_DIETARY_MAP[name]:
                if mapped not in dietary:
                    dietary.append(mapped)
            continue
        mapped_allergens = SOURCE_ALLERGEN_MAP.get(name)
        if mapped_allergens is None:
            continue
        saw_allergen_vocabulary = True
        bucket = possible if is_possible else contains
        for allergen in mapped_allergens:
            if allergen not in bucket:
                bucket.append(allergen)

    if saw_allergen_vocabulary:
        confidence = "declared"
    elif ingredients.strip():
        confidence = "inferred"
        for pattern, allergen in _COMPILED_INGREDIENT_ALLERGENS:
            if pattern.search(ingredients) and allergen not in contains:
                contains.append(allergen)
    else:
        confidence = "unknown"

    # A tag can land in both buckets when one period declares the allergen and
    # another only warns about traces. "Contains" is the stronger claim.
    possible = [allergen for allergen in possible if allergen not in contains]

    dietary.extend(_macro_tags(macros or {}))
    if confidence == "declared":
        dietary.extend(_free_from_tags(contains, possible))

    ordered_dietary = [tag for tag in DIETARY_VOCABULARY if tag in dietary]
    return DietaryProfile(
        dietary_tags=ordered_dietary,
        allergens=[a for a in ALLERGEN_VOCABULARY if a in contains],
        allergens_possible=[a for a in ALLERGEN_VOCABULARY if a in possible],
        confidence=confidence,
    )


def _macro_tags(macros: dict) -> list[str]:
    """Tags that follow from the numbers, so they hold for estimates too."""
    tags: list[str] = []
    kcal = macros.get("calories")
    protein = macros.get("protein_g")
    fat = macros.get("fat_g")
    carbs = macros.get("carbs_g")
    sodium = macros.get("sodium_mg")

    if protein is not None and protein >= HIGH_PROTEIN_G:
        tags.append("High Protein")
    if carbs is not None and carbs <= LOW_CARB_G:
        tags.append("Low Carb")
        if carbs <= KETO_CARB_G and fat is not None and kcal and (fat * 9) / kcal >= 0.6:
            tags.append("Keto")
    if sodium is not None and sodium <= LOW_SODIUM_MG:
        tags.append("Low Sodium")
    return tags


def _free_from_tags(contains: list[str], possible: list[str]) -> list[str]:
    """Only reachable at ``declared`` confidence -- see the module docstring."""
    flagged = set(contains) | set(possible)
    tags = []
    if not flagged & {"Gluten", "Wheat"}:
        tags.append("Gluten-Free")
    if "Dairy" not in flagged:
        tags.append("Dairy-Free")
    if not flagged & {"Peanuts", "Tree Nuts"}:
        tags.append("Nut-Free")
    return tags
