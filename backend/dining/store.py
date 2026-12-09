"""Write a scraped location catalog and one day's menus into the database."""

from __future__ import annotations

from datetime import datetime

from django.db import transaction
from django.utils.dateparse import parse_datetime

from .models import DiningLocation, MenuItem, MenuPublication


def _blank(value) -> str:
    return "" if value is None else str(value)


def store_snapshot(catalog: list[dict], day: dict) -> dict[str, int]:
    fetched_at = parse_datetime(day["fetched_at"])
    if fetched_at is None:
        fetched_at = datetime.fromisoformat(day["fetched_at"])
    menu_date = datetime.fromisoformat(day["date"]).date()

    with transaction.atomic():
        locations: dict[str, DiningLocation] = {}
        for row in catalog:
            location, _ = DiningLocation.objects.update_or_create(
                external_id=row["id"],
                defaults={
                    "name": row["name"],
                    "slug": _blank(row.get("slug")),
                    "kind": _blank(row.get("type")),
                    "area": _blank(row.get("area")),
                    "listed_for_menus": bool(row.get("listed_for_menus")),
                    "status_label": _blank(row.get("status_label")),
                    "status_message": _blank(row.get("status_message")),
                    "address": _blank(row.get("address")),
                    "city": _blank(row.get("city")),
                    "state": _blank(row.get("state")),
                    "zip_code": _blank(row.get("zip")),
                    "lat": row.get("lat"),
                    "lon": row.get("lon"),
                    "cuisines": row.get("cuisines") or [],
                    "hours": row.get("hours") or [],
                    "pays_with_dining_dollars": row.get("pays_with_dining_dollars"),
                    "pays_with_meal_swipe": row.get("pays_with_meal_swipe"),
                    "source": _blank(row.get("source")),
                },
            )
            locations[row["id"]] = location

        item_count = 0
        usable = 0
        for block in day["locations"]:
            location = locations.get(block["id"])
            if location is None:
                location, _ = DiningLocation.objects.get_or_create(
                    external_id=block["id"],
                    defaults={
                        "name": block["name"],
                        "slug": _blank(block.get("slug")),
                        "kind": _blank(block.get("type")),
                        "area": _blank(block.get("area")),
                    },
                )
                locations[block["id"]] = location
            publication, _ = MenuPublication.objects.update_or_create(
                location=location,
                date=menu_date,
                defaults={
                    "quality": block["menu_quality"],
                    "periods": block.get("periods") or [],
                    "fetched_at": fetched_at,
                },
            )
            publication.items.all().delete()
            MenuItem.objects.bulk_create(
                [
                    MenuItem(
                        publication=publication,
                        external_id=_blank(item.get("id")),
                        name=item.get("name") or "",
                        description=item.get("description") or "",
                        portion=_blank(item.get("portion")),
                        calories=item.get("calories"),
                        protein_g=item.get("protein_g"),
                        fat_g=item.get("fat_g"),
                        carbs_g=item.get("carbs_g"),
                        fiber_g=item.get("fiber_g"),
                        sodium_mg=item.get("sodium_mg"),
                        ingredients=item.get("ingredients") or "",
                        tags=item.get("tags") or [],
                        station=item.get("station") or "",
                        period=item.get("period") or "",
                    )
                    for item in block.get("items") or []
                ]
            )
            item_count += len(block.get("items") or [])
            if block["menu_quality"] == MenuPublication.Quality.OK:
                usable += len(block.get("items") or [])

    return {
        "locations": len(locations),
        "publications": len(day["locations"]),
        "items": item_count,
        "usable_items": usable,
    }
