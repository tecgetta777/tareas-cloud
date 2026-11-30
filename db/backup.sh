#!/usr/bin/env bash
# Respaldo lógico con el rol de solo lectura. Uso: BACKUP_DATABASE_URL=... bash db/backup.sh [directorio]
# Programado diariamente en .github/workflows/backup.yml (artefacto cifrado, retención 30 días).
set -euo pipefail
: "${BACKUP_DATABASE_URL:?Defina BACKUP_DATABASE_URL (rol tareas_ro)}"
DIR="${1:-backups}"; mkdir -p "$DIR"
F="$DIR/tareas_$(date -u +%Y%m%dT%H%M%SZ).dump"
pg_dump "$BACKUP_DATABASE_URL" --format=custom --no-owner --no-privileges --file "$F"
pg_restore --list "$F" > /dev/null   # verificación de integridad del archivo
sha256sum "$F" > "$F.sha256"
echo "respaldo OK: $F ($(du -h "$F" | cut -f1))"
