// Pruebas de integración contra PostgreSQL real, conectando con el rol de mínimo privilegio.
// Requiere DATABASE_URL (rol tareas_app) con las migraciones aplicadas. En CI lo prepara ci.yml.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import pino from 'pino';
import { createApp } from '../src/app.js';
import { createPool } from '../src/db.js';
import { loadConfig } from '../src/config.js';

process.env.DB_SSL ??= 'false';
process.env.CORS_ORIGINS ??= 'https://front.example';
process.env.METRICS_TOKEN = 'secreto-de-prueba';
const config = loadConfig();
const pool = createPool(config);
const app = createApp({ pool, config, logger: pino({ level: 'silent' }) });
const creadas = [];

before(async () => { await pool.query('SELECT 1'); });
after(async () => {
  if (creadas.length) await pool.query('DELETE FROM tareas WHERE id = ANY($1)', [creadas]);
  await pool.end();
});

test('liveness y readiness responden 200 con BD disponible', async () => {
  await request(app).get('/health').expect(200);
  const r = await request(app).get('/health/ready').expect(200);
  assert.equal(r.body.bd, 'ok');
});

test('CRUD completo de una tarea', async () => {
  const c = await request(app).post('/api/tareas').send({ titulo: '  Preparar despliegue  ' }).expect(201);
  creadas.push(c.body.id);
  assert.equal(c.body.titulo, 'Preparar despliegue');
  assert.equal(c.body.estado, 'pendiente');
  const u = await request(app).patch(`/api/tareas/${c.body.id}`).send({ estado: 'completada' }).expect(200);
  assert.equal(u.body.estado, 'completada');
  await request(app).delete(`/api/tareas/${c.body.id}`).expect(204);
  await request(app).delete(`/api/tareas/${c.body.id}`).expect(404);
});

test('listado paginado con cursor, sin duplicados entre páginas', async () => {
  for (let i = 0; i < 5; i++) creadas.push((await request(app).post('/api/tareas').send({ titulo: `pag ${i}` })).body.id);
  const p1 = await request(app).get('/api/tareas?limite=3').expect(200);
  assert.equal(p1.body.datos.length, 3);
  assert.ok(p1.body.siguiente);
  const p2 = await request(app).get(`/api/tareas?limite=3&cursor=${p1.body.siguiente}`).expect(200);
  const ids1 = new Set(p1.body.datos.map(t => t.id));
  assert.ok(p2.body.datos.every(t => !ids1.has(t.id)));
  const lim = await request(app).get('/api/tareas?limite=5000').expect(200);
  assert.ok(lim.body.datos.length <= 100, 'el límite máximo es 100');
});

test('validación de entradas devuelve 400 sin filtrar detalles internos', async () => {
  const r = await request(app).patch('/api/tareas/abc').send({ estado: 'pendiente' }).expect(400);
  assert.equal(r.body.stack, undefined);
  await request(app).post('/api/tareas').send({ titulo: '' }).expect(400);
  await request(app).post('/api/tareas').send({ titulo: 'x'.repeat(201) }).expect(400);
  await request(app).patch('/api/tareas/1').send({ estado: 'borrada' }).expect(400);
  await request(app).get('/api/tareas?cursor=@@@').expect(400);
});

test('CORS: solo los orígenes configurados reciben Access-Control-Allow-Origin', async () => {
  const ok = await request(app).get('/api/tareas').set('Origin', 'https://front.example');
  assert.equal(ok.headers['access-control-allow-origin'], 'https://front.example');
  const no = await request(app).get('/api/tareas').set('Origin', 'https://malicioso.example');
  assert.equal(no.headers['access-control-allow-origin'], undefined);
});

test('cabeceras de seguridad y sin X-Powered-By', async () => {
  const r = await request(app).get('/health');
  assert.ok(r.headers['strict-transport-security']);
  assert.equal(r.headers['x-content-type-options'], 'nosniff');
  assert.equal(r.headers['x-powered-by'], undefined);
});

test('/metrics exige token y expone métricas de latencia y del pool', async () => {
  await request(app).get('/metrics').expect(401);
  const r = await request(app).get('/metrics').set('Authorization', 'Bearer secreto-de-prueba').expect(200);
  assert.match(r.text, /http_request_duration_seconds_bucket/);
  assert.match(r.text, /db_pool_connections\{estado="total"\}/);
});

test('el rol de la aplicación no puede alterar el esquema', async () => {
  await assert.rejects(pool.query('DROP TABLE tareas'), /must be owner|permission denied|debe ser due/);
  await assert.rejects(pool.query('CREATE TABLE intruso (i int)'), /permission denied|permiso denegado/);
});

test('rate limit: 429 al superar el límite, salvo con token de prueba de carga', async () => {
  const cfg = { ...config, rateLimitPorMinuto: 3, loadTestToken: 'tok-carga' };
  const app2 = createApp({ pool, config: cfg, logger: pino({ level: 'silent' }) });
  for (let i = 0; i < 3; i++) await request(app2).get('/api/tareas?limite=1').expect(200);
  await request(app2).get('/api/tareas?limite=1').expect(429);
  await request(app2).get('/api/tareas?limite=1').set('x-loadtest-token', 'tok-carga').expect(200);
  await request(app2).get('/api/tareas?limite=1').set('x-loadtest-token', 'incorrecto').expect(429);
});

test('configuración: rechaza CORS "*" y exige variables en producción', () => {
  const copia = { ...process.env };
  try {
    process.env.CORS_ORIGINS = '*';
    assert.throws(loadConfig, /no admite/);
    process.env.NODE_ENV = 'production'; process.env.CORS_ORIGINS = '';
    assert.throws(loadConfig, /obligatoria/);
    process.env.CORS_ORIGINS = 'https://a.example'; delete process.env.DATABASE_URL;
    assert.throws(loadConfig, /DATABASE_URL/);
  } finally { process.env = copia; }
});
