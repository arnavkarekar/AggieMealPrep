# Menu curation (Stream B)

What the scraper pulls out of Dine On Campus is not something a macro tracker
can show. This document is the record of what the curation layer does to it,
every assumption baked into the numbers, and the API the client gets at the
end. Everything here lives in `backend/dining/`.

## The problem, in the numbers of the 2026-12-09 snapshot

`data/dining/menus/2026-12-09.json` — 58 locations, 1 835 item rows:

| | |
| --- | --- |
| Locations with a usable menu | 27 of 58 (24 published nothing, 7 flagged `misassigned`) |
| Item rows with no calories | 303 of 1 835 (16 %) |
| **Dining-hall** item rows with no calories | **225 of 548 (41 %)** |
| Rows with any ingredient text | 730 of 1 835 |
| Distinct dishes behind those 1 835 rows | 954 |

The nulls are not spread evenly, which is the real problem: The Commons
publishes every nutrient, **Sbisa publishes none at all** — no calories, no
portion, no ingredients, just a name — so without a backfill one of the three
dining halls is invisible to the app. The Commons' own hall menu is not
published either; the feed serves a Starbucks drink list under its food
stations, which is exactly what the `misassigned` quality flag was built to
notice.

## The pipeline

`manage.py curate_dining [--date YYYY-MM-DD | --all-dates] [--dry-run]`, also
reachable as `manage.py scrape_dining --curate`. Idempotent: every value is
derived from the raw rows and the date, so a second run writes the same thing.

1. **Normalise** (`curation.normalize_name`) — case, accents, punctuation;
   `(6 oz)` and `16oz` removed; `w/` expanded to `with` rather than cut,
   because what follows it changes the dish; `&` to `and`.
2. **Markers** — `- GF`, `(Grande)`, `(Venti)`, `Decaf`, `Iced`, `Double` are
   lifted out of the name and kept in the identity. A Venti is not a Grande
   and a gluten-free crust is not a regular one: merging them would corrupt
   the macros, so they stay separate rows.
3. **Merge key** (`curation.merge_key`) — significant tokens, singularised,
   sorted. "Chicken Caesar Wrap" and "Caesar Chicken Wraps" collapse; sizes
   and GF variants do not.
4. **Stable id** — `<merge-key-slug>-<sha1(location.external_id|merge_key)[:10]>`,
   e.g. `caesar-chicken-wrap-438d67890d`. Derived, never auto-numbered, so
   tomorrow's scrape re-derives the same id and a logged meal keeps pointing at
   the right food even though every raw `MenuItem` row behind it was deleted
   and rebuilt overnight.
5. **Classify** food / drink / condiment and re-file — see below.
6. **Merge** the group, keeping the most complete nutrition record (most
   non-null nutrients, then a parseable portion, then the longest ingredient
   text).
7. **Backfill** missing macros from `nutrition.py`, labelled as estimates.
8. **Tag** from `dietary.py`, **price** from `pricing.py`.
9. **Appearances** — one `CuratedMenuEntry` per (date, period, station), which
   is what `/menus/` reads. `CuratedFood` itself is date-less on purpose.

### Results on the snapshot

```
$ .venv/bin/python manage.py curate_dining --date 2026-12-09
Dates curated: 2026-12-09
  raw item rows in         1835
  distinct dishes out      954
    food                   354
    drinks (moved off food stations) 423
    condiments             177
  menu appearances written 1279
  macros:
    measured               811
    estimated              99
    unknown (left null)    44
  with dietary or allergen tags 748
  allergen confidence:
    declared               322
    inferred               139
    unknown                493

Curated table now holds 954 foods, 910 with usable macros.
Dining-hall food: 19/21 with usable macros (90.5%).
```

Food only (the 354 rows the search serves by default): 277 measured, 60
estimated, 17 left unknown — 337/354 = 95.2 % usable. The 17 unknowns are
dishes nothing can place: "3 Little Pigs", "Big Pig", "JBR", "Louisville
Slammer", "Santa Fe Checken" (the feed's own typo), and the smoothie names at
Shake Smart ("Tropicool", "Straw-Nana"). They stay null and flagged rather
than filled with a plausible-looking 450 kcal.

## Drinks and condiments

