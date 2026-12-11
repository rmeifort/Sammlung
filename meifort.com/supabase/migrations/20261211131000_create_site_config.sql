-- Tabelle für den Reiter "Konfiguration" im Admin-Bereich (ConfigManager.tsx).
-- Fehlte in den Migrationen; ohne sie schlug das Speichern fehl.
-- Genau ein Datensatz (id = 1), lesen und schreiben nur für Admins.

CREATE TABLE IF NOT EXISTS public.site_config (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  password_min_length integer NOT NULL DEFAULT 8,
  password_require_uppercase boolean NOT NULL DEFAULT true,
  password_require_lowercase boolean NOT NULL DEFAULT true,
  password_require_numbers boolean NOT NULL DEFAULT true,
  password_require_symbols boolean NOT NULL DEFAULT false,
  session_timeout_minutes integer NOT NULL DEFAULT 60,
  token_lifetime_hours integer NOT NULL DEFAULT 1,
  refresh_token_lifetime_days integer NOT NULL DEFAULT 7,
  site_name text NOT NULL DEFAULT 'Ralf Meifort',
  maintenance_mode boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.site_config ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.site_config FROM anon;
GRANT SELECT, INSERT, UPDATE ON public.site_config TO authenticated;

DROP POLICY IF EXISTS "Admins can read site config" ON public.site_config;
CREATE POLICY "Admins can read site config" ON public.site_config
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = (SELECT auth.uid())));

DROP POLICY IF EXISTS "Admins can insert site config" ON public.site_config;
CREATE POLICY "Admins can insert site config" ON public.site_config
  FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = (SELECT auth.uid())));

DROP POLICY IF EXISTS "Admins can update site config" ON public.site_config;
CREATE POLICY "Admins can update site config" ON public.site_config
  FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = (SELECT auth.uid())))
  WITH CHECK (EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = (SELECT auth.uid())));

INSERT INTO public.site_config (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
