import { useState } from 'react';
import { X, Loader2, Save, FolderPlus } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';

export interface AlbumFormValues {
  id?: string;
  name: string;
  description: string | null;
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
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !name.trim()) return;

    setSaving(true);
    setError(null);
    try {
      const values = {
        name: name.trim(),
        description: description.trim() || null
      };

      if (isEdit && album?.id) {
        const { error: updateError } = await supabase.
        from('photo_albums').
        update({ ...values, updated_at: new Date().toISOString() }).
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
        className="bg-surface border border-border rounded-xl w-full max-w-md shadow-2xl">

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

        <div className="p-4 flex flex-col gap-4">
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
