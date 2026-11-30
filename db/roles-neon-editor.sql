-- Versión de db/roles.sql para pegar en el SQL Editor de Neon (no requiere psql).
-- 1) Reemplace CLAVE_OWNER, CLAVE_APP y CLAVE_RO por contraseñas largas y aleatorias
--    (p. ej. generadas en https://1password.com/password-generator, 32 caracteres, sin comillas).
-- 2) Ejecute TODO el script una sola vez en la base de datos del proyecto.
-- 3) NO guarde este archivo con las contraseñas reales ni lo suba a GitHub.

-- 1) Propietario del esquema: solo para migraciones (CI/CD). Sin SUPERUSER, CREATEDB ni CREATEROLE.
CREATE ROLE tareas_owner LOGIN PASSWORD 'CLAVE_OWNER' NOSUPERUSER NOCREATEDB NOCREATEROLE;

-- 2) Rol de la aplicación: solo DML sobre sus tablas. No puede crear, alterar ni borrar objetos.
CREATE ROLE tareas_app LOGIN PASSWORD 'CLAVE_APP' NOSUPERUSER NOCREATEDB NOCREATEROLE CONNECTION LIMIT 20;

-- 3) Rol de solo lectura: respaldos lógicos (pg_dump) y consultas de reporte.
CREATE ROLE tareas_ro LOGIN PASSWORD 'CLAVE_RO' NOSUPERUSER NOCREATEDB NOCREATEROLE CONNECTION LIMIT 3;

-- En Neon el administrador no es superusuario (PG16: CREATEROLE sin membresía automática).
-- Se hace miembro de tareas_owner para poder transferirle el esquema y fijar privilegios por defecto.
GRANT tareas_owner TO CURRENT_USER;

-- Cerrar el acceso por defecto a la BD y al esquema public
DO $$ BEGIN
  EXECUTE format('REVOKE ALL ON DATABASE %I FROM PUBLIC', current_database());
  EXECUTE format('GRANT CONNECT ON DATABASE %I TO tareas_owner, tareas_app, tareas_ro', current_database());
END $$;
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

-- Límites de seguridad a nivel de rol
ALTER ROLE tareas_app SET statement_timeout = '5s';
ALTER ROLE tareas_app SET idle_in_transaction_session_timeout = '30s';
ALTER ROLE tareas_ro  SET default_transaction_read_only = on;
