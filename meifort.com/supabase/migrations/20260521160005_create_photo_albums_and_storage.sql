-- Albums/Folders table
CREATE TABLE public.photo_albums (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  cover_photo_id UUID,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS on albums
ALTER TABLE public.photo_albums ENABLE ROW LEVEL SECURITY;

-- Anyone with album access can read albums
CREATE POLICY "Users with album access can read albums"
  ON public.photo_albums FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE profiles.id = (select auth.uid())
      AND profiles.has_album_access = true
    )
  );

-- Photos table
CREATE TABLE public.photos (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  album_id UUID REFERENCES public.photo_albums(id) ON DELETE CASCADE NOT NULL,
  title TEXT,
  description TEXT,
  file_path TEXT NOT NULL,
  file_name TEXT NOT NULL,
  file_size INTEGER,
  mime_type TEXT,
  uploaded_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS on photos
ALTER TABLE public.photos ENABLE ROW LEVEL SECURITY;

-- Users with album access can read photos
CREATE POLICY "Users with album access can read photos"
  ON public.photos FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE profiles.id = (select auth.uid())
      AND profiles.has_album_access = true
    )
  );

-- Users with album access can upload photos
CREATE POLICY "Users with album access can insert photos"
  ON public.photos FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE profiles.id = (select auth.uid())
      AND profiles.has_album_access = true
    )
    AND uploaded_by = (select auth.uid())
  );

-- Users can delete their own photos
CREATE POLICY "Users can delete own photos"
  ON public.photos FOR DELETE
  TO authenticated
  USING (uploaded_by = (select auth.uid()));

-- Indexes
CREATE INDEX idx_photos_album_id ON public.photos(album_id);
CREATE INDEX idx_photos_uploaded_by ON public.photos(uploaded_by);
CREATE INDEX idx_photo_albums_created_at ON public.photo_albums(created_at);

-- Add foreign key for cover photo (after photos table exists)
ALTER TABLE public.photo_albums 
  ADD CONSTRAINT fk_cover_photo 
  FOREIGN KEY (cover_photo_id) 
  REFERENCES public.photos(id) 
  ON DELETE SET NULL;

-- Create storage bucket for photos
-- Bucket 'photos' wird in 000_init_storage.sql erstellt

-- Storage policies for photos bucket
CREATE POLICY "Users with album access can upload photos"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'photos'
    AND EXISTS (
      SELECT 1 FROM public.profiles
      WHERE profiles.id = (select auth.uid())
      AND profiles.has_album_access = true
    )
  );

CREATE POLICY "Users with album access can read photos"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'photos'
    AND EXISTS (
      SELECT 1 FROM public.profiles
      WHERE profiles.id = (select auth.uid())
      AND profiles.has_album_access = true
    )
  );

CREATE POLICY "Users can delete own uploaded photos"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'photos'
    AND owner = (select auth.uid())
  );

-- Insert some default albums
INSERT INTO public.photo_albums (name, description) VALUES
  ('Familie', 'Familienfotos und besondere Momente'),
  ('Urlaub', 'Reisen und Abenteuer'),
  ('Events', 'Feiern, Feste und Veranstaltungen'),
  ('Natur', 'Landschaften und Naturaufnahmen');