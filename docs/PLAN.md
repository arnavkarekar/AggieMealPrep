# AggieMealPrep — plan to a working app

Status at the start of this push: a complete, well-built **UI shell**. Seven
screens exist and look right, the theme and component library are real, and
Firebase email/password sign-in works. Everything behind the glass is seed
data in `store/seedData.ts` plus an AsyncStorage cache. Django held a dining
scraper and an admin site and served no API.

So the gap is not screens. It is: **nothing is stored anywhere a second device
can see, there is no API, and the 25 000 scraped menu items never reach the
app.**

## Architecture decisions taken (no round trip needed)

| Decision | Chosen | Why |
| --- | --- | --- |
| System of record | **Postgres via Django/DRF** (SQLite locally) | The ERD, the README's AWS plan and the weekly macro adaptation all want server-side logic and joins. One source of truth. |
| Identity | **Firebase Auth** (email/password, Google, Apple) | Already wired, free, handles password resets and OAuth redirects; the server only verifies ID tokens. |
| Firestore | **Not in the data path** | It would duplicate the same rows the API serves and split the strategy maths across two places. `firestore.rules` is kept, marked unused. |
| Offline | **AsyncStorage cache + write queue** | A student in a basement dining hall has no signal; writes must not be lost. |
| Auth transport | `Authorization: Bearer <firebase-id-token>` | No cookies, no CSRF, works identically in Expo Go and a release build. |
| Error shape | `{"error": {code, message, fields?}}` everywhere | One branch in the client. |

## Work-streams

Three agents run in parallel on **disjoint files**. The shared contracts
(`accounts/`, `config/settings.py`, `config/urls.py`, `lib/api.ts`) were
written first and are frozen — streams extend, never edit, them.

### Stream A — Identity & OAuth
Owns `backend/accounts/{views,serializers,urls}.py`, `frontend/lib/firebase.ts`,
`frontend/lib/oauth.ts`, `frontend/app/login.tsx`, `app.json`.

- A1 Google sign-in (`expo-auth-session` → Firebase credential), iOS/Android/web
- A2 Apple sign-in on iOS — App Store requires it once Google is offered
- A3 Account linking: same email through two providers must be one account
- A4 Email verification, password reset, re-auth before destructive actions
- A5 `GET /api/auth/me`, `POST /api/auth/providers`, `DELETE /api/auth/account`
- A6 Rewrite `renderField` in login.tsx as a real component (React Compiler
      rejects reading a ref from a render helper)
- A7 Deep-link / redirect-URI config for Expo Go, dev build and standalone
- A8 Tests: token verification accept/reject, identity sync, provider merge

### Stream B — Menu curation
Owns all of `backend/dining/`, `scripts/tamu_dining/`, `data/dining/`.

- B1 Curation models: `CuratedFood` (one row per dish per location, stable id),
      `FoodNutrition`, `NutritionSource`
- B2 Normalise names, dedup across periods/stations/days, drop drink-list
      misassignments (the `misassigned` quality flag already detects them)
- B3 Macro backfill: ~60 % of scraped items have null macros. Infer from
      portion + ingredient text + a USDA-derived reference table; record
      confidence and never present an estimate as measured
- B4 Dietary & allergen inference from ingredient strings, mapped onto the
      exact tag vocabulary in `store/dietary.ts`
- B5 Price model: dining-hall swipe vs retail à-la-carte, per-location
- B6 `GET /api/dining/locations/`, `/menus/?date=`, `/foods/?q=&location=&tag=`
      — paginated, cached, filterable, with macro + price + tags per item
- B7 Daily refresh: idempotent `curate_dining` command, safe to re-run
- B8 Tests against the real 2026-12-09 snapshot: ≥90 % of dining-hall items
      come out with usable macros, no duplicates, no drinks on food stations

### Stream C — Per-user CRUD API
Owns all of `backend/tracker/`, `frontend/store/remote.ts`, `frontend/lib/sync.ts`.

- C1 Models: `Profile`, `StrategyConfig`, `LogDay`, `LogEntry`, `CustomFood`,
      `WeighIn`, every one scoped to a user, matching `store/types.ts`
- C2 Full CRUD under `/api/me/…` with validation and per-user isolation tests
- C3 Server-side strategy maths (port `computeStrategyPlan`) so the plan is
      identical on every device, plus the **weekly adaptation** the README
      promises: re-fit expenditure from logged weight trend vs logged intake
- C4 Daily rollups: totals, spend, streaks — computed server-side
- C5 `frontend/store/remote.ts`: typed client for every endpoint
- C6 `frontend/lib/sync.ts`: offline write queue, last-write-wins per field,
      replay on reconnect, never lose a logged meal
- C7 Migration of existing AsyncStorage state into the API on first run
- C8 Tests: isolation, validation, adaptation maths, queue replay

### Stream D — Integration (mine)
`store/AppContext.tsx`, the five screens, docs, deployment.

- D1 Wire AppContext onto remote + sync, keeping the cache as fallback
- D2 Dashboard, Food Log, Strategy, More on real data
- D3 `add-food.tsx` against the curated food search (debounced, paginated)
- D4 New: browse a dining hall's menu by period/station
- D5 Weigh-in entry, meal reminders, unit switching actually applied
- D6 `docs/API.md`, `docs/DEPLOY.md`, README rewrite
- D7 End-to-end check: sign up → onboard → log → see targets adapt

## Gates every stream must pass

```bash
# backend
cd backend && .venv/bin/python manage.py check && .venv/bin/python manage.py test
# client
cd frontend/aggie-meal-prep && npx tsc --noEmit && npx expo lint
```
