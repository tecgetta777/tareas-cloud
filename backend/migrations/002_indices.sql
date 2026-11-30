-- 002: índices para el listado paginado (hallazgo H1: Seq Scan + Sort sobre toda la tabla)
CREATE INDEX IF NOT EXISTS idx_tareas_creado ON tareas (creado_en DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_tareas_estado_creado ON tareas (estado, creado_en DESC, id DESC);
