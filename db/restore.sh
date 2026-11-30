#!/usr/bin/env bash
# Restauración (reversión de datos). Uso: RESTORE_DATABASE_URL=... bash db/restore.sh archivo.dump
# Restaurar SIEMPRE primero en una rama/BD de prueba (Neon branch) con db/roles.sql ya aplicado, validar y luego promover.
set -euo pipefail
: "${RESTORE_DATABASE_URL:?Defina RESTORE_DATABASE_URL (rol tareas_owner)}"
F="${1:?Indique el archivo .dump}"
[ -f "$F.sha256" ] && sha256sum -c "$F.sha256"
pg_restore --dbname "$RESTORE_DATABASE_URL" --clean --if-exists --no-owner --role=tareas_owner --single-transaction "$F"
echo "restauración completada desde $F"
