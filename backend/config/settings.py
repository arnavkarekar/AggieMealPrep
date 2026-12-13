"""Django settings for AggieMealPrep.

Two stores, one per kind of data:

* **Postgres (SQLite locally)** is the system of record for everything a user
  owns -- profile, strategy, food log, weigh-ins, custom foods -- reached over
  the DRF API under ``/api/``.
* **Firebase Auth** is the identity provider only. The Expo app signs in with
  Firebase (email/password, Google, Apple) and sends the resulting ID token as
  ``Authorization: Bearer <token>``; ``accounts.authentication`` verifies it
  with the Admin SDK and maps the uid onto a Django user.

Firestore is deliberately *not* in the data path: the per-user documents it
would hold are the same rows the API serves, and keeping one source of truth
means the strategy maths and the weekly adaptation run in one place.
"""

import json
import os
from pathlib import Path

import dj_database_url
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
REPO_ROOT = BASE_DIR.parent

load_dotenv(BASE_DIR / ".env")


def _env_bool(name: str, default: bool) -> bool:
    raw = os.environ.get(name)
    if raw is None:
        return default
    return raw.strip().lower() in {"1", "true", "yes", "on"}


def _env_list(name: str, default: list[str]) -> list[str]:
    raw = os.environ.get(name)
    if not raw:
        return default
    return [part.strip() for part in raw.split(",") if part.strip()]


# --------------------------------------------------------------------------
# Firebase Admin SDK
# --------------------------------------------------------------------------
# Admin SDK key only. The web config (apiKey, appId, ...) is not a service
# account and is read by the Expo app instead. In production the same JSON is
# supplied through FIREBASE_SERVICE_ACCOUNT_JSON rather than a file on disk.
FIREBASE_SECRETS_DIR = BASE_DIR / "secrets"

FIREBASE_CREDENTIALS_PATH = Path(
    os.environ.get("FIREBASE_CREDENTIALS_PATH", FIREBASE_SECRETS_DIR / "firebase-admin.json")
)

#: The key's home is ``backend/secrets/firebase-admin.json`` -- one gitignored
#: directory, named for what is in it, so nothing secret sits next to code.
#:
#: These globs are the fallback. "Generate new private key" saves a file named
#: like ``aggiemealprep-firebase-adminsdk-fbsvc-ceb8748ae7.json``, and expecting
#: someone to rename it to match a path they cannot see is a good way to spend
#: an afternoon on a 401, so the download is accepted as-is wherever it lands in
#: ``backend/``. The explicit FIREBASE_CREDENTIALS_PATH and
#: FIREBASE_SERVICE_ACCOUNT_JSON still win.
FIREBASE_KEY_GLOBS = ("firebase-admin*.json", "*-firebase-adminsdk-*.json", "serviceAccount*.json")


def _looks_like_service_account(info: object) -> bool:
    return (
        isinstance(info, dict)
        and info.get("type") == "service_account"
        and bool(info.get("private_key"))
    )


def _read_json(path: Path) -> dict | None:
    try:
        with path.open() as handle:
            return json.load(handle)
    except (OSError, json.JSONDecodeError):
        return None


def _discover_service_account() -> tuple[dict | None, list[Path]]:
    """Find an Admin SDK key on disk, and report near-misses.

    The near-misses matter. The web config is often saved as
    ``serviceAccountKey.json`` because the name sounds right, and a loader that
    silently returns None for it leaves you with a server that rejects every
    token and no clue why.
    """
    rejected: list[Path] = []
    for directory in (FIREBASE_SECRETS_DIR, BASE_DIR, BASE_DIR / "config"):
        for pattern in FIREBASE_KEY_GLOBS:
            for candidate in sorted(directory.glob(pattern)):
                info = _read_json(candidate)
                if _looks_like_service_account(info):
                    return info, rejected
                if info is not None:
                    rejected.append(candidate)
    return None, rejected

#: Set when the Admin SDK came up. ``accounts.authentication`` refuses to verify
#: tokens without it rather than silently trusting whatever it is handed.
FIREBASE_READY = False


#: Files that exist, parse, but are not Admin SDK keys. Reported once at
#: startup so the cause of a 401 is in the log instead of in a debugger.
FIREBASE_REJECTED_FILES: list[Path] = []


def _note_rejected(path: Path) -> None:
    """Record a near-miss once. Settings reads the key more than once (the
    project id is taken from it too), so appending blindly double-reports."""
    if path not in FIREBASE_REJECTED_FILES:
        FIREBASE_REJECTED_FILES.append(path)


def _firebase_service_account() -> dict | None:
    inline = os.environ.get("FIREBASE_SERVICE_ACCOUNT_JSON", "").strip()
    if inline:
        try:
            return json.loads(inline)
        except json.JSONDecodeError:
            return None

    if FIREBASE_CREDENTIALS_PATH.is_file():
        info = _read_json(FIREBASE_CREDENTIALS_PATH)
        if _looks_like_service_account(info):
            return info
        if info is not None:
            _note_rejected(FIREBASE_CREDENTIALS_PATH)

    info, rejected = _discover_service_account()
    for path in rejected:
        _note_rejected(path)
    return info


