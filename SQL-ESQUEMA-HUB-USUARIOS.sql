-- IAFAS Intelligence Hub: esquema compatible con el proyecto existente.
-- NO elimina tablas, NO borra usuarios, NO crea contraseñas.
-- En el proyecto existente debe revisarse previamente el esquema real.
CREATE TABLE IF NOT EXISTS public.hub_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id uuid UNIQUE,
  username text UNIQUE NOT NULL,
  display_name text NOT NULL,
  role text NOT NULL DEFAULT 'Operativo',
  active boolean NOT NULL DEFAULT true,
  allowed_modules jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.hub_users ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.hub_users FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.hub_users TO service_role;
CREATE INDEX IF NOT EXISTS idx_hub_users_username ON public.hub_users (lower(username));
-- IMPORTANTE: este script NO convierte una estructura preexistente incompatible.
-- Si auth_user_id es NULL, la cuenta todavia no esta enlazada a Supabase Auth.
