#!/usr/bin/env bash
# Respaldo diario de PostgreSQL (programar con cron en el servidor Debian, p. ej. 03:15).
# Conserva 14 días; cifra con GPG si BACKUP_GPG_RECIPIENT está definido y copia a R2 con rclone si existe.
set -euo pipefail
cd "$(dirname "$0")/../.."
STAMP=$(date +%Y%m%d-%H%M%S)
DIR=${BACKUP_DIR:-/var/backups/croquetas}
mkdir -p "$DIR"
docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -Fc "$POSTGRES_DB"' > "$DIR/db-$STAMP.dump"
if [ -n "${BACKUP_GPG_RECIPIENT:-}" ]; then
  gpg --batch --yes -r "$BACKUP_GPG_RECIPIENT" -e "$DIR/db-$STAMP.dump" && rm "$DIR/db-$STAMP.dump"
fi
find "$DIR" -name 'db-*' -mtime +14 -delete
if command -v rclone >/dev/null && [ -n "${RCLONE_REMOTE:-}" ]; then
  rclone copy "$DIR" "$RCLONE_REMOTE/croquetas-backups" --max-age 25h
fi
echo "Respaldo listo en $DIR"
