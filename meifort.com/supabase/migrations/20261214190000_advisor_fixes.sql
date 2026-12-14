-- Funde der Supabase-Sicherheitsprüfung (supabase db advisors, 14.12.2026)

-- 1. can_reshare_with_permission wird nur in der Zugriffsregel für filebox_shares gebraucht
--    (angemeldete Benutzer). Nicht angemeldete Besucher dürfen sie nicht aufrufen.
REVOKE EXECUTE ON FUNCTION public.can_reshare_with_permission(text, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_reshare_with_permission(text, uuid, text) TO authenticated;

-- 2. Indizes für Fremdschlüssel (schnelleres Löschen von Benutzern, Titeln und Fotos)
CREATE INDEX IF NOT EXISTS client_errors_user_id_idx ON public.client_errors (user_id);
CREATE INDEX IF NOT EXISTS filebox_permissions_granted_by_idx ON public.filebox_permissions (granted_by);
CREATE INDEX IF NOT EXISTS music_access_requests_processed_by_idx ON public.music_access_requests (processed_by);
CREATE INDEX IF NOT EXISTS music_favorites_track_id_idx ON public.music_favorites (track_id);
CREATE INDEX IF NOT EXISTS music_playlist_tracks_track_id_idx ON public.music_playlist_tracks (track_id);
CREATE INDEX IF NOT EXISTS photo_albums_cover_photo_id_idx ON public.photo_albums (cover_photo_id);