A macro tracker whose search answers "chicken" with nine dipping sauces is
useless, and the flagged publications file lattes under "Pasta & Co.". So each
item is classified and **re-filed**, not discarded — a 16 oz latte is 200-odd
kcal a student will log:

* `category` is `food`, `drink` or `condiment`.
* Drinks are moved to a canonical `Beverages` station, condiments to
  `Condiments`, whatever station the feed used. That is what makes "no drinks
  on food stations" a one-query invariant, and it is tested.
* `/api/dining/foods/` returns food only unless you pass `category=drink`,
  `condiment` or `all`.

Evidence used, in order: a condiment station or condiment keyword
(`dressing`, `sauce`, `dip`, `syrup`, `salsa`, `aioli`, `mayo`, `ketchup`,
`mustard`, `jam`, `honey`, `creamer`, `whipped cream`, `seasoning`,
`topping`, `pickle`, …); a tablespoon/teaspoon/ladle portion; then a
chew-it-not-drink-it override (`cake`, `cookie`, `muffin`, `bagel`,
`croissant`, `pastry`, `brownie`, `salad`, `bowl`, `wrap`, `sandwich`,
`pizza`, `taco`, …) so "Cinnamon Coffee Cake" is not a coffee; then a drink
keyword in the name (`latte`, `espresso`, `cold brew`, `refresher`,
`frappuccino`, `pike place`, `blonde roast`, `elixir`, `beverage`, …); then a
description that calls the item a beverage, which is how "Design Building
Special" ("Iced Beverage with espresso, chocolate and spices") is caught; then
a beverage station name; and finally, **only for publications the scraper
flagged `misassigned`**, a liquid portion of 8 oz or more — in those menus the
station names prove nothing, so the portion is the deciding evidence.

## Macro backfill (`nutrition.py`)

The null-macro items also arrive with no portion and no ingredients, so there
is no label to read: estimation works from the *dish*. A name is matched to a
composition of standard components, each component is priced from a per-100 g
reference table, and the sum is the estimate, scaled to the published portion
when there is one.

* **Reference table** — per 100 g edible portion, the standard USDA
  FoodData Central / SR-Legacy figures for the generic cooked form of each
  component (chicken breast roasted skinless; white rice long-grain cooked;
  commercially prepared white bread; and so on). ~90 components. Generic by
  intent: the kitchen's actual recipe is unknown, so the aim is a defensible
  middle, not accuracy to the gram.
* **Recipes** — ~50 dish archetypes as `(component, grams)` lists. A deli
  sandwich is two 28 g slices of bread and 60 g of sliced meat; a wrap is a
  70 g 10" flour tortilla; a side of fries is a 115 g scoop. **These serving
  weights are assumptions.**
* **Portion scaling** — a published portion rescales the recipe, unless it
  disagrees by more than 3×, which usually means the name matched the wrong
  archetype (a "16 oz" drink against a sandwich recipe) and the recipe's own
  weight is kept.
* **Ingredient blend** — fallback for outlets that publish an ingredient
  statement and nothing else: matched components weighted harmonically
  (1, ½, ⅓ …) because ingredient statements are ordered by descending weight.
  Always `low` confidence.
* **Confidence** — `high` only ever means measured. An estimate is `medium`
  (a specific dish archetype) or `low` (a generic shape like "sandwich" or
  "salad", or an ingredient blend). On the snapshot: 70 medium and 27 low from
  recipes, 2 low from ingredient blends.

### Never an estimate presented as measured

* `macro_provenance` records `measured` / `estimated` / `unknown` **per
  nutrient**.
* `macro_source` is the **worst** of the four macros the client renders, so a
  client that reads one field can never mislabel an estimate.
* `NutritionEstimate` keeps the method, confidence, assumed serving weight and
  the exact component list, so "where did 551 kcal come from?" has an answer.
* The API exposes `macroSource`, `macroConfidence`, `macroProvenance` and a
  plain `macrosEstimated` boolean. **The UI must label estimates.**
* Known under-read: composite sodium is the sum of its components' sodium,
  which does not include whatever the kitchen adds at the grill.

## Dietary tags and allergens (`dietary.py`)

