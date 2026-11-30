# Gestor de tareas — despliegue en la nube

Aplicación de tres capas publicada en plataformas PaaS gratuitas con HTTPS:

| Capa | Tecnología | Plataforma | URL (completar tras el despliegue) |
|---|---|---|---|
| Front-end | React 18 + Vite 6 (SPA estática) | **Vercel** (CDN) | `https://tareas-web.vercel.app` |
| Back-end | Node 22 + Express 4 (API REST) | **Render** (Web Service) | `https://tareas-api.onrender.com` |
| Base de datos | PostgreSQL 16 | **Neon** (serverless Postgres) | privada, solo TLS |

> Si el docente asignó otras plataformas, la solución es portable: el back-end solo necesita
> `PORT` y `DATABASE_URL` (Railway, Fly.io, Azure App Service), el front-end es estático
> (Netlify, GitHub Pages, Cloudflare Pages) y la BD es PostgreSQL estándar (Supabase, RDS).

## Estructura
```
backend/   API (src/), migraciones SQL, pruebas de integración, scripts (migrate, seed, BD local)
frontend/  SPA, vercel.json (cabeceras de seguridad, caché), pruebas unitarias
db/        roles.sql (mínimo privilegio), backup.sh, restore.sh
perf/      load.mjs (autocannon): req/s y latencia p50/p97,5/p99
scripts/   deploy-render.sh, rollback.sh, smoke.sh
.github/workflows/  pipeline.yml (CI/CD) y backup.yml (respaldo diario)
docs/      evidencias/ (salidas reales de pruebas y mediciones), configuracion.md, runbook.md
render.yaml  Blueprint del back-end (infraestructura como código)
```

## Ejecutar en local
```bash
cd backend && npm ci
bash scripts/local-db.sh start                 # PostgreSQL 16 local; credenciales en .local-db.env
set -a; source .local-db.env; set +a           # (ver docs/runbook.md para crear roles)
psql "$ADMIN_DATABASE_URL" -v owner_pw=... -v app_pw=... -v ro_pw=... -f ../db/roles.sql
DB_SSL=false node scripts/migrate.js
DB_SSL=false CORS_ORIGINS=http://localhost:5173 npm start
npm test                                       # 10 pruebas de integración
cd ../frontend && npm ci && cp .env.example .env.local && npm run dev
```

## Endpoints
| Método | Ruta | Descripción |
|---|---|---|
| GET | `/health` | liveness: proceso vivo + versión desplegada |
| GET | `/health/ready` | readiness: verifica la BD (503 si no responde) — usado por Render |
| GET | `/metrics` | Prometheus (latencia por ruta, pool de BD, CPU, memoria, event loop); requiere `Bearer METRICS_TOKEN` |
| GET | `/api/tareas?estado=&limite=&cursor=` | listado paginado por cursor (máx. 100) |
| POST | `/api/tareas` | crear `{ "titulo": "..." }` |
| PATCH | `/api/tareas/:id` | cambiar `{ "estado": "pendiente|en_progreso|completada" }` |
| DELETE | `/api/tareas/:id` | eliminar |

Despliegue, variables y reversión: **docs/runbook.md** · Evidencia de configuración: **docs/configuracion.md**.
