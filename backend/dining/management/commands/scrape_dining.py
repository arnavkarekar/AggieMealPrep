import json
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

from django.conf import settings
from django.core.management import call_command
from django.core.management.base import BaseCommand, CommandError

from dining.dineoncampus import scrape
from dining.store import store_snapshot

CHICAGO = ZoneInfo("America/Chicago")


class Command(BaseCommand):
    help = "Load TAMU dining locations and one day's menus into the database."

    def add_arguments(self, parser):
        parser.add_argument(
            "--date",
            default=datetime.now(CHICAGO).date().isoformat(),
            help="Menu date, YYYY-MM-DD. Defaults to today in America/Chicago.",
        )
        parser.add_argument(
            "--from-json",
            action="store_true",
            help="Load data/dining instead of calling Dine On Campus. Use this for the snapshot already on disk.",
        )
        parser.add_argument(
            "--curate",
            action="store_true",
            help="Run curate_dining for the same date once the raw rows are stored.",
        )

    def handle(self, *args, **options):
        menu_date = options["date"]
        if options["from_json"]:
            catalog, day = self._read_snapshot(menu_date)
            self.stdout.write(f"Loaded snapshot for {menu_date}")
        else:
            self.stdout.write(f"Fetching Dine On Campus menus for {menu_date}")
            catalog, day = scrape(menu_date)
        counts = store_snapshot(catalog, day)
        self.stdout.write(
            self.style.SUCCESS(
                f"Stored {counts['locations']} places, "
                f"{counts['publications']} menus, "
                f"{counts['items']} items ({counts['usable_items']} usable)."
            )
        )
        if options["curate"]:
            # The raw rows are useless to the app on their own, so the daily
            # job is really "scrape then curate". Chained here rather than in a
            # shell script so a cron entry cannot run half of it.
            call_command("curate_dining", date=menu_date)

    def _read_snapshot(self, menu_date: str) -> tuple[list[dict], dict]:
        data_dir = Path(settings.DINING_DATA_DIR)
        locations_path = data_dir / "locations.json"
        menu_path = data_dir / "menus" / f"{menu_date}.json"
        if not locations_path.exists() or not menu_path.exists():
            raise CommandError(
                f"Missing {locations_path} or {menu_path}. Run without --from-json to fetch them."
            )
        catalog = json.loads(locations_path.read_text())["locations"]
        day = json.loads(menu_path.read_text())
        if day.get("date") != menu_date:
            raise CommandError(f"{menu_path} is for {day.get('date')}, not {menu_date}.")
        return catalog, day
