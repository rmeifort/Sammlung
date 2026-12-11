-- Music albums table
CREATE TABLE public.music_albums (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  title TEXT NOT NULL,
  artist TEXT,
  cover_image_path TEXT,
  description TEXT,
  release_year INTEGER,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_by UUID REFERENCES auth.users NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Add album_id to music_tracks
ALTER TABLE public.music_tracks
ADD COLUMN album_id UUID REFERENCES public.music_albums(id) ON DELETE SET NULL;

-- Add track_number for ordering within album
ALTER TABLE public.music_tracks
ADD COLUMN track_number INTEGER;

-- Indexes
CREATE INDEX idx_music_albums_sort_order ON public.music_albums(sort_order);
CREATE INDEX idx_music_albums_created_by ON public.music_albums(created_by);
CREATE INDEX idx_music_tracks_album_id ON public.music_tracks(album_id);

-- Enable RLS
ALTER TABLE public.music_albums ENABLE ROW LEVEL SECURITY;

-- RLS Policies for music_albums
CREATE POLICY "Users with listen permission can view albums"
  ON public.music_albums FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.music_permissions
      WHERE user_id = (SELECT auth.uid())
      AND can_listen = true
    )
    OR
    EXISTS (
      SELECT 1 FROM public.admin_users
      WHERE user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY "Users with upload permission can create albums"
  ON public.music_albums FOR INSERT
  TO authenticated
  WITH CHECK (
    created_by = (SELECT auth.uid())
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

CREATE POLICY "Users with upload permission can update own albums or admin all"
  ON public.music_albums FOR UPDATE
  TO authenticated
  USING (
    (
      created_by = (SELECT auth.uid())
      AND EXISTS (
        SELECT 1 FROM public.music_permissions
        WHERE user_id = (SELECT auth.uid())
        AND can_upload = true
      )
    )
    OR
    EXISTS (
      SELECT 1 FROM public.admin_users
      WHERE user_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    (
      created_by = (SELECT auth.uid())
      AND EXISTS (
        SELECT 1 FROM public.music_permissions
        WHERE user_id = (SELECT auth.uid())
        AND can_upload = true
      )
    )
    OR
    EXISTS (
      SELECT 1 FROM public.admin_users
      WHERE user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY "Only admins can delete albums"
  ON public.music_albums FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.admin_users
      WHERE user_id = (SELECT auth.uid())
    )
  );