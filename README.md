# AggieMealPrep

A macro-tracking iPhone app for Texas A&M students. Logs food from campus dining halls, nearby restaurants, and custom entries; calorie and macro targets adapt weekly from logged weight and intake.

## Tech stack

- **Client:** React Native (Expo) — lets the whole app be built, run on a physical iPhone (via Expo Go), and shipped to the App Store (via EAS Build) without needing a Mac
- **Backend:** Django (`backend/`). Campus menus are loaded with `python manage.py scrape_dining`
- **Database:** SQLite locally (`backend/db.sqlite3`). PostgreSQL when deployed

## Hosting

- **Backend:** AWS App Runner
- **Database:** AWS RDS for PostgreSQL
- Cheaper alternative if budget is tight: AWS Lightsail (flat monthly price, bundles compute + optionally a managed Postgres instance) instead of App Runner + RDS.

## Repo layout

- `wireframe/rendered/` — rendered design screens (light + dark) and the gallery `index.html` used to review them, including the approved `screens-final/` set (Login, Onboarding, Dashboard, Food Log, Add Food, Strategy, More)
- `wireframe/aggiemealprep-design.zip` — the original design-canvas handoff the rendered screens were built from
- `INSPIRATION.md` — design research notes (Mobbin/Dribbble/Behance) used to refine the approved design
- `wireframe/rendered/screens/DataModel.html` — the entity-relationship diagram for the Postgres schema
