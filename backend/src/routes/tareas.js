import { Router } from 'express';

const ESTADOS = ['pendiente', 'en_progreso', 'completada'];
const COLUMNAS = 'id, titulo, estado, creado_en, actualizado_en';

class ErrorValidacion extends Error { constructor(m) { super(m); this.status = 400; } }

const idValido = (v) => {
  if (!/^\d{1,18}$/.test(v)) throw new ErrorValidacion('id inválido');
  return v;
};
const tituloValido = (t) => {
  if (typeof t !== 'string' || !t.trim() || t.length > 200) throw new ErrorValidacion('titulo debe tener entre 1 y 200 caracteres');
  return t.trim();
};
const estadoValido = (e) => {
  if (!ESTADOS.includes(e)) throw new ErrorValidacion(`estado debe ser uno de: ${ESTADOS.join(', ')}`);
  return e;
};

// Cursor opaco para paginación por clave (keyset): (creado_en, id) de la última fila.
const codificar = (fila) => Buffer.from(`${fila.creado_en.toISOString()}|${fila.id}`).toString('base64url');
function decodificar(c) {
  const [fecha, id] = Buffer.from(c, 'base64url').toString().split('|');
  if (!fecha || Number.isNaN(Date.parse(fecha)) || !/^\d+$/.test(id || '')) throw new ErrorValidacion('cursor inválido');
  return [fecha, id];
}

export function tareasRouter(pool) {
  const r = Router();
  // Guarda la ruta plantilla (p. ej. /api/tareas/:id) para etiquetar métricas aun si hay error.
  const h = (fn) => (req, res, next) => { res.locals.ruta = req.baseUrl + req.route.path; fn(req, res).catch(next); };

  r.get('/', h(async (req, res) => {
    const limite = Math.min(Math.max(Number(req.query.limite) || 20, 1), 100);
    const params = [];
    const where = [];
    if (req.query.estado) { params.push(estadoValido(req.query.estado)); where.push(`estado = $${params.length}`); }
    if (req.query.cursor) {
      const [fecha, id] = decodificar(req.query.cursor);
      params.push(fecha, id);
      where.push(`(creado_en, id) < ($${params.length - 1}, $${params.length})`);
    }
    params.push(limite + 1);
    const sql = `SELECT ${COLUMNAS} FROM tareas ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
                 ORDER BY creado_en DESC, id DESC LIMIT $${params.length}`;
    const { rows } = await pool.query(sql, params);
    const hayMas = rows.length > limite;
    const datos = rows.slice(0, limite);
    res.json({ datos, siguiente: hayMas ? codificar(datos.at(-1)) : null });
  }));

  r.post('/', h(async (req, res) => {
    const { rows } = await pool.query(`INSERT INTO tareas (titulo) VALUES ($1) RETURNING ${COLUMNAS}`, [tituloValido(req.body?.titulo)]);
    res.status(201).json(rows[0]);
  }));

  r.patch('/:id', h(async (req, res) => {
    const { rows } = await pool.query(
      `UPDATE tareas SET estado = $1, actualizado_en = now() WHERE id = $2 RETURNING ${COLUMNAS}`,
      [estadoValido(req.body?.estado), idValido(req.params.id)]);
    rows.length ? res.json(rows[0]) : res.status(404).json({ error: 'Tarea no encontrada' });
  }));

  r.delete('/:id', h(async (req, res) => {
    const { rowCount } = await pool.query('DELETE FROM tareas WHERE id = $1', [idValido(req.params.id)]);
    rowCount ? res.status(204).end() : res.status(404).json({ error: 'Tarea no encontrada' });
  }));

  return r;
}
