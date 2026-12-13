# AggieMealPrep

A macro-tracking iPhone app for Texas A&M students. It logs food from campus
dining halls, nearby restaurants and custom entries, and the calorie and macro
targets adapt weekly from the weight and intake actually logged.

What makes it different from a generic tracker: the dining-hall menus are
already in it, with macros, dietary tags and a price per item, scraped from
Dine On Campus every night.

## Tech stack

- **Client** — React Native via Expo (SDK 58). Builds, runs on a physical
  iPhone through Expo Go, and ships to the App Store through EAS, no Mac
  needed.
- **API** — Django 5 + DRF (`backend/`). Postgres is the system of record for
  everything a user owns.
- **Identity** — Firebase Auth (email/password, Google, Apple). The API only
  ever verifies ID tokens; it stores no passwords.
- **Menus** — a nightly scrape of Dine On Campus, curated into usable food
  rows (`backend/dining/`).

Firestore is deliberately not in the data path — see `docs/PLAN.md` for why.

## Running it locally

```bash
# API
cd backend
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
.venv/bin/python manage.py migrate
.venv/bin/python manage.py scrape_dining --from-json --date 2026-12-09  # snapshot on disk
.venv/bin/python manage.py runserver 0.0.0.0:8000

# App
cd frontend/aggie-meal-prep
cp .env.example .env     # fill in the Firebase web config
npm install
npx expo start
```

The client finds the API on its own in development: with no
`EXPO_PUBLIC_API_URL` set it uses the Expo dev server's LAN address on port
8000, which is the address a phone running Expo Go can actually reach.

Without a Firebase Admin SDK key at `backend/secrets/firebase-admin.json`
(see `backend/secrets/README.md`) the API cannot verify tokens and rejects every authenticated request. For
local work without one, set `DEV_FAKE_UID=devuser` in `backend/.env` — it is
ignored unless `DJANGO_DEBUG` is on, so it cannot leak into a deployment.

## A warning about where this checkout lives

This repo sits inside a Nextcloud-synced folder. The desktop client watches
every file, including `.git/`, and when it syncs a file that a build or an
editor is writing at the same moment it does not merge — it writes a second
file beside it named `something (conflicted copy <date>).ext` and may leave the
older copy in place as the live one. That has already happened here once: an
edit to `app/(tabs)/strategy.tsx` was silently reverted, and a conflicted copy
of `.git/logs/HEAD` appeared, which `git fsck` reported as a bad ref.

Two consequences worth knowing:

- A conflicted copy inside `frontend/aggie-meal-prep/app/` becomes a **route**,
  because every file under `app/` is one in Expo Router.
- A conflicted copy inside `.git/` can corrupt repository state.

Before working in this checkout, exclude it from Nextcloud sync — or at minimum
exclude `.git/`, `node_modules/`, `backend/.venv/`, `backend/db.sqlite3` and
`frontend/aggie-meal-prep/.expo/` in the client's ignore list. If you want the
work backed up, let git be the thing that syncs it: push to a remote.

To find strays later:

```bash
find . -path ./node_modules -prune -o -name "*conflicted copy*" -print
```

## Tests

149 on the server, 85 in the client.

```bash
cd backend && .venv/bin/python manage.py test
cd frontend/aggie-meal-prep && npx tsc --noEmit && npx expo lint && npm test
```

Run each from the directory shown. `manage.py test` from the repo root finds
zero tests and exits 0, which is indistinguishable from a pass.

The client suite covers the pure logic worth being sure about: unit conversion
and input range checks, the Mifflin-St Jeor estimate (checked against the
equation worked by hand), the food log's day bookkeeping, the offline write
queue, and the helpers that decide how honestly a dish's macros and allergens
are described. It needs no credentials — `jest.setup.js` supplies placeholder
Firebase config, and nothing in the suite touches the network.

## Repo layout

| Path | What is in it |
| --- | --- |
| `backend/accounts/` | Firebase identity, token verification, the API error envelope |
| `backend/dining/` | Dine On Campus scraper, menu curation, public menu endpoints |
| `backend/tracker/` | Everything a user owns: profile, strategy, food log, weigh-ins |
| `frontend/aggie-meal-prep/` | The Expo app |
| `frontend/aggie-meal-prep/__tests__/` | The client suite |
| `data/dining/` | A real scrape snapshot, so development needs no network |
| `design/` | Approved screens, the design canvas handoff, the ERD |
| `docs/` | Plan, API reference, auth setup, deployment |

## Docs

- `docs/PLAN.md` — architecture decisions and the work breakdown
- `docs/API.md` — endpoint reference
- `docs/AUTH.md` — Firebase, Google and Apple sign-in setup
- `docs/MENUS.md` — how raw menus become usable food rows, and what is estimated
- `docs/DEPLOY.md` — AWS and EAS
