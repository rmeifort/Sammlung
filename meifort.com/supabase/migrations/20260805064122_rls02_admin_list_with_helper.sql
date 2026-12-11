-- RLS-02: Admin-Liste nur für Admins sichtbar machen
-- Verwende SECURITY DEFINER Helper um Rekursion zu vermeiden

-- 1. Helper-Funktion erstellen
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
  );
$$;

-- 2. EXECUTE-Berechtigung nur für authenticated
GRANT EXECUTE ON FUNCTION public.is_current_user_admin() TO authenticated;

-- 3. Alte Policy entfernen und neue erstellen
DROP POLICY IF EXISTS "Anyone can read admin_users" ON public.admin_users;

CREATE POLICY "Only admins can read admin_users" ON public.admin_users
  FOR SELECT TO authenticated
  USING (public.is_current_user_admin());