-- Music tracks table
CREATE TABLE public.music_tracks (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  title TEXT NOT NULL,
  artist TEXT,
  file_path TEXT NOT NULL,
  file_size INTEGER,
  duration INTEGER,
  sort_order INTEGER NOT NULL DEFAULT 0,
  uploaded_by UUID REFERENCES auth.users NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Music permissions table
CREATE TABLE public.music_permissions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users NOT NULL UNIQUE,
  can_listen BOOLEAN NOT NULL DEFAULT false,
  can_upload BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Music access requests table
CREATE TABLE public.music_access_requests (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users NOT NULL,
  request_type TEXT NOT NULL CHECK (request_type IN ('listen', 'upload')),
  message TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  processed_at TIMESTAMP WITH TIME ZONE,
  processed_by UUID REFERENCES auth.users
);

-- Indexes
CREATE INDEX idx_music_tracks_sort_order ON public.music_tracks(sort_order);
CREATE INDEX idx_music_tracks_uploaded_by ON public.music_tracks(uploaded_by);
CREATE INDEX idx_music_permissions_user_id ON public.music_permissions(user_id);
CREATE INDEX idx_music_access_requests_user_id ON public.music_access_requests(user_id);
CREATE INDEX idx_music_access_requests_status ON public.music_access_requests(status);

-- Enable RLS
ALTER TABLE public.music_tracks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.music_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.music_access_requests ENABLE ROW LEVEL SECURITY;

-- RLS Policies for music_tracks
-- Users with listen permission can view all tracks
CREATE POLICY "Users with listen permission can view tracks"
  ON public.music_tracks FOR SELECT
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

-- Users with upload permission can insert tracks
CREATE POLICY "Users with upload permission can insert tracks"
  ON public.music_tracks FOR INSERT
  TO authenticated
  WITH CHECK (
    uploaded_by = (SELECT auth.uid())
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

-- Users with upload permission can update their own tracks, admins can update all
CREATE POLICY "Users can update own tracks or admin all"
  ON public.music_tracks FOR UPDATE
  TO authenticated
  USING (
    (
      uploaded_by = (SELECT auth.uid())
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
      uploaded_by = (SELECT auth.uid())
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

-- Only admins can delete tracks
CREATE POLICY "Only admins can delete tracks"
  ON public.music_tracks FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.admin_users
      WHERE user_id = (SELECT auth.uid())
    )
  );

-- RLS Policies for music_permissions
-- Users can view their own permissions
CREATE POLICY "Users can view own permissions"
  ON public.music_permissions FOR SELECT
  TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR
    EXISTS (
      SELECT 1 FROM public.admin_users
      WHERE user_id = (SELECT auth.uid())
    )
  );

-- Only admins can manage permissions
CREATE POLICY "Admins can insert permissions"
  ON public.music_permissions FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.admin_users
      WHERE user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY "Admins can update permissions"
  ON public.music_permissions FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.admin_users
      WHERE user_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.admin_users
      WHERE user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY "Admins can delete permissions"
  ON public.music_permissions FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.admin_users
      WHERE user_id = (SELECT auth.uid())
    )
  );

-- RLS Policies for music_access_requests
-- Users can view their own requests, admins can view all
CREATE POLICY "Users can view own requests"
  ON public.music_access_requests FOR SELECT
  TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR
    EXISTS (
      SELECT 1 FROM public.admin_users
      WHERE user_id = (SELECT auth.uid())
    )
  );

-- Authenticated users can create requests
CREATE POLICY "Users can create requests"
  ON public.music_access_requests FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
  );

-- Only admins can update requests (approve/reject)
CREATE POLICY "Admins can update requests"
  ON public.music_access_requests FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.admin_users
      WHERE user_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.admin_users
      WHERE user_id = (SELECT auth.uid())
    )
  );

-- Only admins can delete requests
CREATE POLICY "Admins can delete requests"
  ON public.music_access_requests FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.admin_users
      WHERE user_id = (SELECT auth.uid())
    )
  );

-- Create storage bucket for music files
-- Bucket 'music' wird in 000_init_storage.sql erstellt;

-- Storage policies for music bucket
CREATE POLICY "Users with listen can download music"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'music'
    AND (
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
    )
  );

CREATE POLICY "Users with upload can upload music"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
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

CREATE POLICY "Admins can delete music files"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'music'
    AND EXISTS (
      SELECT 1 FROM public.admin_users
      WHERE user_id = (SELECT auth.uid())
    )
  );