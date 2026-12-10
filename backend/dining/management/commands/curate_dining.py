"""Build the curated food layer from whatever the scraper has stored.

Idempotent: every value is derived from the raw rows and the date, so running
it twice in a row is a no-op. That is what lets it sit on a cron right behind
`scrape_dining` and be re-run by hand without fear.
"""

from datetime import datetime
from zoneinfo import ZoneInfo

from django.core.cache import cache
from django.core.management.base import BaseCommand, CommandError

from dining import curation
from dining.models import CuratedFood, MacroSource

CHICAGO = ZoneInfo("America/Chicago")


class Command(BaseCommand):
    help = "Normalise, deduplicate, backfill and tag scraped menu items."

    def add_arguments(self, parser):
        parser.add_argument("--date", help="Menu date to curate, YYYY-MM-DD. Defaults to today.")
        parser.add_argument(
            "--all-dates",
            action="store_true",
            help="Curate every date the database holds menus for.",
        )
        parser.add_argument(
            "--dry-run",
            action="store_true",
            help="Report what would change and roll the transaction back.",
        )

    def handle(self, *args, **options):
        dates = self._dates(options)
        if not dates:
            raise CommandError("No menus stored for that date. Run scrape_dining first.")

        stats = curation.curate_dates(dates, dry_run=options["dry_run"])
        if not options["dry_run"]:
            # The menu and catalog responses are cached by date; a fresh
            # curation makes every one of them stale at once.
            cache.clear()
        self._report(stats, dates, options["dry_run"])

    def _dates(self, options):
        if options["all_dates"]:
            return curation.available_dates()
        raw = options["date"] or datetime.now(CHICAGO).date().isoformat()
        try:
            wanted = datetime.fromisoformat(raw).date()
        except ValueError:
            raise CommandError(f"{raw!r} is not a YYYY-MM-DD date.")
        return [wanted] if wanted in curation.available_dates() else []

    def _report(self, stats, dates, dry_run):
        write = self.stdout.write
        write(f"Dates curated: {', '.join(stats.dates)}")
        write(f"  raw item rows in         {stats.items_in}")
        write(f"  distinct dishes out      {stats.groups}")
        write(f"    food                   {stats.foods}")
        write(f"    drinks (moved off food stations) {stats.drinks}")
        write(f"    condiments             {stats.condiments}")
        write(f"  menu appearances written {stats.entries}")
        write("  macros:")
        write(f"    measured               {stats.measured}")
        write(f"    estimated              {stats.estimated}")
        write(f"    unknown (left null)    {stats.unknown}")
        write(f"  with dietary or allergen tags {stats.tagged}")
        write("  allergen confidence:")
        write(f"    declared               {stats.allergens_declared}")
        write(f"    inferred               {stats.allergens_inferred}")
        write(f"    unknown                {stats.allergens_unknown}")

        if not dry_run:
            # Read back from the database as well: the per-date counters above
            # double-count a dish that appears on two days, and the table is
            # what the API actually serves.
            total = CuratedFood.objects.count()
            usable = CuratedFood.objects.exclude(
                macro_source=MacroSource.UNKNOWN
            ).count()
            halls = CuratedFood.objects.filter(
                category=CuratedFood.Category.FOOD,
                location__area="Dining Halls (All-You-Care-To-Eat)",
            )
            hall_total = halls.count()
            hall_usable = halls.exclude(macro_source=MacroSource.UNKNOWN).count()
            write("")
            write(f"Curated table now holds {total} foods, {usable} with usable macros.")
            if hall_total:
                write(
                    f"Dining-hall food: {hall_usable}/{hall_total} with usable macros "
                    f"({hall_usable / hall_total:.1%})."
                )

        if dry_run:
            self.stdout.write(self.style.WARNING("Dry run: nothing was written."))
        else:
            self.stdout.write(self.style.SUCCESS("Curation complete."))
