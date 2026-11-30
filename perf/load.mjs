// Prueba de carga reproducible con autocannon.
// Uso: BASE_URL=https://tareas-api.onrender.com node perf/load.mjs [segundos] [conexiones] [salida.json]
// Métricas: rendimiento (req/s), latencia p50/p97,5/p99 (percentiles que expone autocannon) y tasa de error por escenario.
import autocannon from 'autocannon';
import { writeFileSync } from 'node:fs';

const base = process.env.BASE_URL || 'http://127.0.0.1:3000';
const duration = Number(process.argv[2] || 20);
const connections = Number(process.argv[3] || 20);
const out = process.argv[4];

// En producción: solo lectura (no ensucia datos) y token para no chocar con el rate limit por IP.
const token = process.env.LOAD_TEST_TOKEN ? { 'x-loadtest-token': process.env.LOAD_TEST_TOKEN } : {};
const soloLectura = process.env.PERF_SOLO_LECTURA === '1';

const escenarios = [
  { nombre: 'GET /health', path: '/health' },
  ...(soloLectura ? [{ nombre: 'GET /health/ready', path: '/health/ready' }] : []),
  { nombre: 'GET /api/tareas?estado=pendiente', path: '/api/tareas?estado=pendiente' },
  ...(soloLectura ? [] : [{ nombre: 'POST /api/tareas', path: '/api/tareas', method: 'POST',
    headers: { 'content-type': 'application/json' }, body: JSON.stringify({ titulo: 'carga' }) }]),
];

const resultados = [];
for (const e of escenarios) {
  const r = await autocannon({ url: base + e.path, method: e.method || 'GET', headers: { ...token, ...e.headers }, body: e.body, duration, connections });
  const fila = {
    escenario: e.nombre,
    req_s: Math.round(r.requests.average),
    p50_ms: r.latency.p50, p97_5_ms: r.latency.p97_5, p99_ms: r.latency.p99,
    kb_por_respuesta: r.requests.total ? +(r.throughput.total / r.requests.total / 1024).toFixed(1) : 0,
    errores: r.errors + r.timeouts + r.non2xx, total: r.requests.total,
  };
  resultados.push(fila);
  console.log(JSON.stringify(fila));
}
if (out) writeFileSync(out, JSON.stringify({ base, duration, connections, fecha: new Date().toISOString(), resultados }, null, 2));
