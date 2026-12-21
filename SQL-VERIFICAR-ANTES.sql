-- SOLO LECTURA: revisar antes de ejecutar SQL-ESQUEMA-HUB-USUARIOS.sql
SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_name='hub_users';
SELECT column_name,data_type,is_nullable FROM information_schema.columns WHERE table_schema='public' AND table_name='hub_users' ORDER BY ordinal_position;
SELECT tablename,rowsecurity FROM pg_tables WHERE schemaname='public' AND tablename='hub_users';
-- No mostrar contrasenas ni tokens. Auth se consulta desde Authentication > Users.
