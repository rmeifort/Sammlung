-- Zwei-Faktor-Anmeldung (TOTP) für Admins serverseitig durchsetzen:
-- Hat ein Benutzer einen bestätigten zweiten Faktor, gelten seine Admin-Rechte nur in einer
-- Sitzung mit Sicherheitsstufe aal2 (Passwort + Code). Ohne eingerichteten Faktor bleibt alles
-- wie bisher, damit sich niemand aussperrt, bevor 2FA eingerichtet ist.

CREATE OR REPLACE FUNCTION public.admin_mfa_satisfied()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT coalesce((SELECT auth.jwt() ->> 'aal'), 'aal1') = 'aal2'
      OR NOT EXISTS (
        SELECT 1 FROM auth.mfa_factors f
        WHERE f.user_id = (SELECT auth.uid()) AND f.status = 'verified'
      );
$$;

REVOKE EXECUTE ON FUNCTION public.admin_mfa_satisfied() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_mfa_satisfied() TO authenticated;

-- Zentrale Admin-Prüfung (wird auch von der SELECT-Policy auf admin_users genutzt und wirkt
-- damit auf alle Policies, die "EXISTS (SELECT 1 FROM admin_users …)" prüfen).
CREATE OR REPLACE FUNCTION public.is_current_user_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.admin_users
    WHERE user_id = (SELECT auth.uid())
  ) AND public.admin_mfa_satisfied();
$$;

-- Policies, die direkt profiles.is_admin prüfen, ebenfalls an 2FA binden.
DO $$
DECLARE
  cond text := '(EXISTS (SELECT 1 FROM public.profiles WHERE profiles.id = (SELECT auth.uid()) AND profiles.is_admin = true) AND public.admin_mfa_satisfied())';
BEGIN
  EXECUTE format('ALTER POLICY %I ON public.music_plays USING %s', 'Admins can read all plays', cond);
  EXECUTE format('ALTER POLICY %I ON public.photo_views USING %s', 'Admins can read all photo views', cond);
  EXECUTE format('ALTER POLICY %I ON public.filebox_permissions USING %s', 'Admins view all permissions', cond);
  EXECUTE format('ALTER POLICY %I ON public.filebox_permissions WITH CHECK %s', 'Admins insert permissions', cond);
  EXECUTE format('ALTER POLICY %I ON public.filebox_permissions USING %s WITH CHECK %s', 'Admins update permissions', cond, cond);
  EXECUTE format('ALTER POLICY %I ON public.filebox_permissions USING %s', 'Admins delete permissions', cond);
  EXECUTE format('ALTER POLICY %I ON public.filebox_folders USING %s', 'Admins view all folders', cond);
  EXECUTE format('ALTER POLICY %I ON public.filebox_files USING %s', 'Admins view all files', cond);
  EXECUTE format('ALTER POLICY %I ON public.filebox_shares USING %s', 'Admins view all shares', cond);
END $$;
