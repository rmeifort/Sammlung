-- RLS-09: Verhindern, dass User sich selbst zum Admin machen können
-- Column-level REVOKE auf kritische Autorisierungsspalten

-- REVOKE UPDATE für is_admin Spalte - User können diese Spalte nicht mehr selbst ändern
REVOKE UPDATE (is_admin) ON public.profiles FROM authenticated;

-- REVOKE UPDATE für has_album_access Spalte - nur Admin kann Albumzugang gewähren
REVOKE UPDATE (has_album_access) ON public.profiles FROM authenticated;

-- Hinweis: Diese Spalten können jetzt NUR noch durch service_role 
-- (Edge Functions, Dashboard) geändert werden, nicht durch normale User-API-Calls.