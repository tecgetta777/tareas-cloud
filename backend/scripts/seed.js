// Carga N tareas de prueba (por defecto 50 000) para pruebas de rendimiento.
import pg from 'pg';
const n = Number(process.argv[2] || 50000);
const c = new pg.Client({ connectionString: process.env.MIGRATION_DATABASE_URL, ssl: process.env.DB_SSL === 'false' ? false : { rejectUnauthorized: true } });
await c.connect();
await c.query(`INSERT INTO tareas (titulo, estado, creado_en)
  SELECT 'Tarea de carga ' || g,
         (ARRAY['pendiente','en_progreso','completada'])[1 + g % 3],
         now() - (g || ' minutes')::interval
  FROM generate_series(1, $1) g`, [n]);
console.log(`insertadas ${n} tareas`);
await c.end();