Tags are emitted in the **exact** vocabulary of
`frontend/aggie-meal-prep/store/dietary.ts`, so a saved profile's "Tree Nuts"
matches a food's "Tree Nuts" with no translation anywhere. The two lists are
mirrored in `DIETARY_VOCABULARY` / `ALLERGEN_VOCABULARY` and a test parses the
TypeScript and asserts they still match — that is the only way drift across
the API boundary gets caught.

**Absence of evidence is not "free of."** Three confidence levels:

| `allergenConfidence` | Means | Snapshot |
| --- | --- | --- |
| `declared` | The location published allergen tags, so a missing tag is meaningfully missing | 322 |
| `inferred` | No tags, but an ingredient statement we could read. Positive findings only | 139 |
| `unknown` | Neither. `allergens` is empty because we know *nothing* | 493 |

* A trailing `*` in a Dine On Campus tag ("Celery\*") is a may-contain, kept
  separately as `allergensPossible`.
* Exclusion claims (`Gluten-Free`, `Dairy-Free`, `Nut-Free`) are only ever
  emitted at `declared` confidence.
* `allergensUnknown: true` in the payload tells the client to render "unknown"
  rather than letting an empty list read as safe.
* `?exclude_allergen=Dairy` drops items that declare it, items that warn of
  traces, **and items nobody ever tagged**. A shorter list beats a confident
  one.
* Ingredient keywords are deliberately broad: a false positive costs a student
  one edible food, a false negative costs them a reaction.
* Mapped source tags with no app chip (Mushroom, Orange) are dropped rather
  than invented — an allergen the client cannot filter on is noise.
* Macro-derived dietary tags hold for estimates too: `High Protein` (≥ 20 g),
  `Low Carb` (≤ 15 g), `Keto` (≤ 10 g carbs and ≥ 60 % of kcal from fat),
  `Low Sodium` (≤ 140 mg, FDA 21 CFR 101.61).
* Not emitted: `No Beef`, `No Pork`, `No Fried Food`, `Sugar-Free`, `Paleo`,
  `Mediterranean`, `Diabetic-Friendly`, `Heart-Healthy`, `Low FODMAP`,
  `Halal`/`Kosher` unless declared. Each would be a claim about what a dish
  does *not* contain or about data the feed does not publish (sugars,
  saturated fat, certification). Those user preferences are better served by
  `exclude_allergen` and the ingredient text.

`FoodTag` duplicates the JSON tag columns as queryable rows. Django's
`contains` lookup on a JSONField is Postgres-only and SQLite is the dev and CI
database; an `icontains` over serialised JSON would match across tag
boundaries ("Nut" hits "Nut-Free"), which is not acceptable for a
safety-adjacent filter. The rows are written in the same transaction as the
JSON and a test asserts the two agree.

## Prices (`pricing.py`) — all modelled, all assumptions

Dine On Campus publishes no prices at all, and the client's `FoodItem` wants
`price: number`. Two models, because TAMU dining has two economics. Decided
from `DiningLocation.area`, `pays_with_meal_swipe` and `cuisines`:

**All-you-care-to-eat halls** (`area == "Dining Halls (All-You-Care-To-Eat)"`,
or `pays_with_meal_swipe` and a "Buffet" cuisine) — 82 rows on the snapshot.
A plate has no price; a *visit* costs a swipe. So:

```
price = min(max(kcal / 900, 0), 1) × $11.50,  floor $0.60
price = $11.50 / 4                            when kcal is unknown
```

* **ASSUMPTION: a meal swipe is worth $11.50.** TAMU sells block plans rather
  than a per-meal rate; this is a plan cost divided by its block size, rounded
  to the nearest quarter, and is TAMU-plausible for 2026-27 rather than quoted.
* **ASSUMPTION: a dining-hall visit is 900 kcal**, so the shares of a typical
  plate (entree + starch + vegetable + dessert) add up to about one swipe.
* `priceBasis: "swipe_share"`. **This is not a till price** and the UI should
  not present it as one; `priceNote` carries that sentence per item.

**Retail outlets** (everything else; 872 rows) are à la carte and take dining
dollars. Price comes from a category board — combo $11.49, entree/bowl $9.49,
sandwich/sub/burrito $8.99, wrap $8.49, salad $7.99, tenders $7.49, shake
$6.49, espresso drink $4.99, pizza slice $4.49, breakfast pastry $4.29,
side $3.29, dessert $3.49, plain coffee/soda $2.99, fallback $7.99 — with
`priceBasis: "retail_estimate"`.

