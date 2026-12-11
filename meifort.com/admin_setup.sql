-- Setze Admin-Rechte für Test-Benutzer
UPDATE public.profiles SET is_admin = true, has_album_access = true WHERE email = 'test@meifort.local';

-- Überprüfen
SELECT email, is_admin, has_album_access FROM public.profiles WHERE email = 'test@meifort.local';
