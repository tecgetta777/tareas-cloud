import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import rateLimit from 'express-rate-limit';
import { pinoHttp } from 'pino-http';
import { randomUUID, timingSafeEqual } from 'node:crypto';
import { tareasRouter } from './routes/tareas.js';
import { createMetrics } from './metrics.js';

// Comparación de tokens en tiempo constante (evita ataques de temporización).
function tokenIgual(dado, esperado) {
  if (!esperado || !dado) return false;
  const a = Buffer.from(dado), b = Buffer.from(esperado);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function createApp({ pool, config, logger }) {
  const app = express();
  app.set('trust proxy', 1); // detrás del balanceador TLS de Render: IP real y protocolo https
  app.disable('x-powered-by');

  app.use(pinoHttp({
    logger,
    genReqId: (req, res) => { const id = req.headers['x-request-id'] || randomUUID(); res.setHeader('x-request-id', id); return id; },
    serializers: { // logs compactos: sin cabeceras ni cuerpos (evita filtrar datos y reduce volumen)
      req: (req) => ({ id: req.id, method: req.method, url: req.url }),
      res: (res) => ({ statusCode: res.statusCode }),
    },
    autoLogging: { ignore: (req) => req.url.startsWith('/health') || req.url === '/metrics' },
  }));
  app.use(helmet());
  app.use(compression());

  const { registry, middleware } = createMetrics(pool);
  app.use(middleware);

  // --- Health checks (sin CORS ni rate limit) ---
  app.get('/health', (req, res) => res.json({ estado: 'ok', version: config.version, uptime_s: Math.round(process.uptime()) }));
  app.get('/health/ready', async (req, res) => {
    const t0 = performance.now();
    try {
      await pool.query('SELECT 1');
      res.json({ estado: 'ok', bd: 'ok', latencia_bd_ms: +(performance.now() - t0).toFixed(1), version: config.version });
    } catch (e) {
      req.log.error({ err: e }, 'health check: BD no disponible');
      res.status(503).json({ estado: 'degradado', bd: 'error' });
    }
  });

  // --- Métricas Prometheus, protegidas con token si METRICS_TOKEN está definido ---
  app.get('/metrics', async (req, res) => {
    if (config.metricsToken) {
      if (!tokenIgual(req.headers.authorization, `Bearer ${config.metricsToken}`)) return res.status(401).end();
    }
    res.set('Content-Type', registry.contentType).send(await registry.metrics());
  });

  // --- API pública ---
  const permitidos = new Set(config.corsOrigins);
  app.use('/api', cors({
    origin: (origin, cb) => cb(null, !origin || permitidos.has(origin)), // sin "*"
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
    maxAge: 600,
  }));
  app.use('/api', rateLimit({
    windowMs: 60_000, limit: config.rateLimitPorMinuto, standardHeaders: 'draft-7', legacyHeaders: false,
    skip: (req) => tokenIgual(req.headers['x-loadtest-token'], config.loadTestToken),
  }));
  app.use('/api', express.json({ limit: '10kb' }));
  app.use('/api/tareas', tareasRouter(pool));

  app.use((req, res) => res.status(404).json({ error: 'Ruta no encontrada' }));
  // Errores: detalle solo en logs; el cliente recibe un mensaje genérico + id de correlación.
  app.use((err, req, res, next) => {
    const status = err.status || err.statusCode || 500;
    if (status >= 500) req.log.error({ err }, 'error no controlado');
    res.status(status).json({ error: status >= 500 ? 'Error interno' : err.message, requestId: req.id });
  });
  return app;
}
