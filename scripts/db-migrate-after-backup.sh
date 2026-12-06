#!/usr/bin/env bash
set -euo pipefail

if [ -z "${DATABASE_URL:-}" ] && [ -f .env ]; then
  set -a
  . ./.env
  set +a
fi

: "${DATABASE_URL:?DATABASE_URL is required}"

backup_file="$(./scripts/db-backup.sh)"
echo "backup created: $backup_file"
pnpm db:migrate
./scripts/db-verify-schema.sh
HORIZON_PROTECTED_BACKUP="$backup_file" ./scripts/db-prune-backups.sh
