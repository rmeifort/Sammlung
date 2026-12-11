-- Admin can create albums
CREATE POLICY "Admin can create albums"
  ON public.photo_albums FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (select auth.uid())
      AND p.is_admin = true
    )
  );

-- Admin can update albums
CREATE POLICY "Admin can update albums"
  ON public.photo_albums FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (select auth.uid())
      AND p.is_admin = true
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (select auth.uid())
      AND p.is_admin = true
    )
  );

-- Admin can delete albums
CREATE POLICY "Admin can delete albums"
  ON public.photo_albums FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (select auth.uid())
      AND p.is_admin = true
    )
  );

-- Admin can delete any photo
CREATE POLICY "Admin can delete any photo"
  ON public.photos FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (select auth.uid())
      AND p.is_admin = true
    )
  );

-- Admin can update photos (move between albums)
CREATE POLICY "Admin can update photos"
  ON public.photos FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (select auth.uid())
      AND p.is_admin = true
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (select auth.uid())
      AND p.is_admin = true
    )
  );

-- Admin can insert photos
CREATE POLICY "Admin can insert photos"
  ON public.photos FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (select auth.uid())
      AND p.is_admin = true
    )
  );

-- Admin can delete storage objects
CREATE POLICY "Admin can delete any storage object"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'photos'
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (select auth.uid())
      AND p.is_admin = true
    )
  );