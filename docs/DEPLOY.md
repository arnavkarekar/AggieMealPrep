# Deploying AggieMealPrep

Two halves ship separately: the Django API to AWS, and the Expo app to the App
Store through EAS. Neither needs a Mac.

## 1. The API

### What runs where

| Piece | Service | Notes |
| --- | --- | --- |
| API | App Runner, from `backend/Dockerfile` | 1 vCPU / 2 GB is plenty; it is nearly all I/O wait |
| Database | RDS for PostgreSQL | `db.t4g.micro` to start |
| Secrets | Secrets Manager | Referenced by `apprunner.yaml`, never committed |
| Static files | WhiteNoise, inside the container | Only the admin's CSS; not worth a bucket |

If the budget is tight, Lightsail at a flat monthly price runs the same
container and a managed Postgres instance for less, at the cost of App
Runner's autoscaling. Nothing in the code cares which you pick.

### Secrets to create

```bash
aws secretsmanager create-secret --name aggiemealprep/django-secret \
  --secret-string "$(python -c 'import secrets;print(secrets.token_urlsafe(64))')"

aws secretsmanager create-secret --name aggiemealprep/database-url \
  --secret-string 'postgres://USER:PASS@HOST:5432/aggiemealprep'

# The Firebase Admin SDK service account, as one JSON string. This is what
# lets the API verify ID tokens; without it every request is rejected.
aws secretsmanager create-secret --name aggiemealprep/firebase-service-account \
  --secret-string "$(cat backend/secrets/firebase-admin.json)"

aws secretsmanager create-secret --name aggiemealprep/allowed-hosts \
  --secret-string 'api.aggiemealprep.com,.apprunner.amazonaws.com'
```

Then fill the four `value-from` ARNs in `apprunner.yaml`.

### Deploy

```bash
aws ecr create-repository --repository-name aggiemealprep-api
docker build -t aggiemealprep-api backend/
docker tag aggiemealprep-api:latest "$ECR_URI:latest"
aws ecr get-login-password | docker login --username AWS --password-stdin "$ECR_URI"
docker push "$ECR_URI:latest"
# Create the App Runner service from that image, with apprunner.yaml's env
# and secrets, health check path /api/health/.
```

Migrations run on container start, so a deploy is also a migration. That is
fine for one instance and for additive migrations; a destructive migration on
a multi-instance service wants a one-off task instead.

### Daily menu refresh

The menus change every day, so something has to re-scrape. Cheapest that
works: an EventBridge scheduled rule firing a small ECS task (or a Lambda with
the same image) that runs

```bash
python manage.py scrape_dining --curate
```

once a night, around 04:00 America/Chicago — Dine On Campus has published the
day's menus by then and nobody is using the app.

### Environment variables

| Name | Required | Meaning |
| --- | --- | --- |
| `DJANGO_SECRET_KEY` | yes in production | Session and signing key |
| `DJANGO_DEBUG` | yes (`0`) | Anything but `0` turns on debug and opens CORS |
| `DATABASE_URL` | yes in production | Falls back to local SQLite |
| `DJANGO_ALLOWED_HOSTS` | yes in production | Comma-separated |
| `DJANGO_CORS_ALLOWED_ORIGINS` | only for the web build | Comma-separated |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | yes | Inline service account; or `FIREBASE_CREDENTIALS_PATH` |
| `FIREBASE_PROJECT_ID` | no | Read from the service account when absent |
| `DEV_FAKE_UID` | never in production | Serves every request as one uid; ignored unless `DJANGO_DEBUG` is on |

`python manage.py check --deploy` passes clean except `SECURE_HSTS_PRELOAD`,
which is left off deliberately: submitting a domain to the browser preload
list is effectively permanent and should be a decision, not a default.

## 2. The app

```bash
cd frontend/aggie-meal-prep
npx eas-cli@latest build --profile production --platform ios
npx eas-cli@latest submit --platform ios
```

Before the first build:

- Set `EXPO_PUBLIC_API_URL` to the App Runner URL in the EAS build profile's
  `env` (an `EXPO_PUBLIC_*` value is baked into the bundle, so each profile
  needs its own).
- Add the Firebase web config and Google OAuth client IDs to the same profile.
- Apple sign-in must be enabled on the bundle identifier in the Apple
  Developer portal; Google sign-in needs the reversed client ID as a URL
  scheme. See `docs/AUTH.md`.

An `EXPO_PUBLIC_*` variable is public by definition — it ships inside the
JavaScript bundle. That is correct for the Firebase web config and the OAuth
client IDs, which are designed to be public, and wrong for anything else. The
service account never goes near the client.

### Over-the-air updates

`npx eas-cli@latest update --branch production` ships JavaScript changes
without a review cycle. Native changes — a new config plugin, a new native
module — still need a build.
