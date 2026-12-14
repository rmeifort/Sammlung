-- 1. Speicherbelegung je Bucket für die Admin-Statistik (Free Tier: 1 GB).
--    Nur für Admins; liest storage.objects mit den Rechten des Funktionsbesitzers.
CREATE OR REPLACE FUNCTION public.admin_storage_usage()
RETURNS TABLE (bucket text, files bigint, bytes bigint)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT public.is_current_user_admin() THEN
    RAISE EXCEPTION 'Nur für Administratoren' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
    SELECT b.id::text,
           count(o.id)::bigint,
           coalesce(sum((o.metadata->>'size')::bigint), 0)::bigint
    FROM storage.buckets b
    LEFT JOIN storage.objects o ON o.bucket_id = b.id
    GROUP BY b.id
    ORDER BY b.id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_storage_usage() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_storage_usage() TO authenticated;

-- 2. Besuchsstatistik nach 24 Monaten löschen (siehe Datenschutzerklärung, Abschnitt 5).
CREATE OR REPLACE FUNCTION public.cleanup_old_statistics()
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  DELETE FROM public.page_visits   WHERE created_at < now() - interval '24 months';
  DELETE FROM public.section_views WHERE created_at < now() - interval '24 months';
  DELETE FROM public.photo_views   WHERE viewed_at  < now() - interval '24 months';
$$;

REVOKE EXECUTE ON FUNCTION public.cleanup_old_statistics() FROM PUBLIC, anon, authenticated;

SELECT cron.unschedule('cleanup-old-statistics')
WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'cleanup-old-statistics');
SELECT cron.schedule('cleanup-old-statistics', '23 3 * * *', 'SELECT public.cleanup_old_statistics()');
