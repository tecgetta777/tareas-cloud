# Evidencia de configuración (sin secretos)

Ningún secreto vive en el repositorio. Cada valor sensible se guarda en el almacén de secretos
de la plataforma que lo usa; aquí solo se documenta **el nombre, dónde se define y quién lo lee**.
Los valores reales se muestran enmascarados (`****`).

## Back-end — Render → *tareas-api* → Environment
| Variable | Valor / origen | Notas |
|---|---|---|
| `NODE_ENV` | `production` | render.yaml |
| `PORT` | inyectado por Render (dinámico) | el código usa `process.env.PORT`, nunca un puerto fijo |
| `DATABASE_URL` | `postgres://tareas_app:****@ep-****.us-east-2.aws.neon.tech/tareas?sslmode=require` | rol de mínimo privilegio, TLS obligatorio |
| `DB_POOL_MAX` | `5` | por debajo del `CONNECTION LIMIT 20` del rol |
| `CORS_ORIGINS` | `https://tareas-web.vercel.app` | lista explícita; `*` es rechazado al arrancar |
| `METRICS_TOKEN` | `****` (generado por Render) | protege `/metrics` |
| `LOAD_TEST_TOKEN` | `****` | exime del rate limit solo a la prueba de carga del pipeline |
| `RATE_LIMIT_PER_MIN` | `300` | por IP, en `/api` |
| Health Check Path | `/health/ready` | render.yaml |

## Front-end — Vercel → *tareas-web* → Settings → Environment Variables
| Variable | Production | Preview |
|---|---|---|
| `VITE_API_URL` | `https://tareas-api.onrender.com` | URL de la API de staging |

Se incrusta en el bundle en el **build**; por eso solo contiene la URL pública (nunca claves).
El build falla si en producción no empieza por `https://`.

## Base de datos — Neon
| Elemento | Configuración |
|---|---|
| Versión | PostgreSQL 16 (igual que CI y `pg_dump` del respaldo) |
| Roles | `tareas_owner` (migraciones), `tareas_app` (DML), `tareas_ro` (solo lectura/respaldo) — `db/roles.sql` |
| Acceso | solo TLS (`sslmode=require`), `PUBLIC` sin privilegios en la BD ni en `public`, límites de conexión por rol |
| Respaldo | historial/PITR de Neon + `pg_dump` diario cifrado (`backup.yml`, 30 días) |
| Usuario propietario de Neon (`neondb_owner`) | solo para ejecutar `roles.sql` una vez; no lo usa ninguna aplicación |

## GitHub → Settings → Environments → *production*
| Secreto | Uso |
|---|---|
| `MIGRATION_DATABASE_URL` | migraciones como `tareas_owner` |
| `BACKUP_DATABASE_URL` | `pg_dump` como `tareas_ro` |
| `BACKUP_PASSPHRASE` | cifrado AES-256 de los respaldos |
| `RENDER_API_KEY`, `RENDER_SERVICE_ID` | desplegar y revertir el back-end |
| `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` | desplegar y revertir el front-end |
| `LOAD_TEST_TOKEN` | prueba de rendimiento post-despliegue |

Variables (no secretas): `API_URL`, `WEB_URL`.

## Controles que impiden exponer secretos
- `.gitignore` excluye `.env*` (salvo `.env.example`), `.local-db.env`, `*.dump` y `backups/`.
- `gitleaks` revisa todo el historial en cada push/PR (job `seguridad`).
- Los logs usan serializadores mínimos y `redact` de `authorization`/`cookie`; los errores 500 devuelven un mensaje genérico con `requestId`.
- En CI las contraseñas efímeras se enmascaran con `::add-mask::`.
