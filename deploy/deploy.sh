#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(dirname "$SCRIPT_DIR")"

cd "$REPO_ROOT"

# Check .env.production exists
if [ ! -f .env.production ]; then
  echo "ERROR: .env.production not found."
  echo "Copy .env.production.example to .env.production and fill in values."
  exit 1
fi

# Use --env-file so compose interpolates from the file natively
# without exporting every secret into every child build process.
COMPOSE_CMD=(docker compose --env-file .env.production -f compose.prod.yaml)

# Source a minimal subset of vars only for the final echo summary below.
# Scoped to this script; not exported to subprocesses.
API_DOMAIN=$(grep -E '^API_DOMAIN=' .env.production | cut -d= -f2- || true)
APP_DOMAIN=$(grep -E '^APP_DOMAIN=' .env.production | cut -d= -f2- || true)
MAIL_DOMAIN=$(grep -E '^MAIL_DOMAIN=' .env.production | cut -d= -f2- || true)

NO_CACHE=false
if [[ "${1:-}" == "--no-cache" ]] || [[ "${2:-}" == "--no-cache" ]]; then
  NO_CACHE=true
fi

echo "Building and starting services..."
if [[ "$NO_CACHE" == "true" ]]; then
  "${COMPOSE_CMD[@]}" build --no-cache
  "${COMPOSE_CMD[@]}" up -d --remove-orphans
else
  "${COMPOSE_CMD[@]}" up -d --build --remove-orphans
fi

echo ""
echo "Services starting. Check logs with:"
echo "  docker compose --env-file .env.production -f compose.prod.yaml logs -f"
echo ""
echo "Endpoints (configure in .env.production):"
echo "  API:       https://${API_DOMAIN:-your-api.example.com}"
echo "  App:       https://${APP_DOMAIN:-your-app.example.com}"
echo "  Mail:      https://${MAIL_DOMAIN:-your-mail.example.com}"
