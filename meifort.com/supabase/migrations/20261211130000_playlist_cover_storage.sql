-- Playlist-Cover: Jeder Benutzer darf Cover für seine eigenen Playlisten im
-- Bucket `music` unter `playlist-covers/<user-id>/...` ablegen, lesen und
-- löschen. Musik hochladen dürfen weiterhin nur Admins / Benutzer mit
-- can_upload (unveränderte Policies).

DROP POLICY IF EXISTS "Users can upload own playlist covers" ON storage.objects;
CREATE POLICY "Users can upload own playlist covers" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'music'
    AND (storage.foldername(name))[1] = 'playlist-covers'
    AND (storage.foldername(name))[2] = (SELECT auth.uid())::text
  );

DROP POLICY IF EXISTS "Users can read own playlist covers" ON storage.objects;
CREATE POLICY "Users can read own playlist covers" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'music'
    AND (storage.foldername(name))[1] = 'playlist-covers'
    AND (storage.foldername(name))[2] = (SELECT auth.uid())::text
  );

DROP POLICY IF EXISTS "Users can delete own playlist covers" ON storage.objects;
CREATE POLICY "Users can delete own playlist covers" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'music'
    AND (storage.foldername(name))[1] = 'playlist-covers'
    AND (storage.foldername(name))[2] = (SELECT auth.uid())::text
  );
