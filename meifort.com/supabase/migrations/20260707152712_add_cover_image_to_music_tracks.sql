-- Add cover image path to music tracks
ALTER TABLE public.music_tracks
ADD COLUMN cover_image_path TEXT;

-- Storage policy for cover images (reuse music bucket)
CREATE POLICY "Users with upload can upload cover images"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'music'
    AND (
      EXISTS (
        SELECT 1 FROM public.music_permissions
        WHERE user_id = (SELECT auth.uid())
        AND can_upload = true
      )
      OR
      EXISTS (
        SELECT 1 FROM public.admin_users
        WHERE user_id = (SELECT auth.uid())
      )
    )
  );