def _init_firebase() -> bool:
    info = _firebase_service_account()
    if not _looks_like_service_account(info):
        return False
    import firebase_admin
    from firebase_admin import credentials

    if not firebase_admin._apps:
        firebase_admin.initialize_app(credentials.Certificate(info))
    return True


FIREBASE_READY = _init_firebase()

#: Firebase project the ID tokens must be issued for. Taken from the service
#: account when there is one so a token from another project is rejected.
FIREBASE_PROJECT_ID = os.environ.get("FIREBASE_PROJECT_ID", "") or (
    (_firebase_service_account() or {}).get("project_id", "")
)

# --------------------------------------------------------------------------
# Core
# --------------------------------------------------------------------------
SECRET_KEY = os.environ.get("DJANGO_SECRET_KEY", "dev-only-not-for-production")
DEBUG = _env_bool("DJANGO_DEBUG", True)
ALLOWED_HOSTS = _env_list(
    "DJANGO_ALLOWED_HOSTS",
    ["localhost", "127.0.0.1", "0.0.0.0", ".apprunner.amazonaws.com"],
)
CSRF_TRUSTED_ORIGINS = _env_list("DJANGO_CSRF_TRUSTED_ORIGINS", [])

#: Dev convenience: when the token verifier is unavailable (no service account
#: on this machine) treat requests as this uid instead of rejecting them. Never
#: honoured unless DEBUG is on as well.
DEV_FAKE_UID = os.environ.get("DEV_FAKE_UID", "")

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "rest_framework",
    "corsheaders",
    "django_filters",
    "accounts",
    "dining",
    "tracker",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "corsheaders.middleware.CorsMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"
WSGI_APPLICATION = "config.wsgi.application"
ASGI_APPLICATION = "config.asgi.application"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

# --------------------------------------------------------------------------
# Database
# --------------------------------------------------------------------------
# DATABASE_URL wins when set (RDS in production); SQLite otherwise.
DATABASES = {
    "default": dj_database_url.config(
        default=f"sqlite:///{BASE_DIR / 'db.sqlite3'}",
        conn_max_age=600,
        conn_health_checks=True,
    )
}

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

LANGUAGE_CODE = "en-us"
TIME_ZONE = "America/Chicago"
USE_I18N = True
USE_TZ = True

STATIC_URL = "static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    "staticfiles": {"BACKEND": "whitenoise.storage.CompressedManifestStaticFilesStorage"},
}
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# --------------------------------------------------------------------------
# API
# --------------------------------------------------------------------------
REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "accounts.authentication.FirebaseAuthentication",
        "rest_framework.authentication.SessionAuthentication",
    ],
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.IsAuthenticated"],
    "DEFAULT_RENDERER_CLASSES": ["rest_framework.renderers.JSONRenderer"]
    + (["rest_framework.renderers.BrowsableAPIRenderer"] if DEBUG else []),
    "DEFAULT_PAGINATION_CLASS": "rest_framework.pagination.LimitOffsetPagination",
    "PAGE_SIZE": 50,
    "DEFAULT_FILTER_BACKENDS": ["django_filters.rest_framework.DjangoFilterBackend"],
    "EXCEPTION_HANDLER": "accounts.errors.api_exception_handler",
    "DEFAULT_THROTTLE_CLASSES": ["rest_framework.throttling.ScopedRateThrottle"],
    "DEFAULT_THROTTLE_RATES": {"write": "240/min", "search": "120/min"},
}

# Expo dev server, Expo Go and the web build all call the API from origins that
# are not this host, so the API is CORS-open in development and allow-listed in
# production. Credentials are the bearer token, never a cookie.
CORS_ALLOW_ALL_ORIGINS = DEBUG
CORS_ALLOWED_ORIGINS = _env_list("DJANGO_CORS_ALLOWED_ORIGINS", [])
CORS_ALLOW_HEADERS = ["authorization", "content-type", "accept", "origin", "user-agent"]

# Snapshot written by the standalone scraper. `scrape_dining --from-json` reads it.
DINING_DATA_DIR = Path(os.environ.get("DINING_DATA_DIR", REPO_ROOT / "data" / "dining"))

# --------------------------------------------------------------------------
# Production hardening (no-ops while DEBUG is on)
# --------------------------------------------------------------------------
if not DEBUG:
    SECURE_SSL_REDIRECT = _env_bool("DJANGO_SECURE_SSL_REDIRECT", True)
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True
    SECURE_HSTS_SECONDS = 60 * 60 * 24 * 30
    SECURE_HSTS_INCLUDE_SUBDOMAINS = True
    SECURE_CONTENT_TYPE_NOSNIFF = True
    X_FRAME_OPTIONS = "DENY"

LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {"simple": {"format": "{levelname} {name} {message}", "style": "{"}},
    "handlers": {"console": {"class": "logging.StreamHandler", "formatter": "simple"}},
    "root": {"handlers": ["console"], "level": os.environ.get("DJANGO_LOG_LEVEL", "INFO")},
}
