-- RPC-01: Interne Funktionen vor anonymem Zugriff schützen

-- is_current_user_admin: wird von RLS-Policies benötigt, daher authenticated behalten
-- aber PUBLIC und anon entfernen
REVOKE EXECUTE ON FUNCTION public.is_current_user_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_current_user_admin() TO authenticated;

-- protect_admin_columns: Trigger-Funktion, braucht keinen direkten Zugriff
-- Wird nur automatisch bei UPDATE auf profiles ausgelöst
REVOKE EXECUTE ON FUNCTION public.protect_admin_columns() FROM PUBLIC, anon, authenticated;