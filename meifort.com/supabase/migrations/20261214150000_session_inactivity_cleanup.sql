-- Abmeldung bei Inaktivität serverseitig durchsetzen.
-- Supabase bietet [auth.sessions] inactivity_timeout erst ab dem Pro-Tarif; deshalb beendet
-- ein pg_cron-Job alle 5 Minuten Sitzungen, die länger als session_timeout_minutes
-- (Admin-Konfiguration, site_config) nicht mehr verlängert wurden.
--
-- Eine offene Website verlängert ihre Sitzung nur etwa alle 58 Minuten (Token-Laufzeit 1 h),
-- auch wenn der Benutzer aktiv ist. Der Server greift daher frühestens nach 65 Minuten ohne
-- Verlängerung, also wenn die Seite geschlossen ist. Kürzere Zeiten bei offener Seite setzt
-- die Website selbst durch (SessionTimeout in src/components/Site/SiteGuards.tsx).

CREATE EXTENSION IF NOT EXISTS pg_cron;

CREATE OR REPLACE FUNCTION public.cleanup_inactive_sessions()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  configured integer;
  minutes integer;
  removed integer;
BEGIN
  SELECT session_timeout_minutes INTO configured FROM public.site_config WHERE id = 1;
  -- 0 oder negativ: Abmeldung bei Inaktivität ausgeschaltet (wie in der Website)
  IF configured IS NOT NULL AND configured <= 0 THEN
    RETURN 0;
  END IF;
  minutes := GREATEST(COALESCE(configured, 60), 65);

  -- Refresh-Tokens der Sitzung werden per Fremdschlüssel mitgelöscht.
  DELETE FROM auth.sessions s
  WHERE GREATEST(s.created_at, s.updated_at, s.refreshed_at AT TIME ZONE 'UTC')
        < now() - make_interval(mins => minutes);
  GET DIAGNOSTICS removed = ROW_COUNT;
  RETURN removed;
END;
$$;

REVOKE ALL ON FUNCTION public.cleanup_inactive_sessions() FROM PUBLIC, anon, authenticated;

SELECT cron.schedule(
  'cleanup-inactive-sessions',
  '*/5 * * * *',
  $$SELECT public.cleanup_inactive_sessions()$$
);
