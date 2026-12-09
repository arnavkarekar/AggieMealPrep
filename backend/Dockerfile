# App Runner builds from this image. Python 3.12 to match local development.
FROM python:3.12-slim AS base

# Bytecode on import costs startup time in a container that is replaced, not
# kept; unbuffered output is what makes logs show up in CloudWatch live.
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PORT=8000

WORKDIR /app

# curl_cffi (the scraper's TLS layer) and psycopg both need a compiler and
# libcurl headers at install time, not at run time, so they go in one layer
# that is thrown away afterwards.
RUN apt-get update \
 && apt-get install -y --no-install-recommends build-essential libcurl4-openssl-dev libssl-dev \
 && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install -r requirements.txt \
 && apt-get purge -y build-essential libcurl4-openssl-dev libssl-dev \
 && apt-get autoremove -y

COPY . .

# Collected at build time: the running container has no writable repo and
# WhiteNoise serves from STATIC_ROOT. A dummy key is fine here because nothing
# is signed during collectstatic.
RUN DJANGO_SECRET_KEY=build-only DJANGO_DEBUG=0 python manage.py collectstatic --noinput

# Never run as root in a container that faces the internet.
RUN useradd --create-home --shell /usr/sbin/nologin app \
 && chown -R app:app /app
USER app

EXPOSE 8000

# Two workers with threads rather than many processes: this service is almost
# entirely waiting on Postgres, and App Runner's smallest instance has 1 vCPU.
CMD ["sh", "-c", "python manage.py migrate --noinput && exec gunicorn config.wsgi:application --bind 0.0.0.0:${PORT} --workers 2 --threads 4 --timeout 60 --access-logfile - --error-logfile -"]
