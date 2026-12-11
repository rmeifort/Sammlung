import { useEffect, useState } from 'react';
import { X, Loader2, Save } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';

interface AlbumOption {
  id: string;
  name: string;
}

interface PhotoEditModalProps {
  /** Ein Foto bearbeiten (Titel, Beschreibung, Album) … */
  photo?: { id: string; title: string | null; description: string | null; file_name: string };
  /** … oder mehrere Fotos in ein anderes Album verschieben */
  photoIds?: string[];
  currentAlbumId: string;
  onClose: () => void;
  /** movedIds: Fotos, die das aktuelle Album verlassen haben */
  onSaved: (movedIds: string[]) => void;
}

export default function PhotoEditModal({ photo, photoIds, currentAlbumId, onClose, onSaved }: PhotoEditModalProps) {
  const isBulk = !photo;
  const ids = photo ? [photo.id] : photoIds ?? [];
  const [title, setTitle] = useState(photo?.title ?? '');
  const [description, setDescription] = useState(photo?.description ?? '');
  const [albumId, setAlbumId] = useState(currentAlbumId);
  const [albums, setAlbums] = useState<AlbumOption[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase) return;
    supabase.
    from('photo_albums').
    select('id, name').
    order('name').
    then(({ data }) => setAlbums(data ?? []));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || ids.length === 0) return;

    setSaving(true);
    setError(null);
    try {
      const moving = albumId !== currentAlbumId;
      const values: { title?: string | null; description?: string | null; album_id?: string } = {};
      if (!isBulk) {
        values.title = title.trim() || null;
        values.description = description.trim() || null;
      }
      if (moving) values.album_id = albumId;

      if (Object.keys(values).length > 0) {
        const { error: updateError } = await supabase.
        from('photos').
        update(values).
        in('id', ids);
        if (updateError) throw updateError;
      }

      if (moving) {
        // Verschobenes Foto darf nicht Cover des alten Albums bleiben
        await supabase.
        from('photo_albums').
        update({ cover_photo_id: null }).
        eq('id', currentAlbumId).
        in('cover_photo_id', ids);
      }

      onSaved(moving ? ids : []);
    } catch (err) {
      console.error('Foto speichern fehlgeschlagen:', err);
      setError('Die Änderungen konnten nicht gespeichert werden.');
      setSaving(false);
    }
  };

  const canSave = isBulk ? albumId !== currentAlbumId : true;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={onClose}>
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="bg-surface border border-border rounded-xl w-full max-w-md shadow-2xl">

        <div className="flex items-center justify-between p-4 border-b border-border">
          <h3 className="text-lg font-semibold text-text">
            {isBulk ? `${ids.length} Fotos verschieben` : 'Foto bearbeiten'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-text-muted hover:text-text hover:bg-muted rounded-lg transition-colors">

            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 flex flex-col gap-4">
          {!isBulk &&
          <>
              <div>
                <label htmlFor="photo-title" className="block text-sm font-medium text-text mb-1">Titel</label>
                <input
                id="photo-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={photo?.file_name}
                maxLength={200}
                autoFocus
                className="w-full px-4 py-2 bg-background border border-border rounded-lg text-text focus:border-primary focus:outline-none" />

              </div>
              <div>
                <label htmlFor="photo-description" className="block text-sm font-medium text-text mb-1">
                  Beschreibung <span className="text-text-muted font-normal">(optional)</span>
                </label>
                <textarea
                id="photo-description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
                maxLength={1000}
                className="w-full px-4 py-2 bg-background border border-border rounded-lg text-text focus:border-primary focus:outline-none resize-none" />

              </div>
            </>
          }

          <div>
            <label htmlFor="photo-album" className="block text-sm font-medium text-text mb-1">Album</label>
            <select
              id="photo-album"
              value={albumId}
              onChange={(e) => setAlbumId(e.target.value)}
              className="w-full px-4 py-2 bg-background border border-border rounded-lg text-text focus:border-primary focus:outline-none">

              {albums.map((a) =>
              <option key={a.id} value={a.id}>
                  {a.name}{a.id === currentAlbumId ? ' (aktuell)' : ''}
                </option>
              )}
            </select>
          </div>

          {error && <p className="text-sm text-red-500">{error}</p>}
        </div>

        <div className="flex justify-end gap-3 p-4 border-t border-border">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-text-muted hover:text-text transition-colors">

            Abbrechen
          </button>
          <button
            type="submit"
            disabled={!canSave || saving}
            className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary-muted transition-colors disabled:opacity-50">

            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            {isBulk ? 'Verschieben' : 'Speichern'}
          </button>
        </div>
      </form>
    </div>);

}