* **ASSUMPTION: every one of those board prices.** They sit inside the range
  seen on campus boards, but none is quoted from a POS.
* Condiments are $0.00 in both models: free at the point of service, and
  charging for them would quietly inflate a day's spend.
* Replacing all of this with real prices (a POS export, or a term of
  photographed menu boards) means editing the two tables at the top of
  `pricing.py` and re-running `curate_dining`. No other code changes.

## API

Mounted at `/api/dining/` (`dining/urls.py`). Read-only. **Authentication:
`IsAuthenticated`**, the project default — these are shared data, not per-user
data, so there is nothing object-level to get wrong, but a public menu API
invites someone else's scraper to use ours as a CDN. Making them public is one
line per view: `permission_classes = [AllowAny]`.

Errors use the project shape: `{"error": {"code", "message", "fields"?}}`.

### `GET /api/dining/locations/`

Filters: `area`, `serves_menus`, `open_now`. Not paginated — 59 rows, and the
client wants the whole list to build its filter chips. Cached 5 minutes
(`isOpen` comes from the last scrape's status label).

```json
{
  "count": 3,
  "areas": ["Central Campus", "Dining Halls (All-You-Care-To-Eat)", "East Campus",
            "North Campus", "South Campus", "West Campus"],
  "results": [{
    "id": 2,
    "external_id": "587909deee596f31cedc179c",
    "name": "Sbisa Dining Hall (North Campus)",
    "slug": "sbisa-dining-hall-north-campus",
    "kind": "webtrition",
    "area": "Dining Halls (All-You-Care-To-Eat)",
    "servesMenus": true,
    "isOpen": false,
    "statusMessage": "Closed.",
    "cuisines": ["Buffet"],
    "paysWithSwipe": true,
    "paysWithDiningDollars": true,
    "allYouCareToEat": true,
    "foodSource": "Dining halls",
    "curatedFoodCount": 18,
    "hours": [ ... ]
  }]
}
```

`isOpen` is `null`, not `false`, when the feed said nothing — the client must
not grey out a place that is open.

### `GET /api/dining/menus/?date=&location=`

`date` defaults to the newest day stored. `location` takes an external id, a
slug or our own pk. `include=all` adds drinks and condiments. Grouped
server-side into location → period → station → items, because that is the only
shape the browse screen uses. Cached 15 minutes; `curate_dining` clears the
cache when it finishes.

```json
{
  "date": "2026-12-09",
  "locations": [{
    "locationId": 2,
    "externalId": "587909deee596f31cedc179c",
    "name": "Sbisa Dining Hall (North Campus)",
    "area": "Dining Halls (All-You-Care-To-Eat)",
    "quality": "ok",
    "allYouCareToEat": true,
    "periods": [{
      "name": "Breakfast",
      "stations": [{
        "name": "Carved & Crafted",
        "items": [ { ...a food object, as below... } ]
      }]
    }]
  }]
}
```

`quality` is passed through from the scrape (`ok` / `empty` / `misassigned`) so
the client can warn that a hall's menu looks wrong. A station name here is the
station *that day*; a food's own `section` is its most common station across
the day, so the two can differ for a dish that moves around.

### `GET /api/dining/foods/`

The search behind the Add Food screen. Paginated (`LimitOffsetPagination`,
default 50). Filters: `q`, `location`, `area`, `tag` (repeatable, ANDed),
`exclude_allergen` (repeatable), `min_protein`, `max_kcal`, `max_price`,
`source` (`measured`/`estimated`/`unknown`), `category`, `on_menu`,
`has_macros`. `q` ANDs an `icontains` per token over `search_text` (name +
station + description + ingredient head) — no extension needed on SQLite, and
a trigram or tsvector index drops onto that column on Postgres without the
query changing. Ranked: name-prefix match, then name match, then
ingredient-only match; then on-menu, then times seen. **Not cached** — the
query space is unbounded and a cache of one-hit keys costs memory and buys
nothing.

`GET /api/dining/foods/?q=chicken&min_protein=25&limit=2` → `count: 15`:

```json
{
  "id": "caesar-chicken-wrap-438d67890d",
  "name": "Chicken Caesar Wrap",
  "source": "Dining halls",
  "location": "Sbisa Dining Hall (North Campus)",
  "section": "Everyday",
  "sectionMeta": "Dining Halls (All-You-Care-To-Eat) · Breakfast, Everyday",
  "baseUnit": "1 serving",
  "altUnit": "100 g",
  "altFactor": 0.417,
  "kcal": 551.0, "p": 38.5, "f": 26.2, "c": 39.3,
  "price": 7.04,
  "dominant": "k",

  "locationId": 2,
  "category": "food",
  "fiber": 2.6, "sodium": 1104.0,
  "macroSource": "estimated",
  "macroConfidence": "medium",
  "macroProvenance": {"calories": "estimated", "protein_g": "estimated",
                      "fat_g": "estimated", "carbs_g": "estimated",
                      "fiber_g": "estimated", "sodium_mg": "estimated"},
  "macrosEstimated": true,
  "priceBasis": "swipe_share",
  "priceNote": "Modelled share of an assumed $11.50 meal swipe: 551 kcal of an assumed 900 kcal visit. All-you-care-to-eat, so this is not a till price.",
  "tags": ["High Protein"],
  "allergens": [], "allergensPossible": [], "allergenConfidence": "unknown",
  "allergensUnknown": true,
  "servingGrams": 240.0,
  "periods": ["Breakfast", "Everyday", "Lunch"],
  "onMenu": true, "timesSeen": 5, "lastSeen": "2026-12-09"
}
```

The first fifteen keys are exactly `FoodItem` from `store/types.ts`, in
camelCase, so a row can be used as-is. The rest is the honesty layer; an older
client ignores it. `source` is `"Dining halls"` or `"Restaurants"` —
`"My Foods"` belongs to the tracker. `kcal`/`p`/`f`/`c` are `null` when
unknown; pass `has_macros=true` to exclude those rows.

`altUnit`/`altFactor` follow `seedData.ts`: `"100 g"` with `100 / servingGrams`
when the serving weight is known, otherwise `"1/2 serving"` and `0.5`, which is
the one conversion that is always true.

## Daily refresh

```bash
cd backend
.venv/bin/python manage.py scrape_dining --date $(date +%F) --curate
```

`--curate` chains `curate_dining` for the same date in the same invocation, so
a cron entry cannot run half of it. `curate_dining` is idempotent and
`--dry-run` reports without writing. The curated table keeps history: a dish
that drops off the menu keeps its row with `onMenu: false`, so a meal logged
last week still resolves.

## Tests

`backend/dining/tests.py`, 35 tests, ~10 s, no network: they load
`data/dining/menus/2026-12-09.json` off disk through
`scrape_dining --from-json` and curate it, so the rules are tested against the
mess the real feed publishes. They assert no duplicate (location, normalised
name) or (location, merge key) pairs; ≥ 90 % of dining-hall food with usable
macros; nothing estimated reported as measured, and nothing unknown guessed;
no drinks or condiments on food stations, in both the food table and the menu
join; ids stable across a re-scrape; a second curation run byte-identical to
the first; `--dry-run` writing nothing; every endpoint's shape, that each
filter filters, and 401 without auth.

## Not done / known limits

* **Only one day of data exists**, so dedup *across days* is exercised by the
  code path but not by volume, and `timesSeen` tops out at the number of
  periods in a day.
* **Duncan Dining Hall published nothing** on this date and The Commons
  published a Starbucks list (3 of its 47 dishes are food), so hall coverage
  rests on Sbisa's 18 dishes.
  Re-run once the halls publish properly before reading much into 90.5 %.
* **Prices are modelled, not real** (see above). This is the biggest piece of
  fiction in the layer.
* **Estimated sodium under-reads** kitchen salting.
* A dish that an outlet renames entirely gets a new id; the old row survives
  with `onMenu: false`. There is no alias table.
* No per-nutrient *measured* detail beyond the six fields the scraper pulls
  (no saturated fat, no sugars), which is why `Sugar-Free` and `Heart-Healthy`
  are not emitted.
