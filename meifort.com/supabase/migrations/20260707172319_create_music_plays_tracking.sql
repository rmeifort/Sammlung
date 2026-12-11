-- Music plays tracking table
CREATE TABLE public.music_plays (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  track_id UUID REFERENCES public.music_tracks(id) ON DELETE CASCADE NOT NULL,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  visitor_id TEXT,
  played_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  duration_played INTEGER DEFAULT 0,
  completed BOOLEAN DEFAULT false
);

-- Index for efficient queries
CREATE INDEX idx_music_plays_track_id ON public.music_plays(track_id);
CREATE INDEX idx_music_plays_played_at ON public.music_plays(played_at);
CREATE INDEX idx_music_plays_user_id ON public.music_plays(user_id);

-- Enable RLS
ALTER TABLE public.music_plays ENABLE ROW LEVEL SECURITY;

-- Allow authenticated users to insert their own plays
CREATE POLICY "Users can insert their own plays" ON public.music_plays
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()));

-- Allow admins to read all plays for statistics
CREATE POLICY "Admins can read all plays" ON public.music_plays
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = (SELECT auth.uid()) AND is_admin = true
    )
  );

-- Allow users to read their own plays
CREATE POLICY "Users can read their own plays" ON public.music_plays
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));