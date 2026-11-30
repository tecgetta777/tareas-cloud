# Runbook: aprovisionamiento, despliegue y reversión

## 1. Aprovisionamiento inicial (una sola vez)
1. **Neon**: crear proyecto `tareas` (PostgreSQL 16, región us-east-2). Copiar la cadena del propietario solo a la terminal local.
2. Crear roles con contraseñas aleatorias (no quedan en el historial de la shell si se exportan desde un gestor):
   ```bash
   export OWNER_PW=$(openssl rand -hex 24) APP_PW=$(openssl rand -hex 24) RO_PW=$(openssl rand -hex 24)
   psql "$NEON_OWNER_URL" -v owner_pw="$OWNER_PW" -v app_pw="$APP_PW" -v ro_pw="$RO_PW" -f db/roles.sql
   MIGRATION_DATABASE_URL="postgres://tareas_owner:$OWNER_PW@<host>/tareas?sslmode=require" node backend/scripts/migrate.js
   psql "$NEON_OWNER_URL" -v owner_pw=x -v app_pw=x -v ro_pw=x -f db/roles.sql   # re-aplica permisos (idempotente)
   ```
3. **Render**: *New → Blueprint* apuntando al repositorio (lee `render.yaml`); cargar `DATABASE_URL`, `CORS_ORIGINS`, `LOAD_TEST_TOKEN`.
4. **Vercel**: importar el repositorio con *Root Directory* `frontend`; definir `VITE_API_URL`.
5. **GitHub**: crear el entorno `production` con los secretos de `docs/configuracion.md` y, opcionalmente, aprobación manual.

## 2. Flujo reproducible (automatizado en `.github/workflows/pipeline.yml`)
| Etapa | Qué hace | Falla si… |
|---|---|---|
| seguridad | gitleaks (historial completo) + `npm audit` (high) | hay un secreto o una vulnerabilidad alta |
| backend | PostgreSQL 16 efímero → `roles.sql` → migraciones → 10 pruebas de integración con el rol `tareas_app` | alguna prueba falla |
| frontend | 4 pruebas unitarias + build de producción | el build o las pruebas fallan |
| desplegar (solo `main`) | migraciones → deploy del commit exacto en Render → build/deploy en Vercel → prueba de humo → prueba de carga | humo o umbral p97,5 < 800 ms |

Render solo enruta tráfico a la nueva instancia cuando `/health/ready` responde 200 (despliegue sin caída);
la instancia anterior recibe `SIGTERM` y cierra conexiones ordenadamente.

## 3. Estrategia de reversión
| Componente | Automática | Manual |
|---|---|---|
| Back-end | si la prueba de humo falla, `scripts/rollback.sh <deploy_previo>` (API de Render; reutiliza el artefacto anterior, sin recompilar) | Render → Events → *Rollback*; o `git revert` + push |
| Front-end | `vercel rollback` en el mismo paso | Vercel → Deployments → *Instant Rollback* / *Promote* |
| Base de datos | — | migraciones solo **aditivas** (patrón expand/contract): el código N-1 sigue funcionando con el esquema N, así que revertir la app no exige revertir la BD. Ante corrupción de datos: restaurar con `db/restore.sh` (o PITR de Neon) en una **rama** de Neon, validar y promoverla |

Como `autoDeploy: false`, un rollback no se ve sobrescrito por un despliegue automático posterior; el siguiente
despliegue ocurre solo cuando el pipeline vuelve a pasar en `main`.

**Objetivos**: RTO ≈ 5 min (rollback de app), RPO ≤ 24 h con `pg_dump` (minutos con el historial de Neon).

## 4. Operación
- **Logs**: Render → Logs (JSON de pino, con `x-request-id` para correlacionar con el cliente).
- **Métricas**: `curl -H "Authorization: Bearer $METRICS_TOKEN" https://tareas-api.onrender.com/metrics`.
- **Prueba de carga manual**: `BASE_URL=... LOAD_TEST_TOKEN=... PERF_SOLO_LECTURA=1 node perf/load.mjs 30 10 salida.json`.
- **Probar un respaldo**: `bash db/restore.sh backups/<archivo>.dump` contra una rama de Neon (ensayo mensual).
