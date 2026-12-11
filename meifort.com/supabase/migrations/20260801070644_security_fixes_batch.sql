-- POSTGREST-01: Remove unnecessary privileges
REVOKE TRUNCATE, TRIGGER, REFERENCES ON public.admin_users FROM anon, authenticated;
REVOKE TRUNCATE, TRIGGER, REFERENCES ON public.album_access_requests FROM anon, authenticated;
REVOKE TRUNCATE, TRIGGER, REFERENCES ON public.contact_messages FROM anon, authenticated;
REVOKE TRUNCATE, TRIGGER, REFERENCES ON public.filebox_activity_log FROM anon, authenticated;
REVOKE TRUNCATE, TRIGGER, REFERENCES ON public.filebox_favorites FROM anon, authenticated;
REVOKE TRUNCATE, TRIGGER, REFERENCES ON public.filebox_files FROM anon, authenticated;
REVOKE TRUNCATE, TRIGGER, REFERENCES ON public.filebox_folders FROM anon, authenticated;
REVOKE TRUNCATE, TRIGGER, REFERENCES ON public.filebox_permissions FROM anon, authenticated;
REVOKE TRUNCATE, TRIGGER, REFERENCES ON public.filebox_shares FROM anon, authenticated;
REVOKE TRUNCATE, TRIGGER, REFERENCES ON public.music_access_requests FROM anon, authenticated;
REVOKE TRUNCATE, TRIGGER, REFERENCES ON public.music_albums FROM anon, authenticated;
REVOKE TRUNCATE, TRIGGER, REFERENCES ON public.music_favorites FROM anon, authenticated;
REVOKE TRUNCATE, TRIGGER, REFERENCES ON public.music_permissions FROM anon, authenticated;
REVOKE TRUNCATE, TRIGGER, REFERENCES ON public.music_playlist_tracks FROM anon, authenticated;
REVOKE TRUNCATE, TRIGGER, REFERENCES ON public.music_playlists FROM anon, authenticated;
REVOKE TRUNCATE, TRIGGER, REFERENCES ON public.music_plays FROM anon, authenticated;
REVOKE TRUNCATE, TRIGGER, REFERENCES ON public.music_tracks FROM anon, authenticated;
REVOKE TRUNCATE, TRIGGER, REFERENCES ON public.page_visits FROM anon, authenticated;
REVOKE TRUNCATE, TRIGGER, REFERENCES ON public.photo_albums FROM anon, authenticated;
REVOKE TRUNCATE, TRIGGER, REFERENCES ON public.photo_views FROM anon, authenticated;
REVOKE TRUNCATE, TRIGGER, REFERENCES ON public.photos FROM anon, authenticated;
REVOKE TRUNCATE, TRIGGER, REFERENCES ON public.profiles FROM anon, authenticated;
REVOKE TRUNCATE, TRIGGER, REFERENCES ON public.webdav_tokens FROM anon, authenticated;

-- RPC-01: Revoke EXECUTE on internal functions
-- Note: Functions are defined in earlier migrations
REVOKE EXECUTE ON FUNCTION public.grant_admin_access() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
-- rls_auto_enable() and view_security_invoker_auto_set() not defined in migrations - skipped

-- RLS-09: Prevent self-admin-grant
REVOKE UPDATE (is_admin, has_album_access) ON public.profiles FROM authenticated;

-- STORAGE-02: Fix filebox INSERT policy
DROP POLICY IF EXISTS "Filebox upload" ON storage.objects;
DROP POLICY IF EXISTS "Users can upload to filebox" ON storage.objects;

CREATE POLICY "Filebox upload with identity prefix" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'filebox'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
    AND EXISTS (SELECT 1 FROM public.filebox_permissions WHERE user_id = (SELECT auth.uid()))
  );