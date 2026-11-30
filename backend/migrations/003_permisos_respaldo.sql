-- 003: el rol de respaldo (tareas_ro) necesita leer las secuencias para que pg_dump funcione.
-- Hallazgo del primer respaldo automático en producción: "permission denied for sequence tareas_id_seq".
-- Se ejecuta como tareas_owner (dueño de las secuencias) desde el pipeline.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'tareas_ro') THEN
    GRANT SELECT ON ALL SEQUENCES IN SCHEMA public TO tareas_ro;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON SEQUENCES TO tareas_ro;
  END IF;
END $$;
