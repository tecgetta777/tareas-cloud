// Aplica migraciones SQL en orden, una sola vez cada una (tabla schema_migrations).
// Se ejecuta con el rol propietario (MIGRATION_DATABASE_URL), nunca con el rol de la app.
import pg from 'pg';
import { readdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const url = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;
if (!url) { console.error('Falta MIGRATION_DATABASE_URL'); process.exit(1); }
const ssl = process.env.DB_SSL === 'false' ? false : { rejectUnauthorized: true };
const client = new pg.Client({ connectionString: url, ssl });
const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'migrations');

await client.connect();
await client.query('CREATE TABLE IF NOT EXISTS schema_migrations (version TEXT PRIMARY KEY, aplicada_en TIMESTAMPTZ DEFAULT now())');
const hechas = new Set((await client.query('SELECT version FROM schema_migrations')).rows.map(r => r.version));
for (const f of readdirSync(dir).filter(f => f.endsWith('.sql')).sort()) {
  if (hechas.has(f)) continue;
  await client.query('BEGIN');
  try {
    await client.query(readFileSync(join(dir, f), 'utf8'));
    await client.query('INSERT INTO schema_migrations(version) VALUES ($1)', [f]);
    await client.query('COMMIT');
    console.log(`migración aplicada: ${f}`);
  } catch (e) { await client.query('ROLLBACK'); console.error(`falló ${f}: ${e.message}`); process.exit(1); }
}
// La tabla de control no debe ser visible para el rol de la aplicación (mínimo privilegio).
await client.query(`DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'tareas_app') THEN REVOKE ALL ON schema_migrations FROM tareas_app; END IF; END $$`);
await client.end();
