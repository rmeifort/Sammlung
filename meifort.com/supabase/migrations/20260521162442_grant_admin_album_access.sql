-- Update admin profile to have full album access
UPDATE public.profiles
SET has_album_access = true, is_admin = true
WHERE email = 'rmeifort@hotmail.com';

-- If the admin doesn't exist yet, we ensure the trigger will set these values
-- Create a function to auto-grant admin access on profile creation
CREATE OR REPLACE FUNCTION public.grant_admin_access()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF NEW.email = 'rmeifort@hotmail.com' THEN
        NEW.is_admin := true;
        NEW.has_album_access := true;
    END IF;
    RETURN NEW;
END;
$$;

-- Create trigger to auto-grant admin access
DROP TRIGGER IF EXISTS on_profile_created_grant_admin ON public.profiles;
CREATE TRIGGER on_profile_created_grant_admin
    BEFORE INSERT ON public.profiles
    FOR EACH ROW
    EXECUTE FUNCTION public.grant_admin_access();