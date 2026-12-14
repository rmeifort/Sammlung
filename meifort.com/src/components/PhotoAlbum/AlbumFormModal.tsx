import { useEffect, useState } from 'react';
import { X, Loader2, Save, FolderPlus, Check, ImageIcon } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { withPhotoUrls } from '@/lib/photoStorage';

export interface AlbumFormValues {
  id?: string;
  name: string;
  description: string | null;
  cover_photo_id?: string | null;
  period?: string | null;
  location?: string | null;
  cover_position?: string | null;
}

type CoverPosition = 'top' | 'center' | 'bottom';

interface CoverCandidate {
  id: string;
  title: string | null;
  file_name: string;
  url: string;
}

interface AlbumFormModalProps {
  /** Ohne id: neues Album anlegen, mit id: Album bearbeiten */
  album?: AlbumFormValues;
  onClose: () => void;
  onSaved: (albumId: string) => void;
}

export default function AlbumFormModal({ album, onClose, onSaved }: AlbumFormModalProps) {
  const isEdit = Boolean(album?.id);
  const [name, setName] = useState(album?.name ?? '');
  const [description, setDescription] = useState(album?.description ?? '');
  const [period, setPeriod] = useState(album?.period ?? '');
  const [location, setLocation] = useState(album?.location ?? '');
  const [coverPosition, setCoverPosition] = useState<CoverPosition>(
    (album?.cover_position as CoverPosition | undefined) ?? 'center');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [coverId, setCoverId] = useState<string | null>(album?.cover_photo_id ?? null);
  const [candidates, setCandidates] = useState<CoverCandidate[]>([]);
  const [loadingCandidates, setLoadingCandidates] = useState(false);

  // Fotos des Albums als Cover-Kandidaten laden (nur beim Bearbeiten)
  useEffect(() => {
    const albumId = album?.id;
    if (!supabase || !albumId) return;
    let cancelled = false;

    const load = async () => {
      setLoadingCandidates(true);
      const { data: photos } = await supabase.
      from('photos').
      select('id, title, file_name, file_path, thumb_path').
      eq('album_id', albumId).
      order('sort_order', { ascending: true }).
      order('created_at', { ascending: false });

      if (photos && photos.length > 0) {
        const signed = await withPhotoUrls(photos);
        if (!cancelled) {
          setCandidates(signed.map((p) => ({
            id: p.id,
            title: p.title,
            file_name: p.file_name,
            url: p.thumb_url
          })));
        }
      }
      if (!cancelled) setLoadingCandidates(false);
    };
    load();
    return () => {cancelled = true;};
  }, [album?.id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !name.trim()) return;

    setSaving(true);
    setError(null);
    try {
      const values = {
        name: name.trim(),
        description: description.trim() || null,
        period: period.trim() || null,
        location: location.trim() || null,
        cover_position: coverPosition
      };

      if (isEdit && album?.id) {
        const { error: updateError } = await supabase.
        from('photo_albums').
        update({ ...values, cover_photo_id: coverId, updated_at: new Date().toISOString() }).
        eq('id', album.id);
        if (updateError) throw updateError;
        onSaved(album.id);
      } else {
        const { data, error: insertError } = await supabase.
        from('photo_albums').
        insert(values).
        select('id').
        single();
        if (insertError) throw insertError;
        onSaved(data.id);
      }
    } catch (err) {
      console.error('Album speichern fehlgeschlagen:', err);
      setError('Das Album konnte nicht gespeichert werden.');
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={onClose}>
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className={`bg-surface border border-border rounded-xl w-full ${isEdit ? 'max-w-2xl' : 'max-w-md'} max-h-[90vh] flex flex-col shadow-2xl`}>

        <div className="flex items-center justify-between p-4 border-b border-border">
          <h3 className="text-lg font-semibold text-text">
            {isEdit ? 'Album bearbeiten' : 'Neues Album'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-text-muted hover:text-text hover:bg-muted rounded-lg transition-colors">

            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 flex flex-col gap-4 overflow-y-auto">
          <div>
            <label htmlFor="album-name" className="block text-sm font-medium text-text mb-1">Name</label>
            <input
              id="album-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="z. B. Urlaub 2026"
              maxLength={120}
              autoFocus
              className="w-full px-4 py-2 bg-background border border-border rounded-lg text-text focus:border-primary focus:outline-none" />

          </div>
          <div>
            <label htmlFor="album-description" className="block text-sm font-medium text-text mb-1">
              Beschreibung <span className="text-text-muted font-normal">(optional)</span>
            </label>
            <textarea
              id="album-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              maxLength={500}
              className="w-full px-4 py-2 bg-background border border-border rounded-lg text-text focus:border-primary focus:outline-none resize-none" />

          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="album-period" className="block text-sm font-medium text-text mb-1">
                Zeitraum <span className="text-text-muted font-normal">(optional)</span>
              </label>
              <input
                id="album-period"
                type="text"
                value={period}
                onChange={(e) => setPeriod(e.target.value)}
                placeholder="z. B. Mai 2026"
                maxLength={60}
                className="w-full px-4 py-2 bg-background border border-border rounded-lg text-text focus:border-primary focus:outline-none" />
            </div>
            <div>
              <label htmlFor="album-location" className="block text-sm font-medium text-text mb-1">
                Ort <span className="text-text-muted font-normal">(optional)</span>
              </label>
              <input
                id="album-location"
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="z. B. Mallorca"
                maxLength={80}
                className="w-full px-4 py-2 bg-background border border-border rounded-lg text-text focus:border-primary focus:outline-none" />
            </div>
          </div>

          {isEdit &&
          <div>
              <span className="block text-sm font-medium text-text mb-1">Coverbild</span>
              <p className="text-xs text-text-muted mb-2">
                Wählen Sie ein Foto aus diesem Album. Ohne Auswahl wird automatisch das erste Foto verwendet.
              </p>
              {loadingCandidates ?
            <div className="flex justify-center py-6">
                  <Loader2 className="w-5 h-5 text-primary animate-spin" />
                </div> :
            candidates.length === 0 ?
            <p className="text-sm text-text-muted py-4 text-center bg-background border border-border rounded-lg">
                  Dieses Album enthält noch keine Fotos.
                </p> :

            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 max-h-72 overflow-y-auto p-1">
                  <button
                type="button"
                onClick={() => setCoverId(null)}
                title="Automatisch (erstes Foto)"
                className={`relative aspect-square rounded-lg border-2 flex flex-col items-center justify-center gap-1 text-xs text-text-muted bg-background transition-colors ${
                coverId === null ? 'border-primary' : 'border-border hover:border-primary/40'}`
                }>

                    <ImageIcon className="w-5 h-5" />
                    Automatisch
                    {coverId === null && <Check className="absolute top-1 right-1 w-4 h-4 p-0.5 bg-primary text-primary-foreground rounded-full" />}
                  </button>
                  {candidates.map((c) =>
              <button
                key={c.id}
                type="button"
                onClick={() => setCoverId(c.id)}
                title={c.title || c.file_name}
                aria-pressed={coverId === c.id}
                className={`relative aspect-square rounded-lg overflow-hidden border-2 transition-colors ${
                coverId === c.id ? 'border-primary ring-2 ring-primary/40' : 'border-transparent hover:border-primary/40'}`
                }>

                      {c.url ?
                <img src={c.url} alt={c.title || c.file_name} loading="lazy" className="w-full h-full object-cover" /> :
                <div className="w-full h-full bg-muted" />}
                      {coverId === c.id && <Check className="absolute top-1 right-1 w-4 h-4 p-0.5 bg-primary text-primary-foreground rounded-full" />}
                    </button>
              )}
                </div>
            }
            </div>
          }

          {isEdit &&
          <div>
              <span className="block text-sm font-medium text-text mb-1">Bildausschnitt in der Übersicht</span>
              <p className="text-xs text-text-muted mb-2">Welcher Teil des Coverbilds auf der Albumkarte zu sehen ist.</p>
              <div className="inline-flex bg-background border border-border rounded-lg p-1">
                {([['top', 'Oben'], ['center', 'Mitte'], ['bottom', 'Unten']] as const).map(([value, label]) =>
              <button
                key={value}
                type="button"
                onClick={() => setCoverPosition(value)}
                aria-pressed={coverPosition === value}
                className={`px-4 py-1.5 text-sm rounded-md transition-colors ${
                coverPosition === value ? 'bg-primary text-primary-foreground' : 'text-text-muted hover:text-text'}`}>
                    {label}
                  </button>
              )}
              </div>
            </div>
          }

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
            disabled={!name.trim() || saving}
            className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary-muted transition-colors disabled:opacity-50">

            {saving ?
            <Loader2 className="w-4 h-4 animate-spin" /> :
            isEdit ? <Save className="w-4 h-4" /> : <FolderPlus className="w-4 h-4" />}
            {isEdit ? 'Speichern' : 'Album anlegen'}
          </button>
        </div>
      </form>
    </div>);

}
