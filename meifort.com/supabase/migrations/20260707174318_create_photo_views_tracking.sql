-- Photo views tracking table
CREATE TABLE public.photo_views (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  photo_id UUID REFERENCES public.photos(id) ON DELETE CASCADE NOT NULL,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  visitor_id TEXT,
  viewed_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Indexes for efficient queries
CREATE INDEX idx_photo_views_photo_id ON public.photo_views(photo_id);
CREATE INDEX idx_photo_views_viewed_at ON public.photo_views(viewed_at);
CREATE INDEX idx_photo_views_user_id ON public.photo_views(user_id);

-- Enable RLS
ALTER TABLE public.photo_views ENABLE ROW LEVEL SECURITY;

-- Allow authenticated users to insert views
CREATE POLICY "Users can insert photo views" ON public.photo_views
  FOR INSERT TO authenticated
  WITH CHECK (true);

-- Allow admins to read all views for statistics
CREATE POLICY "Admins can read all photo views" ON public.photo_views
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = (SELECT auth.uid()) AND is_admin = true
    )
  );