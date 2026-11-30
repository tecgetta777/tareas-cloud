-- Aprovisionamiento de roles con mínimo privilegio. Lo ejecuta UNA vez el administrador:
--   psql "$ADMIN_DATABASE_URL" -v owner_pw="$OWNER_PW" -v app_pw="$APP_PW" -v ro_pw="$RO_PW" -f db/roles.sql
-- Orden en una BD nueva: roles.sql → migrate.js (como tareas_owner) → roles.sql otra vez (idempotente).
-- Las contraseñas llegan como variables de psql desde el entorno; nunca se escriben en el repositorio.
\set ON_ERROR_STOP on

-- 1) Propietario del esquema: solo para migraciones (CI/CD). Sin SUPERUSER, CREATEDB ni CREATEROLE.
SELECT format('CREATE ROLE tareas_owner LOGIN PASSWORD %L NOSUPERUSER NOCREATEDB NOCREATEROLE', :'owner_pw')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'tareas_owner') \gexec

-- 2) Rol de la aplicación: solo DML sobre sus tablas. No puede crear, alterar ni borrar objetos.
SELECT format('CREATE ROLE tareas_app LOGIN PASSWORD %L NOSUPERUSER NOCREATEDB NOCREATEROLE CONNECTION LIMIT 20', :'app_pw')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'tareas_app') \gexec

-- 3) Rol de solo lectura: respaldos lógicos (pg_dump) y consultas de reporte.
SELECT format('CREATE ROLE tareas_ro LOGIN PASSWORD %L NOSUPERUSER NOCREATEDB NOCREATEROLE CONNECTION LIMIT 3', :'ro_pw')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'tareas_ro') \gexec

-- En Neon el administrador no es superusuario (PG16: CREATEROLE sin membresía automática).
-- Se hace miembro de tareas_owner para poder transferirle el esquema y fijar privilegios por defecto.
GRANT tareas_owner TO CURRENT_USER;

-- Cerrar el acceso por defecto a la BD y al esquema public
SELECT format('REVOKE ALL ON DATABASE %I FROM PUBLIC', current_database()) \gexec
SELECT format('GRANT CONNECT ON DATABASE %I TO tareas_owner, tareas_app, tareas_ro', current_database()) \gexec
REVOKE ALL ON SCHEMA public FROM PUBLIC;
ALTER SCHEMA public OWNER TO tareas_owner;
GRANT USAGE ON SCHEMA public TO tareas_app, tareas_ro;

-- Tablas existentes pasan al propietario
DO $$ DECLARE t record; BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I OWNER TO tareas_owner', t.tablename);
  END LOOP;
  FOR t IN SELECT sequencename FROM pg_sequences WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER SEQUENCE public.%I OWNER TO tareas_owner', t.sequencename);
  END LOOP;
END $$;

-- Privilegios actuales y futuros (lo que cree tareas_owner en migraciones posteriores)
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO tareas_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO tareas_app;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO tareas_ro;
GRANT SELECT ON ALL SEQUENCES IN SCHEMA public TO tareas_ro;
ALTER DEFAULT PRIVILEGES FOR ROLE tareas_owner IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO tareas_app;
ALTER DEFAULT PRIVILEGES FOR ROLE tareas_owner IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO tareas_app;
ALTER DEFAULT PRIVILEGES FOR ROLE tareas_owner IN SCHEMA public GRANT SELECT ON TABLES TO tareas_ro;
-- pg_dump necesita leer el estado de las secuencias (hallazgo del primer respaldo en producción)
ALTER DEFAULT PRIVILEGES FOR ROLE tareas_owner IN SCHEMA public GRANT SELECT ON SEQUENCES TO tareas_ro;
-- La tabla de control de migraciones no la necesita la app
SELECT 'REVOKE ALL ON TABLE public.schema_migrations FROM tareas_app' WHERE to_regclass('public.schema_migrations') IS NOT NULL \gexec

-- Límites de seguridad a nivel de rol
ALTER ROLE tareas_app SET statement_timeout = '5s';
ALTER ROLE tareas_app SET idle_in_transaction_session_timeout = '30s';
ALTER ROLE tareas_ro  SET default_transaction_read_only = on;
