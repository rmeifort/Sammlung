-- Benutzer löschen (Admin): räumt alle Daten auf, die das Löschen des Auth-Kontos
-- sonst blockieren würden (Fremdschlüssel ohne ON DELETE CASCADE), und gibt die
-- Speicherdateien zurück, die die Edge Function "admin-users" anschließend entfernt.
--
-- Gemeinsame Inhalte bleiben erhalten:
--   * hochgeladene Musiktitel und Musik-Alben gehen an den löschenden Admin über
--   * Fotos bleiben im Album (uploaded_by wird automatisch NULL)
-- Persönliche Inhalte werden gelöscht:
--   * Filebox (Ordner, Dateien, Freigaben, Favoriten, Aktivitäten), WebDAV-Tokens/Locks
--   * Playlists, Musik-Favoriten, Musikrechte und -anfragen, Album-Anfragen

create or replace function public.admin_prepare_user_deletion(target uuid, successor uuid)
returns table (bucket text, path text)
language plpgsql
security definer
set search_path = public
as $$
begin
  if target is null or successor is null or target = successor then
    raise exception 'Ungültige Parameter';
  end if;

  -- Zu löschende Speicherdateien merken
  return query
    select 'filebox'::text, f.file_path from filebox_files f where f.owner_id = target
    union all
    select 'music'::text, p.cover_image_path from music_playlists p
      where p.user_id = target and p.cover_image_path like 'playlist-covers/%';

  -- Gemeinsame Musikbibliothek dem Admin übertragen
  update music_tracks set uploaded_by = successor where uploaded_by = target;
  update music_albums set created_by = successor where created_by = target;
  update music_access_requests set processed_by = null where processed_by = target;

  -- Persönliche Daten ohne Cascade-Fremdschlüssel
  delete from music_playlists where user_id = target;
  delete from music_favorites where user_id = target;
  delete from music_permissions where user_id = target;
  delete from music_access_requests where user_id = target;
  delete from filebox_favorites where user_id = target;
  delete from filebox_activity_log where user_id = target;
  delete from webdav_tokens where user_id = target;
  delete from webdav_locks where user_id = target;
  update filebox_permissions set granted_by = null where granted_by = target;
end;
$$;

revoke all on function public.admin_prepare_user_deletion(uuid, uuid) from public, anon, authenticated;
grant execute on function public.admin_prepare_user_deletion(uuid, uuid) to service_role;
