import pg from 'pg';

// Pool acotado: evita agotar las conexiones del plan gratuito de la BD administrada.
export function createPool(config) {
  const pool = new pg.Pool({
    connectionString: config.databaseUrl,
    ssl: config.dbSsl ? { rejectUnauthorized: true } : false,
    max: config.dbPoolMax,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
    statement_timeout: 5_000, // ninguna consulta puede bloquear la API más de 5 s
    application_name: 'tareas-api',
  });
  return pool;
}
