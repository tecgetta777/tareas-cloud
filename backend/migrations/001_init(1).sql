-- 001: esquema inicial
CREATE TABLE IF NOT EXISTS tareas (
  id          BIGSERIAL PRIMARY KEY,
  titulo      VARCHAR(200) NOT NULL CHECK (length(trim(titulo)) > 0),
  estado      VARCHAR(20)  NOT NULL DEFAULT 'pendiente'
              CHECK (estado IN ('pendiente','en_progreso','completada')),
  creado_en   TIMESTAMPTZ  NOT NULL DEFAULT now(),
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now()
);
