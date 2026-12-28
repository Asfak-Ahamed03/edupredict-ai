#!/bin/sh
# Container start-up: bring the database schema up to date, optionally add demo data, start the API.
set -e

echo "Applying database migrations..."
alembic upgrade head

if [ "$SEED_DEMO" = "true" ]; then
  # Adds demo users and students only when the database is empty; never wipes data.
  python -m scripts.seed
fi

# Hosts like Render choose the port through $PORT; Docker compose uses 8000.
exec uvicorn app.main:app --host 0.0.0.0 --port "${PORT:-8000}" --proxy-headers --forwarded-allow-ips "*"