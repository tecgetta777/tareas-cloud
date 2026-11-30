#!/usr/bin/env bash
# Reversión del back-end al deploy anterior (reutiliza su artefacto de build: no recompila).
# Uso: RENDER_API_KEY=... RENDER_SERVICE_ID=srv-... bash scripts/rollback.sh <deployId-anterior>
# Front-end: `vercel rollback` (o "Instant Rollback" en el panel) vuelve al deployment previo.
# Base de datos: las migraciones son aditivas (expand/contract); si hiciera falta, restaurar
# un respaldo en una rama de Neon con db/restore.sh y promoverla.
set -euo pipefail
: "${RENDER_API_KEY:?}"; : "${RENDER_SERVICE_ID:?}"; DEP="${1:?deployId}"
curl -fsS -X POST "https://api.render.com/v1/services/$RENDER_SERVICE_ID/rollback" \
  -H "Authorization: Bearer $RENDER_API_KEY" -H "Content-Type: application/json" \
  -d "{\"deployId\":\"$DEP\"}" | jq -r '"rollback iniciado: " + .id'
