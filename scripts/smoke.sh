#!/usr/bin/env bash
# Prueba de humo post-despliegue. Uso: bash scripts/smoke.sh https://api... https://web... [version-esperada]
set -euo pipefail
API="${1:?url api}"; WEB="${2:?url web}"; VER="${3:-}"
fail() { echo "SMOKE FALLÓ: $*"; exit 1; }
for i in $(seq 1 12); do curl -fsS "$API/health/ready" -o /tmp/ready.json && break; sleep 10; done  # tolera arranque en frío
jq -e '.bd=="ok"' /tmp/ready.json >/dev/null || fail "readiness"
[ -z "$VER" ] || jq -e --arg v "${VER:0:7}" '.version==$v' /tmp/ready.json >/dev/null || fail "versión desplegada distinta de $VER"
[ "$(curl -s -o /dev/null -w '%{http_code}' "${API/https:/http:}/health")" != 200 ] || fail "HTTP sin redirigir a HTTPS"
curl -fsS "$API/api/tareas?limite=1" | jq -e '.datos' >/dev/null || fail "listado"
O=$(curl -sI -H "Origin: $WEB" "$API/api/tareas?limite=1" | tr -d '\r' | awk -F': ' 'tolower($1)=="access-control-allow-origin"{print $2}')
[ "$O" = "$WEB" ] || fail "CORS para $WEB"
curl -fsS "$WEB" | grep -q '<div id="root">' || fail "front-end"
echo "smoke OK"
