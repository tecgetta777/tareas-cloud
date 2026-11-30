import express from 'express';
import cors from 'cors';

export function createApp({ pool }) {
  const app = express();
  app.use(cors());
  app.use(express.json());

  app.get('/health', (req, res) => res.json({ ok: true }));

  app.get('/api/tareas', async (req, res, next) => {
    try {
      const { estado } = req.query;
      const r = estado
        ? await pool.query('SELECT * FROM tareas WHERE estado = $1 ORDER BY creado_en DESC', [estado])
        : await pool.query('SELECT * FROM tareas ORDER BY creado_en DESC');
      res.json(r.rows);
    } catch (e) { next(e); }
  });

  app.post('/api/tareas', async (req, res, next) => {
    try {
      const r = await pool.query('INSERT INTO tareas (titulo) VALUES ($1) RETURNING *', [req.body.titulo]);
      res.status(201).json(r.rows[0]);
    } catch (e) { next(e); }
  });

  app.patch('/api/tareas/:id', async (req, res, next) => {
    try {
      const r = await pool.query('UPDATE tareas SET estado=$1, actualizado_en=now() WHERE id=$2 RETURNING *', [req.body.estado, req.params.id]);
      r.rowCount ? res.json(r.rows[0]) : res.status(404).json({ error: 'No encontrada' });
    } catch (e) { next(e); }
  });

  app.delete('/api/tareas/:id', async (req, res, next) => {
    try {
      const r = await pool.query('DELETE FROM tareas WHERE id=$1', [req.params.id]);
      r.rowCount ? res.status(204).end() : res.status(404).json({ error: 'No encontrada' });
    } catch (e) { next(e); }
  });

  app.use((err, req, res, next) => res.status(500).json({ error: err.message, stack: err.stack }));
  return app;
}
