import { supabase } from '@/integrations/supabase/client';

const STORAGE_CHUNK = 100;

async function removeFiles(paths: string[]) {
  if (!supabase || paths.length === 0) return;
  for (let i = 0; i < paths.length; i += STORAGE_CHUNK) {
    const { error } = await supabase.storage.from('photos').remove(paths.slice(i, i + STORAGE_CHUNK));
    // Datenbankeintrag ist bereits weg; eine verwaiste Datei ist unkritisch
    if (error) console.error('Fotodateien konnten nicht gelöscht werden:', error);
  }
}

/** Löscht Fotos: zuerst die Datenbankeinträge, dann die Dateien im Speicher. */
export async function deletePhotos(photos: { id: string; file_path: string }[]) {
  if (!supabase || photos.length === 0) return;
  const { error } = await supabase.
  from('photos').
  delete().
  in('id', photos.map((p) => p.id));
  if (error) throw error;
  await removeFiles(photos.map((p) => p.file_path));
}

/** Löscht ein Album samt aller Fotos und Dateien. */
export async function deleteAlbum(albumId: string) {
  if (!supabase) return;
  const { data: photos, error: listError } = await supabase.
  from('photos').
  select('file_path').
  eq('album_id', albumId);
  if (listError) throw listError;

  // Fotos werden per ON DELETE CASCADE mit entfernt
  const { error } = await supabase.from('photo_albums').delete().eq('id', albumId);
  if (error) throw error;

  await removeFiles((photos ?? []).map((p) => p.file_path));
}
