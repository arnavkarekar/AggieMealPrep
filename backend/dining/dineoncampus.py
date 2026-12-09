"""Client for the public Dine On Campus API used by dineoncampus.com/tamu.

Cloudflare blocks the default Python TLS fingerprint. curl_cffi impersonating
Chrome is accepted. Some outlets publish a drink list under food stations;
`menu_quality` marks those `misassigned`.
"""

from __future__ import annotations

import re
import time
from datetime import datetime
from zoneinfo import ZoneInfo

from curl_cffi import requests

API = "https://apiv4.dineoncampus.com"
SITE_SLUG = "tamu"
TZ = ZoneInfo("America/Chicago")

DRINK_RE = re.compile(
    r"\b(latte|mocha|cappuccino|macchiato|americano|espresso|frappuccino|refresher|"
    r"cold brew|pike place|brewed tea|iced tea|pepsi|gatorade|fanta|mountain dew|"
    r"root beer|dr\.?\s*pepper|starry|juice|flavored water|coffee|soda|starbucks)\b",
    re.I,
)
DRINK_SHOP_WORDS = ("starbucks", "coffee", "smoothie")
AREA_HEADERS = {
    "North Campus",
    "South Campus",
    "East Campus",
    "West Campus",
    "Central Campus",
    "Dining Halls (All-You-Care-To-Eat)",
}


class ApiError(RuntimeError):
    pass


def client() -> requests.Session:
    session = requests.Session(impersonate="chrome131")
    session.headers["Accept"] = "application/json"
    return session


def get_json(session: requests.Session, path: str, params: dict | None = None) -> dict | list:
    url = path if path.startswith("http") else API + path
    last = "no response"
    for attempt in range(4):
        try:
            response = session.get(url, params=params, timeout=45)
        except requests.RequestException as exc:
            last = str(exc)
            time.sleep(1 + attempt)
            continue
        if response.status_code == 403:
            raise ApiError(
                "Dine On Campus returned 403. Cloudflare is blocking this client. "
                "curl_cffi's Chrome impersonation is required."
            )
        if response.status_code == 429 or response.status_code >= 500:
            last = f"HTTP {response.status_code} for {url}"
            time.sleep(1 + attempt)
            continue
        if response.status_code >= 400:
            raise ApiError(f"HTTP {response.status_code} for {url}: {response.text[:180]}")
        return response.json()
    raise ApiError(last)


def num(value) -> float | None:
    if value is None or value == "":
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def nutrient_amount(nutrients: list[dict], prefixes: tuple[str, ...]) -> float | None:
    for nutrient in nutrients:
        label = (nutrient.get("name") or "").strip().lower()
        if any(label.startswith(prefix) for prefix in prefixes):
            return num(nutrient.get("valueNumeric"))
    return None


def flatten_locations(payload: dict) -> list[dict]:
    found = []
    for building in payload.get("buildings") or []:
        found.extend(building.get("locations") or [])
    found.extend(payload.get("standaloneLocations") or [])
    return found


def location_record(location: dict, hours: dict | None, listed_for_menus: bool) -> dict:
    address = location.get("address") or {}
    status = location.get("status") or {}
    return {
        "id": location.get("id"),
        "name": location.get("name"),
        "slug": location.get("slug"),
        "type": location.get("type"),
        "area": location.get("buildingName"),
        "listed_for_menus": listed_for_menus,
        "status_label": status.get("label"),
        "status_message": status.get("message"),
        "address": address.get("street"),
        "city": address.get("city"),
        "state": address.get("state"),
        "zip": address.get("zipCode"),
        "lat": address.get("lat"),
        "lon": address.get("lon"),
        "cuisines": location.get("customCuisinesUsed") or location.get("customCuisines") or [],
        "pays_with_dining_dollars": bool(location.get("payWithDiningDollars")),
        "pays_with_meal_swipe": bool(location.get("payWithMealSwipe") or location.get("payWithMealPlan")),
        "hours": (hours or {}).get("hours") or [],
    }


def normalize_item(item: dict, station: str, period_name: str, location: dict) -> dict:
    nutrients = item.get("nutrients") or []
    tags = [filt.get("name") for filt in (item.get("filters") or []) if filt.get("name")]
    return {
        "id": item.get("id"),
        "name": item.get("name"),
        "description": (item.get("desc") or "").strip(),
        "portion": item.get("portion"),
        "calories": num(item.get("calories")),
        "protein_g": nutrient_amount(nutrients, ("protein",)),
        "fat_g": nutrient_amount(nutrients, ("total fat",)),
        "carbs_g": nutrient_amount(nutrients, ("total carbohydrate",)),
        "fiber_g": nutrient_amount(nutrients, ("dietary fiber", "fiber")),
        "sodium_mg": nutrient_amount(nutrients, ("sodium",)),
        "ingredients": item.get("ingredients") or "",
        "tags": tags,
        "station": station,
        "period": period_name,
        "location_id": location["id"],
        "location_name": location["name"],
        "location_type": location.get("type"),
        "area": location.get("buildingName"),
    }


