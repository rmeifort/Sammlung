-- Website-Konfiguration (Passwortregeln, Sitzungs-Timeout, Wartungsmodus, Seitenname)
-- muss von der Website selbst gelesen werden können – auch vor der Anmeldung
-- (Registrierung, Wartungsseite). Die Werte sind nicht vertraulich.
-- Schreiben bleibt Admins vorbehalten.

GRANT SELECT ON public.site_config TO anon;

DROP POLICY IF EXISTS "Admins can read site config" ON public.site_config;
DROP POLICY IF EXISTS "Everyone can read site config" ON public.site_config;
CREATE POLICY "Everyone can read site config" ON public.site_config
  FOR SELECT TO anon, authenticated
  USING (true);
