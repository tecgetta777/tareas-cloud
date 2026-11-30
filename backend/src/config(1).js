// Configuración 12-factor: todo sale de variables de entorno y se valida al arrancar.
// No hay valores por defecto para secretos: si faltan, el proceso termina (fail fast).
const env = process.env;

function requerida(nombre) {
  const v = env[nombre];
  if (!v) throw new Error(`Variable de entorno requerida no definida: ${nombre}`);
  return v;
}

export function loadConfig() {
  const produccion = env.NODE_ENV === 'production';
  const origins = (env.CORS_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
  if (produccion && origins.length === 0) throw new Error('CORS_ORIGINS es obligatoria en producción');
  if (origins.includes('*')) throw new Error('CORS_ORIGINS no admite "*"; liste los orígenes permitidos');

  return {
    produccion,
    port: Number(env.PORT) || 3000, // Render/Railway inyectan PORT dinámicamente
    databaseUrl: requerida('DATABASE_URL'),
    dbSsl: env.DB_SSL !== 'false', // TLS con verificación de certificado salvo en local
    dbPoolMax: Number(env.DB_POOL_MAX) || 10,
    corsOrigins: origins,
    metricsToken: env.METRICS_TOKEN || null,
    loadTestToken: env.LOAD_TEST_TOKEN || null, // exime del rate limit solo a las pruebas de carga autorizadas
    rateLimitPorMinuto: Number(env.RATE_LIMIT_PER_MIN) || 300,
    logLevel: env.LOG_LEVEL || (produccion ? 'info' : 'debug'),
    version: env.RENDER_GIT_COMMIT?.slice(0, 7) || env.APP_VERSION || 'dev',
  };
}
