import client from 'prom-client';

export function createMetrics(pool) {
  const registry = new client.Registry();
  client.collectDefaultMetrics({ register: registry }); // CPU, memoria, event loop lag, GC

  const duracion = new client.Histogram({
    name: 'http_request_duration_seconds',
    help: 'Latencia de las peticiones HTTP',
    labelNames: ['method', 'route', 'status'],
    buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5],
    registers: [registry],
  });
  new client.Gauge({
    name: 'db_pool_connections',
    help: 'Conexiones del pool de PostgreSQL por estado',
    labelNames: ['estado'],
    registers: [registry],
    collect() {
      this.set({ estado: 'total' }, pool.totalCount);
      this.set({ estado: 'inactivas' }, pool.idleCount);
      this.set({ estado: 'en_espera' }, pool.waitingCount);
    },
  });

  const middleware = (req, res, next) => {
    const fin = duracion.startTimer();
    res.on('finish', () => {
      const route = res.locals.ruta || (req.route ? req.baseUrl + req.route.path : 'no_encontrada');
      fin({ method: req.method, route, status: res.statusCode });
    });
    next();
  };
  return { registry, middleware };
}
