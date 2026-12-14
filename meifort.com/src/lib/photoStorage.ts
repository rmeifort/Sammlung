// Fotos im Speicher-Bucket "photos": Hochladen (verkleinert + Vorschaubild), signierte
// Adressen und Löschen. Vorschaubilder liegen neben dem Foto als <name>.thumb.jpg und
// stehen in photos.thumb_path; ältere Fotos ohne Vorschaubild zeigen das Original.
import { supabase } from '@/integrations/supabase/client';
import { makeThumbnail, shrinkImage } from '@/lib/imageResize';

const BUCKET = 'photos';
const URL_TTL = 3600;

export interface UploadedPhoto {
  file_path: string;
  thumb_path: string | null;
  file_size: number;
  mime_type: string;
}

/** Lädt ein Foto (verkleinert) samt Vorschaubild in den Ordner des Albums hoch. */
export async function uploadPhoto(albumId: string, original: File): Promise<UploadedPhoto> {
  const file = await shrinkImage(original);
  const ext = file.name.includes('.') ? file.name.split('.').pop()!.toLowerCase() : 'jpg';
  const base = `${albumId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const file_path = `${base}.${ext}`;

  const { error } = await supabase.storage.from(BUCKET).upload(file_path, file, { contentType: file.type });
  if (error) throw error;

  // Vorschaubild ist eine Zugabe – scheitert es, bleibt das Foto trotzdem nutzbar
  let thumb_path: string | null = null;
  const thumb = await makeThumbnail(file);
  if (thumb) {
    const path = `${base}.thumb.jpg`;
    const { error: thumbError } = await supabase.storage.from(BUCKET).upload(path, thumb, { contentType: 'image/jpeg' });
    if (!thumbError) thumb_path = path;
  }
  return { file_path, thumb_path, file_size: file.size, mime_type: file.type };
}

/** Signierte Adressen in einem Aufruf: url = Original, thumb_url = Vorschaubild (sonst Original). */
export async function withPhotoUrls<T extends { file_path: string; thumb_path?: string | null }>(
  photos: T[],
): Promise<(T & { url: string; thumb_url: string })[]> {
  if (photos.length === 0) return [];
  const paths = [...new Set(photos.flatMap((p) => (p.thumb_path ? [p.file_path, p.thumb_path] : [p.file_path])))];
  const { data } = await supabase.storage.from(BUCKET).createSignedUrls(paths, URL_TTL);
  const signed = new Map((data ?? []).filter((d) => d.path && d.signedUrl).map((d) => [d.path as string, d.signedUrl]));
  return photos.map((p) => {
    const url = signed.get(p.file_path) ?? '';
    return { ...p, url, thumb_url: (p.thumb_path && signed.get(p.thumb_path)) || url };
  });
}

/** Signierte Adresse des Vorschaubilds (oder des Originals) für ein einzelnes Foto. */
export async function thumbUrl(photo: { file_path: string; thumb_path?: string | null }): Promise<string | null> {
  const [p] = await withPhotoUrls([photo]);
  return p?.thumb_url || null;
}

/** Alle Dateien eines Fotos (Original und Vorschaubild). */
export function photoFiles(photos: { file_path: string; thumb_path?: string | null }[]): string[] {
  return photos.flatMap((p) => (p.thumb_path ? [p.file_path, p.thumb_path] : [p.file_path]));
}
