#!/usr/bin/env bash
# Despliega un commit concreto del back-end en Render y espera el resultado.
# Uso: RENDER_API_KEY=... RENDER_SERVICE_ID=srv-... bash scripts/deploy-render.sh <commit-sha>
# Imprime el deployId para poder revertir con scripts/rollback.sh si falla la prueba de humo.
set -euo pipefail
: "${RENDER_API_KEY:?}"; : "${RENDER_SERVICE_ID:?}"; SHA="${1:?commit sha}"
API=https://api.render.com/v1/services/$RENDER_SERVICE_ID
auth=(-H "Authorization: Bearer $RENDER_API_KEY" -H "Accept: application/json")

# deploy "live" actual = punto de reversión
PREV=$(curl -fsS "${auth[@]}" "$API/deploys?limit=10" | jq -r '[.[].deploy | select(.status=="live")][0].id // empty')
echo "deploy_previo=$PREV" >> "${GITHUB_OUTPUT:-/dev/null}"
ID=$(curl -fsS "${auth[@]}" -H "Content-Type: application/json" -X POST "$API/deploys" \
     -d "{\"commitId\":\"$SHA\",\"clearCache\":\"do_not_clear\"}" | jq -r .id)
echo "deploy iniciado: $ID (previo: ${PREV:-ninguno})"
for i in $(seq 1 60); do
  ST=$(curl -fsS "${auth[@]}" "$API/deploys/$ID" | jq -r .status)
  case "$ST" in
    live) echo "deploy $ID en vivo"; exit 0;;
    build_failed|update_failed|canceled|deactivated) echo "deploy $ID falló: $ST"; exit 1;;
  esac
  sleep 10
done
echo "tiempo de espera agotado"; exit 1
