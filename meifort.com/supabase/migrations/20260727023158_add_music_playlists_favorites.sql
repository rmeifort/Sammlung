-- Music Playlists table
CREATE TABLE public.music_playlists (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  cover_image_path TEXT,
  user_id UUID REFERENCES auth.users NOT NULL,
  is_public BOOLEAN NOT NULL DEFAULT false,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Playlist tracks junction table
CREATE TABLE public.music_playlist_tracks (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  playlist_id UUID REFERENCES public.music_playlists(id) ON DELETE CASCADE NOT NULL,
  track_id UUID REFERENCES public.music_tracks(id) ON DELETE CASCADE NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  added_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(playlist_id, track_id)
);

-- Music favorites table
CREATE TABLE public.music_favorites (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users NOT NULL,
  track_id UUID REFERENCES public.music_tracks(id) ON DELETE CASCADE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(user_id, track_id)
);

-- Indexes for new tables only
CREATE INDEX idx_music_playlists_user_id ON public.music_playlists(user_id);
CREATE INDEX idx_music_playlist_tracks_playlist_id ON public.music_playlist_tracks(playlist_id);
CREATE INDEX idx_music_favorites_user_id ON public.music_favorites(user_id);

-- Enable RLS
ALTER TABLE public.music_playlists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.music_playlist_tracks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.music_favorites ENABLE ROW LEVEL SECURITY;

-- Playlists policies
CREATE POLICY "Users can view own playlists" ON public.music_playlists
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can create own playlists" ON public.music_playlists
  FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can update own playlists" ON public.music_playlists
  FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can delete own playlists" ON public.music_playlists
  FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- Playlist tracks policies - separate per action
CREATE POLICY "Users can view own playlist tracks" ON public.music_playlist_tracks
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.music_playlists p WHERE p.id = playlist_id AND p.user_id = (SELECT auth.uid())));

CREATE POLICY "Users can add to own playlists" ON public.music_playlist_tracks
  FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.music_playlists p WHERE p.id = playlist_id AND p.user_id = (SELECT auth.uid())));

CREATE POLICY "Users can update own playlist tracks" ON public.music_playlist_tracks
  FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.music_playlists p WHERE p.id = playlist_id AND p.user_id = (SELECT auth.uid())));

CREATE POLICY "Users can remove from own playlists" ON public.music_playlist_tracks
  FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.music_playlists p WHERE p.id = playlist_id AND p.user_id = (SELECT auth.uid())));

-- Favorites policies
CREATE POLICY "Users can view own favorites" ON public.music_favorites
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can add favorites" ON public.music_favorites
  FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can remove favorites" ON public.music_favorites
  FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);