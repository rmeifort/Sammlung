-- Fehlerprotokoll der Website: JavaScript-Fehler, die im Browser der Besucher auftreten,
-- landen hier (ohne IP-Adresse) und sind im Admin-Bereich unter "Fehler" einsehbar.
-- Schreiben nur über die Funktion log_client_error (kürzt Texte, fasst gleiche Fehler
-- zusammen, begrenzt die Menge); Lesen und Löschen nur für Admins. Einträge werden nach
-- 90 Tagen automatisch gelöscht.

CREATE TABLE IF NOT EXISTS public.client_errors (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  fingerprint text NOT NULL UNIQUE,
  message     text NOT NULL,
  source      text,
  stack       text,
  path        text,
  user_agent  text,
  user_id     uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  occurrences integer NOT NULL DEFAULT 1,
  first_seen  timestamptz NOT NULL DEFAULT now(),
  last_seen   timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS client_errors_last_seen_idx ON public.client_errors (last_seen DESC);

ALTER TABLE public.client_errors ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.client_errors FROM anon, authenticated;
GRANT SELECT, DELETE ON public.client_errors TO authenticated;

DROP POLICY IF EXISTS "Admins read client errors" ON public.client_errors;
CREATE POLICY "Admins read client errors" ON public.client_errors
  FOR SELECT TO authenticated USING (public.is_current_user_admin());

DROP POLICY IF EXISTS "Admins delete client errors" ON public.client_errors;
CREATE POLICY "Admins delete client errors" ON public.client_errors
  FOR DELETE TO authenticated USING (public.is_current_user_admin());

-- Meldet einen Fehler. Gleiche Fehler (Meldung + Quelle) werden hochgezählt statt neu
-- angelegt; insgesamt höchstens 50 verschiedene Fehler pro Stunde (Schutz vor Missbrauch).
CREATE OR REPLACE FUNCTION public.log_client_error(
  p_message text,
  p_source text DEFAULT NULL,
  p_stack text DEFAULT NULL,
  p_path text DEFAULT NULL,
  p_user_agent text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_message text := left(coalesce(nullif(trim(p_message), ''), 'Unbekannter Fehler'), 500);
  v_source  text := left(p_source, 300);
  v_fp      text := md5(v_message || '|' || coalesce(v_source, ''));
BEGIN
  UPDATE public.client_errors
     SET occurrences = occurrences + 1,
         last_seen   = now(),
         path        = left(p_path, 300),
         user_agent  = left(p_user_agent, 300)
   WHERE fingerprint = v_fp;
  IF FOUND THEN
    RETURN;
  END IF;

  IF (SELECT count(*) FROM public.client_errors WHERE first_seen > now() - interval '1 hour') >= 50 THEN
    RETURN;
  END IF;

  INSERT INTO public.client_errors (fingerprint, message, source, stack, path, user_agent, user_id)
  VALUES (v_fp, v_message, v_source, left(p_stack, 4000), left(p_path, 300), left(p_user_agent, 300), (SELECT auth.uid()))
  ON CONFLICT (fingerprint) DO UPDATE
    SET occurrences = public.client_errors.occurrences + 1, last_seen = now();
END;
$$;

REVOKE EXECUTE ON FUNCTION public.log_client_error(text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.log_client_error(text, text, text, text, text) TO anon, authenticated;

-- Aufräumen: Einträge älter als 90 Tage löschen (täglich mit der Statistik-Bereinigung)
CREATE OR REPLACE FUNCTION public.cleanup_old_client_errors()
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  DELETE FROM public.client_errors WHERE last_seen < now() - interval '90 days';
$$;

REVOKE EXECUTE ON FUNCTION public.cleanup_old_client_errors() FROM PUBLIC, anon, authenticated;

SELECT cron.unschedule('cleanup-old-client-errors')
WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'cleanup-old-client-errors');
SELECT cron.schedule('cleanup-old-client-errors', '27 3 * * *', 'SELECT public.cleanup_old_client_errors()');
