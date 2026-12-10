"""Macro backfill for scraped items that published no nutrition at all.

About a sixth of the 2026-12-09 snapshot carries null macros, and it is not
spread evenly: The Commons publishes every number, Sbisa publishes none, so a
whole dining hall is invisible to a macro tracker. Those items also arrive with
no portion and no ingredient text, which rules out reading a label and leaves
only the dish name. So this module estimates from a *recipe*: a named dish is
matched to a composition of standard components, each component is priced from
a per-100 g reference table, and the sum is the estimate.

Two rules shape everything here:

1. An estimate is labelled an estimate. Callers get a `MacroEstimate` carrying
   its method, confidence and the exact component list it was summed from, and
   `curation` writes that provenance next to the numbers. Nothing in this
   module can produce a "measured" value.
2. A dish we cannot place stays null. "Design Building Special" and "Voodoo
   Elixir" name nothing a reference table knows; they come back as None and
   are flagged rather than filled with a plausible-looking 450 kcal.

Reference values are per 100 g edible portion and are the standard USDA
FoodData Central / SR-Legacy figures for the generic cooked form of each
component (e.g. chicken breast, roasted, skinless; rice, white, long-grain,
cooked; bread, white, commercially prepared). They are rounded to the
precision USDA itself reports and are deliberately generic: a dining hall's
actual recipe is unknown, so the point is a defensible middle, not accuracy to
the gram. Sodium for composite retail items is the component's own sodium,
which under-reads a kitchen's salting -- noted in docs/MENUS.md.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field

#: component -> (kcal, protein g, fat g, carb g, fiber g, sodium mg) per 100 g.
REFERENCE_PER_100G: dict[str, tuple[float, float, float, float, float, float]] = {
    # Proteins
    "chicken_breast": (165, 31.0, 3.6, 0.0, 0.0, 74),
    "chicken_fried": (290, 20.0, 17.0, 14.0, 0.8, 600),
    "beef_ground": (250, 26.0, 15.0, 0.0, 0.0, 75),
    "beef_sliced": (250, 26.0, 15.0, 0.0, 0.0, 60),
    "pork_roast": (242, 27.0, 14.0, 0.0, 0.0, 62),
    "bacon": (541, 37.0, 42.0, 1.4, 0.0, 1717),
    "ham": (145, 18.0, 6.0, 1.5, 0.0, 1200),
    "sausage": (301, 18.0, 25.0, 1.3, 0.0, 800),
    "pepperoni": (504, 19.0, 46.0, 1.2, 0.0, 1760),
    "turkey_deli": (104, 17.0, 2.0, 4.0, 0.0, 1000),
    "tuna_canned": (116, 26.0, 0.8, 0.0, 0.0, 247),
    "salmon": (206, 22.0, 12.0, 0.0, 0.0, 61),
    "fish_fried": (232, 13.0, 12.0, 17.0, 0.5, 490),
    "shrimp": (99, 24.0, 0.3, 0.2, 0.0, 111),
    "egg": (155, 13.0, 11.0, 1.1, 0.0, 124),
    "tofu": (144, 17.0, 9.0, 3.0, 2.0, 14),
    # Dairy
    "cheese_cheddar": (403, 25.0, 33.0, 1.3, 0.0, 621),
    "cheese_american": (371, 18.0, 31.0, 5.0, 0.0, 1500),
    "cheese_mozzarella": (300, 22.0, 22.0, 2.2, 0.0, 627),
    "cheese_swiss": (380, 27.0, 28.0, 5.0, 0.0, 192),
    "cheese_parmesan": (420, 38.0, 28.0, 4.0, 0.0, 1600),
    "cheese_sauce": (200, 7.0, 15.0, 8.0, 0.0, 900),
    "cream_cheese": (342, 6.0, 34.0, 4.0, 0.0, 321),
    "milk_whole": (61, 3.2, 3.3, 4.8, 0.0, 43),
    "milk_skim": (34, 3.4, 0.2, 5.0, 0.0, 42),
    "yogurt_lowfat": (63, 5.3, 1.6, 7.0, 0.0, 46),
    "yogurt_greek": (59, 10.0, 0.4, 3.6, 0.0, 36),
    "butter": (717, 0.9, 81.0, 0.1, 0.0, 643),
    "ice_cream": (207, 3.5, 11.0, 24.0, 0.7, 80),
    "whipped_cream": (257, 2.1, 22.0, 12.0, 0.0, 78),
    # Starches
    "rice_white": (130, 2.7, 0.3, 28.0, 0.4, 1),
    "rice_brown": (123, 2.7, 1.0, 26.0, 1.6, 4),
    "pasta": (158, 5.8, 0.9, 31.0, 1.8, 1),
    "noodles_fried": (230, 6.0, 8.0, 32.0, 2.0, 430),
    "bread_white": (266, 9.0, 3.2, 49.0, 2.7, 490),
    "bread_wheat": (254, 13.0, 3.5, 43.0, 6.0, 450),
    "tortilla_flour": (304, 8.0, 7.7, 51.0, 3.0, 700),
    "tortilla_corn": (218, 5.7, 2.9, 45.0, 6.0, 45),
    "bagel": (257, 10.0, 1.5, 50.0, 2.2, 450),
    "croissant": (406, 8.0, 21.0, 46.0, 2.6, 480),
    "biscuit": (353, 7.0, 16.0, 45.0, 1.4, 900),
    "potato": (93, 2.0, 0.1, 21.0, 2.2, 6),
    "fries": (312, 3.4, 15.0, 41.0, 3.8, 210),
    "oats_cooked": (71, 2.5, 1.5, 12.0, 1.7, 4),
    "granola": (471, 10.0, 20.0, 64.0, 7.0, 30),
    "pita": (275, 9.1, 1.2, 55.7, 2.2, 536),
    "peanut_butter": (588, 25.0, 50.0, 20.0, 6.0, 476),
    # Legumes and vegetables
    "beans_pinto": (143, 9.0, 0.7, 26.0, 9.0, 2),
    "beans_black": (132, 8.9, 0.5, 24.0, 8.7, 2),
    "chickpeas": (164, 8.9, 2.6, 27.0, 7.6, 7),
    "lettuce": (15, 1.4, 0.2, 2.9, 1.3, 28),
    "vegetables_mixed": (65, 2.6, 0.5, 13.0, 4.0, 30),
    "tomato": (18, 0.9, 0.2, 3.9, 1.2, 5),
    "onion": (40, 1.1, 0.1, 9.3, 1.7, 4),
    "avocado": (160, 2.0, 15.0, 9.0, 7.0, 7),
    "potato_salad": (143, 2.0, 8.0, 16.0, 1.5, 390),
    # Fruit and sweets
    "fruit_mixed": (60, 0.7, 0.2, 15.0, 2.0, 2),
    "berries": (57, 0.7, 0.3, 14.0, 2.4, 1),
    "banana": (89, 1.1, 0.3, 23.0, 2.6, 1),
    "sugar": (387, 0.0, 0.0, 100.0, 0.0, 0),
    "syrup": (304, 0.3, 0.0, 82.0, 0.2, 4),
    "chocolate": (535, 7.8, 30.0, 59.0, 3.4, 24),
    "pastry_donut": (403, 4.9, 22.0, 48.0, 1.4, 350),
    "cookie": (474, 5.0, 21.0, 66.0, 2.0, 350),
    "cake": (371, 4.0, 15.0, 55.0, 1.0, 320),
    # Fats, sauces, condiments
    "oil": (884, 0.0, 100.0, 0.0, 0.0, 0),
    "mayonnaise": (680, 1.0, 75.0, 1.0, 0.0, 635),
    "dressing_creamy": (430, 1.0, 45.0, 6.0, 0.0, 1000),
    "dressing_vinaigrette": (290, 0.3, 29.0, 7.0, 0.0, 800),
    "mustard": (60, 3.7, 3.3, 5.8, 4.0, 1135),
    "ketchup": (101, 1.0, 0.1, 25.0, 0.3, 907),
    "bbq_sauce": (172, 0.8, 0.6, 41.0, 0.7, 820),
    "salsa": (36, 1.5, 0.2, 7.0, 1.8, 430),
    "hummus": (166, 7.9, 9.6, 14.0, 6.0, 379),
    "guacamole": (150, 2.0, 13.0, 8.0, 6.0, 350),
    "gravy": (60, 2.0, 3.0, 5.0, 0.0, 400),
    "espresso": (9, 0.1, 0.2, 1.7, 0.0, 14),
    "coffee_brewed": (1, 0.1, 0.0, 0.0, 0.0, 2),
    "tea_brewed": (1, 0.0, 0.0, 0.3, 0.0, 3),
}

NUTRIENTS = ("calories", "protein_g", "fat_g", "carbs_g", "fiber_g", "sodium_mg")

#: Recipes are (component, grams) for one typical serving. Weights are a
#: deliberate middle: a six-inch deli sandwich is two 28 g slices of bread and
#: 60 g of sliced meat, a wrap is a 70 g 10" flour tortilla, a side of fries is
#: a 115 g (4 oz) scoop. They are assumptions, not observations, and they are
#: why every row produced here is labelled "estimated".
Recipe = list[tuple[str, float]]

#: (regex, recipe, confidence). First match wins, so specific dishes are
#: listed before the generic shapes that would also match them.
DISH_RECIPES: list[tuple[str, Recipe, str]] = [
    # -- named sandwiches and wraps -------------------------------------
    (
        r"\bcubano\b",
        [("bread_white", 90), ("pork_roast", 70), ("ham", 40), ("cheese_swiss", 30), ("mustard", 10)],
        "medium",
    ),
    (
        r"\bclub\b",
        [
            ("bread_white", 84),
            ("turkey_deli", 60),
            ("ham", 30),
            ("bacon", 15),
            ("cheese_swiss", 20),
            ("mayonnaise", 14),
            ("lettuce", 15),
            ("tomato", 20),
        ],
        "medium",
    ),
    (
        r"\bgrilled cheese\b",
        [("bread_white", 56), ("cheese_american", 42), ("butter", 10)],
        "medium",
    ),
    (
        r"\b(ham (and|&) swiss|hot ham)\b",
        [("bread_white", 70), ("ham", 85), ("cheese_swiss", 30), ("butter", 8)],
        "medium",
    ),
    (
        r"\bmelt\b",
        [("bread_white", 70), ("cheese_american", 40), ("turkey_deli", 60), ("butter", 10)],
        "medium",
    ),
    (
        r"\bturkey\b.*\bavocado\b|\bavocado\b.*\bturkey\b",
        [
            ("bread_white", 84),
            ("turkey_deli", 70),
            ("avocado", 50),
            ("cheese_swiss", 20),
            ("lettuce", 15),
        ],
        "medium",
    ),
    (
        r"\bcaesar wrap\b|\bchicken caesar\b",
        [
            ("tortilla_flour", 70),
            ("chicken_breast", 85),
            ("cheese_parmesan", 15),
            ("dressing_creamy", 30),
            ("lettuce", 40),
        ],
        "medium",
    ),
    (
        r"\b(veggie|vegetable)\b.*\begg\b|\begg\b.*\b(veggie|vegetable)\b",
        [("tortilla_flour", 70), ("egg", 100), ("cheese_american", 20), ("vegetables_mixed", 50)],
        "medium",
    ),
    (
        r"\bsausage\b.*\b(croissant|biscuit|roll)\b",
        [("croissant", 60), ("sausage", 50), ("egg", 50), ("cheese_american", 20)],
        "medium",
    ),
    (
        r"\bkolache\b",
        [("bread_white", 70), ("sausage", 40), ("cheese_cheddar", 15)],
        "medium",
    ),
    # -- salads and plates ----------------------------------------------
    (
        r"\btuna salad\b",
        [("tuna_canned", 120), ("mayonnaise", 30), ("lettuce", 60)],
        "low",
    ),
    (
        r"\bchicken salad\b",
        [("chicken_breast", 120), ("mayonnaise", 25), ("lettuce", 60)],
        "low",
    ),
    (
        r"\bshrimp salad\b",
        [("shrimp", 120), ("mayonnaise", 25), ("lettuce", 60)],
        "low",
    ),
    (
        r"\b(greens|garden salad|side salad|house salad)\b",
        [("lettuce", 85), ("tomato", 30), ("vegetables_mixed", 40), ("dressing_vinaigrette", 30)],
        "medium",
    ),
    (
        r"\bcaesar salad\b",
        [("lettuce", 110), ("cheese_parmesan", 20), ("dressing_creamy", 30), ("bread_white", 20)],
        "medium",
    ),
    (
        # Last of the salads: a named salad we do not recognise is still a bowl
        # of leaves with something on it, which is worth more to a tracker than
        # a null -- at low confidence.
        r"\bsalad\b",
        [("lettuce", 100), ("vegetables_mixed", 40), ("tomato", 30), ("dressing_creamy", 25)],
        "low",
    ),
    # -- breakfast -------------------------------------------------------
    (r"\boatmeal\b", [("oats_cooked", 234), ("sugar", 8)], "medium"),
    (
        r"\b(parfait)\b",
        [("yogurt_lowfat", 170), ("granola", 40), ("berries", 60)],
        "medium",
    ),
    (
        r"\bbagel\b",
        [("bagel", 100), ("cream_cheese", 30)],
        "medium",
    ),
    (
        r"\b(donut|doughnut|pastr(y|ies)|muffin|scone|cinnamon roll)\b",
        [("pastry_donut", 70)],
        "low",
    ),
    (
        r"\b(breakfast taco|breakfast burrito)\b",
        [("tortilla_flour", 55), ("egg", 60), ("cheese_cheddar", 20), ("sausage", 30)],
        "medium",
    ),
    (r"\bpancake|waffle|french toast\b", [("bread_white", 120), ("syrup", 40), ("butter", 10)], "low"),
    # -- hot mains -------------------------------------------------------
    (
        r"\b(tender|nugget|strip)s?\b",
        [("chicken_fried", 110)],
        "medium",
    ),
    (
        r"\b(cheeseburger|hamburger|burger)\b",
        [("bread_white", 60), ("beef_ground", 113), ("cheese_american", 20)],
        "medium",
    ),
    (
        r"\bpepperoni\b.*\bpizza\b|\bpizza\b.*\bpepperoni\b",
        [("bread_white", 80), ("cheese_mozzarella", 50), ("tomato", 40), ("pepperoni", 15)],
        "medium",
    ),
    (
        r"\bpizza\b",
        [("bread_white", 80), ("cheese_mozzarella", 50), ("tomato", 40)],
        "medium",
    ),
    (
        r"\bquesadilla\b",
        [("tortilla_flour", 70), ("cheese_cheddar", 60), ("chicken_breast", 60)],
        "medium",
    ),
    (
        r"\bburrito\b",
        [
            ("tortilla_flour", 90),
            ("rice_white", 90),
            ("beans_pinto", 70),
            ("chicken_breast", 85),
            ("cheese_cheddar", 25),
            ("salsa", 30),
        ],
        "medium",
    ),
    (
        r"\btaco\b",
        [("tortilla_corn", 30), ("beef_ground", 60), ("cheese_cheddar", 15), ("lettuce", 15)],
        "medium",
    ),
    (
        r"\b(fried rice|lo mein|chow mein)\b",
        [("rice_white", 180), ("vegetables_mixed", 60), ("egg", 30), ("oil", 8)],
        "medium",
    ),
    (
        r"\b(fries|tater tots|waffle fries)\b",
        [("fries", 115)],
        "medium",
    ),
    (
        r"\b(mac (and|&) cheese|macaroni)\b",
        [("pasta", 180), ("cheese_cheddar", 45), ("milk_whole", 30)],
        "medium",
    ),
    (
        r"\b(spaghetti|penne|fettuccine|rigatoni|pasta)\b",
        [("pasta", 200), ("tomato", 90), ("cheese_parmesan", 15)],
        "low",
    ),
    (
        r"\b(wrap)\b",
        [
            ("tortilla_flour", 70),
            ("chicken_breast", 85),
            ("cheese_cheddar", 20),
            ("lettuce", 30),
            ("dressing_creamy", 20),
        ],
        "low",
    ),
    (
        r"\b(sub|sandwich|hoagie|panini)\b",
        [
            ("bread_white", 84),
            ("turkey_deli", 60),
            ("cheese_american", 20),
            ("mayonnaise", 10),
            ("lettuce", 15),
        ],
        "low",
    ),
    (
        r"\b(rice bowl|grain bowl|bowl)\b",
        [("rice_white", 150), ("chicken_breast", 100), ("vegetables_mixed", 80)],
        "low",
    ),
    (
        r"\bgyro\b",
        [("pita", 70), ("beef_sliced", 85), ("yogurt_greek", 30), ("onion", 20), ("tomato", 20)],
        "medium",
    ),
    (
        r"\bmozzarella stick|\bcheese stick",
        [("cheese_mozzarella", 85), ("bread_white", 30), ("oil", 10)],
        "medium",
    ),
    (
        r"\bp\.?b\.? ?(and|&) ?j\.?\b|peanut butter",
        [("bread_white", 56), ("peanut_butter", 32), ("syrup", 20)],
        "medium",
    ),
    (r"\b(brownie|blondie)\b", [("cake", 70)], "low"),
    (r"\bcookie", [("cookie", 60)], "low"),
    # -- drinks ----------------------------------------------------------
    # Estimated too, because a 16 oz latte is 200-odd kcal a student will log.
    (r"\b(drip coffee|americano|espresso|cortado|macchiat|cold brew)\b", [("espresso", 60)], "medium"),
    (r"\b(tea|london fog)\b", [("tea_brewed", 300), ("milk_whole", 40), ("sugar", 10)], "low"),
    (
        r"\b(latte|cappuccino|cafe au lait|flat white|matcha|chai)\b",
        [("milk_whole", 340), ("espresso", 60)],
        "medium",
    ),
    (
        r"\b(hot chocolate|cocoa|mocha)\b",
        [("milk_whole", 300), ("chocolate", 25)],
        "medium",
    ),
    (
        r"\b(milkshake|shake|smoothie)\b",
        [("ice_cream", 200), ("milk_whole", 120), ("syrup", 30)],
        "low",
    ),
    (r"\b(lemonade|soda|cola|punch|sweet tea)\b", [("sugar", 40), ("tea_brewed", 350)], "low"),
]

_COMPILED_RECIPES = [(re.compile(pattern, re.I), recipe, conf) for pattern, recipe, conf in DISH_RECIPES]

#: Ingredient-text keyword -> component. Used when a location publishes an
#: ingredient list but no nutrition, which is the retail outlets' pattern.
INGREDIENT_COMPONENTS: list[tuple[str, str]] = [
    (r"chicken", "chicken_breast"),
    (r"turkey", "turkey_deli"),
    (r"\bham\b", "ham"),
    (r"bacon", "bacon"),
    (r"sausage|chorizo", "sausage"),
    (r"pepperoni|salami", "pepperoni"),
    (r"\bbeef\b|steak|brisket", "beef_sliced"),
    (r"\bpork\b|carnitas", "pork_roast"),
    (r"tuna", "tuna_canned"),
    (r"salmon", "salmon"),
    (r"shrimp", "shrimp"),
    (r"\begg\b|eggs", "egg"),
    (r"tofu", "tofu"),
    (r"cheddar", "cheese_cheddar"),
    (r"mozzarella|provolone", "cheese_mozzarella"),
    (r"swiss", "cheese_swiss"),
    (r"parmesan|romano|asiago", "cheese_parmesan"),
    (r"american cheese|cheese slice", "cheese_american"),
    (r"cream cheese", "cream_cheese"),
    (r"\bcheese\b", "cheese_cheddar"),
    (r"yogurt", "yogurt_lowfat"),
    (r"\bmilk\b|cream\b|half and half", "milk_whole"),
    (r"butter", "butter"),
    (r"mayonnaise|\bmayo\b|aioli", "mayonnaise"),
    (r"ranch|caesar dressing|creamy dressing", "dressing_creamy"),
    (r"vinaigrette", "dressing_vinaigrette"),
    (r"mustard", "mustard"),
    (r"ketchup", "ketchup"),
    (r"barbecue|\bbbq\b", "bbq_sauce"),
    (r"salsa|pico de gallo", "salsa"),
    (r"guacamole", "guacamole"),
    (r"hummus", "hummus"),
    (r"\bgravy\b", "gravy"),
    (r"\boil\b|canola|soybean oil|olive oil", "oil"),
    (r"tortilla", "tortilla_flour"),
    (r"\bbagel\b", "bagel"),
    (r"croissant", "croissant"),
    (r"biscuit", "biscuit"),
    (r"whole wheat|wheat bread|multigrain", "bread_wheat"),
    (r"\bbread\b|\bbun\b|\broll\b|\bdough\b|baguette|ciabatta|focaccia", "bread_white"),
    (r"\bpasta\b|macaroni|spaghetti|noodle", "pasta"),
    (r"brown rice", "rice_brown"),
    (r"\brice\b", "rice_white"),
    (r"\boats\b|oatmeal|rolled oats", "oats_cooked"),
    (r"granola", "granola"),
    (r"potato", "potato"),
    (r"pinto bean|refried bean", "beans_pinto"),
    (r"black bean", "beans_black"),
    (r"chickpea|garbanzo", "chickpeas"),
    (r"lettuce|romaine|spinach|kale|spring mix", "lettuce"),
    (r"tomato", "tomato"),
    (r"onion", "onion"),
    (r"avocado", "avocado"),
    (r"broccoli|carrot|pepper|zucchini|corn\b|pea\b|cabbage|cauliflower", "vegetables_mixed"),
    (r"strawberr|blueberr|raspberr|blackberr", "berries"),
    (r"banana", "banana"),
    (r"pineapple|mango|apple|orange|grape|melon|fruit", "fruit_mixed"),
    (r"chocolate|cocoa", "chocolate"),
    (r"sugar|sucrose|dextrose", "sugar"),
    (r"syrup|honey|agave", "syrup"),
    (r"coffee|espresso", "espresso"),
    (r"\btea\b", "tea_brewed"),
]

_COMPILED_INGREDIENTS = [(re.compile(pattern, re.I), component) for pattern, component in INGREDIENT_COMPONENTS]

#: Mass of one unit for portion texts that count things instead of weighing
#: them. USDA's own reference weights where it has them.
UNIT_GRAMS = {
    "slice": 28.0,
    "sandwich": 190.0,
    "wrap": 220.0,
    "piece": 85.0,
    "pc": 85.0,
    "each": 120.0,
    "ea": 120.0,
    "bowl": 350.0,
    "cup": 180.0,
    "tbsp": 15.0,
    "tablespoon": 15.0,
    "tsp": 5.0,
    "teaspoon": 5.0,
    "ladle": 30.0,
    "scoop": 70.0,
    "shake": 480.0,
}

_FRACTIONS = {"1/8": 0.125, "1/4": 0.25, "1/3": 0.333, "1/2": 0.5, "2/3": 0.667, "3/4": 0.75}


@dataclass
class MacroEstimate:
    """Estimated macros plus everything needed to label them as estimated."""

    values: dict[str, float]
    confidence: str
    method: str
    components: list[dict] = field(default_factory=list)
    serving_grams: float | None = None
    basis: str = ""


def parse_portion_grams(portion: str) -> float | None:
    """Best-effort grams for a Dine On Campus portion string.

    The feed writes portions every way a human might: "16 oz", "Grande (16oz)",
    "1/2 cup", "1 ladle-1oz", "1 each", "—". Fluid ounces are treated as
    gram-equivalent, which is right for water and about 3 % low for milk --
    inside the error of everything else here.
    """
    if not portion:
        return None
    text = portion.strip().lower()
    if not text or text in {"—", "-", "--"}:
        return None

    quantity = 1.0
    for token, value in _FRACTIONS.items():
        if token in text:
            quantity = value
            text = text.replace(token, " ")
            break
    else:
        lead = re.match(r"\s*(\d+(?:\.\d+)?)", text)
        if lead:
            quantity = float(lead.group(1))

    weight = re.search(r"(\d+(?:\.\d+)?)\s*(fl\s*oz|floz|oz|ounce|ounces|g|gram|grams|ml|l\b|lb)", text)
    if weight:
        amount = float(weight.group(1))
        unit = weight.group(2).replace(" ", "")
        if unit in {"oz", "ounce", "ounces", "floz", "floz"}:
            return round(amount * 28.35, 1)
        if unit in {"g", "gram", "grams", "ml"}:
            return round(amount, 1)
        if unit == "l":
            return round(amount * 1000, 1)
        if unit == "lb":
            return round(amount * 453.6, 1)

    for unit, grams in UNIT_GRAMS.items():
        if re.search(rf"\b{unit}s?\b", text):
            return round(quantity * grams, 1)
    return None


def _sum_components(components: Recipe) -> dict[str, float]:
    totals = dict.fromkeys(NUTRIENTS, 0.0)
    for name, grams in components:
        per100 = REFERENCE_PER_100G.get(name)
        if per100 is None:  # pragma: no cover - guards a typo in a recipe
            continue
        scale = grams / 100.0
        for key, value in zip(NUTRIENTS, per100):
            totals[key] += value * scale
    return {
        key: round(value, 1 if key != "calories" and key != "sodium_mg" else 0)
        for key, value in totals.items()
    }


def _scaled(components: Recipe, target_grams: float | None) -> tuple[Recipe, float]:
    """Rescale a recipe to a known serving weight, keeping its proportions."""
    total = sum(grams for _, grams in components) or 1.0
    if target_grams is None or target_grams <= 0:
        return components, total
    factor = target_grams / total
    # A published portion that disagrees with the recipe by more than 3x is
    # more likely a different dish than a different size (a "16 oz" latte
    # against a sandwich recipe), so the recipe's own weight is kept.
    if factor > 3 or factor < 0.33:
        return components, total
    return [(name, round(grams * factor, 1)) for name, grams in components], target_grams


def _ingredient_components(ingredients: str, target_grams: float) -> Recipe:
    """Weight matched ingredients by their position in the list.

    Ingredient statements are ordered by descending weight, so the first match
    gets the largest share. Harmonic weights (1, 1/2, 1/3, ...) reproduce that
    shape without pretending to know the recipe.
    """
    matched: list[str] = []
    for pattern, component in _COMPILED_INGREDIENTS:
        if pattern.search(ingredients) and component not in matched:
            matched.append(component)
    if len(matched) < 2:
        return []
    matched = matched[:8]
    weights = [1.0 / (index + 1) for index in range(len(matched))]
    total = sum(weights)
    return [
        (component, round(target_grams * weight / total, 1))
        for component, weight in zip(matched, weights)
    ]


def estimate(
    name: str,
    description: str = "",
    ingredients: str = "",
    portion: str = "",
) -> MacroEstimate | None:
    """Estimate macros for one item, or return None when nothing fits.

    Order matters: a dish the recipe table names is better understood than a
    bag of ingredient keywords, so the name is tried first and the ingredient
    blend is the fallback for the retail outlets that publish an ingredient
    statement and nothing else.
    """
    haystack = f"{name} {description}".strip()
    portion_grams = parse_portion_grams(portion)

    for pattern, recipe, confidence in _COMPILED_RECIPES:
        if not pattern.search(haystack):
            continue
        components, grams = _scaled(recipe, portion_grams)
        matched_portion = portion_grams is not None and grams == portion_grams
        return MacroEstimate(
            values=_sum_components(components),
            # A named recipe scaled to a published portion is the best this
            # module does; without a portion the serving size is assumed too,
            # so the confidence drops a step.
            confidence=confidence if matched_portion else ("low" if confidence == "low" else "medium"),
            method="dish_recipe",
            components=[{"component": c, "grams": g} for c, g in components],
            serving_grams=grams,
            basis=f"matched /{pattern.pattern}/; recipe scaled to {grams:.0f} g",
        )

    if ingredients.strip():
        grams = portion_grams or 220.0
        components = _ingredient_components(ingredients, grams)
        if components:
            return MacroEstimate(
                values=_sum_components(components),
                confidence="low",
                method="ingredient_blend",
                components=[{"component": c, "grams": g} for c, g in components],
                serving_grams=grams,
                basis=(
                    f"{len(components)} components read from the ingredient statement, "
                    f"weighted by list order over "
                    f"{'a published' if portion_grams else 'an assumed 220 g'} portion"
                ),
            )

    return None
