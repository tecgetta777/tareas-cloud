import pino from 'pino';
import { loadConfig } from './config.js';
import { createPool } from './db.js';
import { createApp } from './app.js';

const config = loadConfig();
// Logs JSON estructurados a stdout (los recoge la plataforma). Se ocultan credenciales.
const logger = pino({ level: config.logLevel, redact: ['req.headers.authorization', 'req.headers.cookie'] });
const pool = createPool(config);
pool.on('error', (err) => logger.error({ err }, 'error en cliente inactivo del pool'));

const server = createApp({ pool, config, logger }).listen(config.port, '0.0.0.0', () =>
  logger.info({ port: config.port, version: config.version }, 'API iniciada'));

// Apagado ordenado: la plataforma envía SIGTERM al reemplazar instancias durante un despliegue.
for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, () => {
    logger.info({ sig }, 'cerrando');
    server.close(async () => { await pool.end(); process.exit(0); });
    setTimeout(() => process.exit(1), 10_000).unref();
  });
}
