#!/usr/bin/env python3
"""Backward-compatible entry point. The scraper now lives in Django.

  cd backend && python manage.py scrape_dining --date 2026-12-09
  cd backend && python manage.py scrape_dining --from-json --date 2026-12-09
"""

import os
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[2] / "backend"
sys.path.insert(0, str(BACKEND))
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

from django.core.management import execute_from_command_line

execute_from_command_line(["manage.py", "scrape_dining", *sys.argv[1:]])
