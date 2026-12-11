-- RLS-09: Verhindern, dass User sich selbst zum Admin machen können
-- Column-level REVOKE auf kritische Autorisierungsspalten

-- REVOKE UPDATE für is_admin Spalte
REVOKE UPDATE (is_admin) ON public.profiles FROM authenticated;

-- REVOKE UPDATE für has_album_access Spalte  
REVOKE UPDATE (has_album_access) ON public.profiles FROM authenticated;

-- Zusätzlich: Trigger als Backup-Schutz falls REVOKE umgangen wird
CREATE OR REPLACE FUNCTION public.protect_admin_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    -- Prüfe ob is_admin oder has_album_access geändert werden soll
    IF (OLD.is_admin IS DISTINCT FROM NEW.is_admin) OR 
       (OLD.has_album_access IS DISTINCT FROM NEW.has_album_access) THEN
        -- Nur Admins dürfen diese Spalten ändern
        IF NOT EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = (SELECT auth.uid())) THEN
            RAISE EXCEPTION 'Nur Admins können Admin-Berechtigungen ändern';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

-- Trigger erstellen (DROP falls existiert)
DROP TRIGGER IF EXISTS protect_admin_columns_trigger ON public.profiles;
CREATE TRIGGER protect_admin_columns_trigger
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW
    EXECUTE FUNCTION public.protect_admin_columns();