def items_from_menu(payload: dict, period_name: str, location: dict) -> list[dict]:
    period = (payload or {}).get("period") or {}
    if not period and "categories" in (payload or {}):
        period = payload
    items = []
    for category in period.get("categories") or []:
        station = category.get("name") or ""
        for item in category.get("items") or []:
            items.append(normalize_item(item, station, period_name, location))
    return items


def menu_quality(location_name: str, items: list[dict]) -> str:
    if not items:
        return "empty"
    if any(word in location_name.lower() for word in DRINK_SHOP_WORDS):
        return "ok"
    drinkish = sum(1 for item in items if DRINK_RE.search(item["name"] or ""))
    if drinkish / len(items) >= 0.45:
        return "misassigned"
    return "ok"


def scrape(date: str) -> tuple[list[dict], dict]:
    session = client()
    site = get_json(
        session,
        "/sites/public_detail",
        {"slug": SITE_SLUG, "is_preview": "false", "public_host": "dineoncampus.com"},
    )["site"]
    site_id = site["id"]
    locations = flatten_locations(
        get_json(session, f"/sites/{site_id}/locations-public", {"for_map": "true", "locale": "en"})
    )
    menu_ids = {
        loc.get("id")
        for loc in flatten_locations(
            get_json(session, f"/sites/{site_id}/locations-public", {"for_menus": "true", "locale": "en"})
        )
    }
    hours_rows = get_json(session, f"/sites/{site_id}/hours").get("locations") or []
    hours_by_id = {row["id"]: row for row in hours_rows}

    catalog = []
    seen = set()
    for location in locations:
        seen.add(location["id"])
        catalog.append(location_record(location, hours_by_id.get(location["id"]), location["id"] in menu_ids))
    for row in hours_rows:
        if row["id"] in seen or row["name"] in AREA_HEADERS:
            continue
        catalog.append(
            {
                "id": row["id"],
                "name": row["name"],
                "slug": None,
                "type": None,
                "area": None,
                "listed_for_menus": False,
                "status_label": None,
                "status_message": None,
                "address": row.get("address"),
                "city": row.get("city"),
                "state": row.get("state"),
                "zip": row.get("zip"),
                "lat": None,
                "lon": None,
                "cuisines": [],
                "pays_with_dining_dollars": None,
                "pays_with_meal_swipe": None,
                "hours": row.get("hours") or [],
                "source": "hours_only",
            }
        )

    day = {
        "date": date,
        "site_id": site_id,
        "site": site.get("name"),
        "fetched_at": datetime.now(TZ).isoformat(timespec="seconds"),
        "locations": [],
    }
    for index, location in enumerate(locations, start=1):
        periods_payload = get_json(session, f"/locations/{location['id']}/periods/", {"date": date})
        periods = periods_payload.get("periods") or []
        included = (periods_payload.get("menu") or {}).get("period") or {}
        included_id = str(included.get("id")) if included else None
        collected = []
        for period in periods:
            period_id = str(period.get("id"))
            period_name = period.get("name") or ""
            if included_id and period_id == included_id:
                payload = periods_payload.get("menu") or {}
            else:
                payload = get_json(
                    session,
                    f"/locations/{location['id']}/menu",
                    {"date": date, "period": period_id, "locale": "en"},
                )
                time.sleep(0.2)
            collected.append((period_id, period_name, items_from_menu(payload, period_name, location)))
        items = [item for _, _, group in collected for item in group]
        quality = menu_quality(location.get("name") or "", items)
        print(
            f"[{index:02d}/{len(locations)}] {len(items):4d} items  {quality:12}  {location.get('type') or '?':12}  {location['name']}",
            flush=True,
        )
        day["locations"].append(
            {
                "id": location["id"],
                "name": location["name"],
                "slug": location.get("slug"),
                "type": location.get("type"),
                "area": location.get("buildingName"),
                "menu_quality": quality,
                "periods": [
                    {"id": period_id, "name": period_name, "item_count": len(group)}
                    for period_id, period_name, group in collected
                ],
                "items": items,
            }
        )
        time.sleep(0.15)
    return catalog, day
