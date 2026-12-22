#!/bin/sh
# Dump the QuickCloud database into ./backups using Compose credentials.
set -eu

cd "$(dirname "$0")/.."

if [ -f .env ]; then
    set -a
    . ./.env
    set +a
fi

BACKUP_DIR="${BACKUP_DIR:-./backups}"
mkdir -p "$BACKUP_DIR"

DB_NAME="${POSTGRES_DB:-quickcloud}"
DB_USER="${POSTGRES_USER:-quickcloud}"
FILE="$BACKUP_DIR/quickcloud-$(date +%F-%H%M).sql"

docker compose exec -T db pg_dump -U "$DB_USER" "$DB_NAME" > "$FILE"
echo "Backup written to $FILE"
