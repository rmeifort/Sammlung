import { useEffect, useRef, useState } from 'react';
import { Loader2, Pencil, X } from 'lucide-react';
import { validateName, type ItemRef } from './fileboxOps';

interface RenameDialogProps {
  item: ItemRef;
  onClose: () => void;
  /** Wirft bei Fehlern (z. B. Name schon vergeben) – die Meldung wird angezeigt. */
  onRename: (newName: string) => Promise<void>;
}

export default function RenameDialog({ item, onClose, onRename }: RenameDialogProps) {
  const [name, setName] = useState(item.name);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Bei Dateien nur den Namen ohne Endung markieren
  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    input.focus();
    const dot = item.type === 'file' ? item.name.lastIndexOf('.') : -1;
    input.setSelectionRange(0, dot > 0 ? dot : item.name.length);
  }, [item]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const invalid = validateName(name);
    if (invalid) {
      setError(invalid);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onRename(name.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Umbenennen fehlgeschlagen');
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={onClose}>
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="bg-surface border border-border rounded-2xl p-6 w-full max-w-md">

        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-text flex items-center gap-2">
            <Pencil className="w-5 h-5 text-primary" />
            {item.type === 'folder' ? 'Ordner umbenennen' : 'Datei umbenennen'}
          </h3>
          <button type="button" onClick={onClose} className="p-1 hover:bg-muted rounded-lg">
            <X className="w-5 h-5 text-text-muted" />
          </button>
        </div>
        <input
          ref={inputRef}
          type="text"
          value={name}
          onChange={(e) => {setName(e.target.value);setError(null);}}
          maxLength={255}
          className="w-full px-4 py-3 bg-input border border-border rounded-lg text-text mb-2 focus:outline-none focus:ring-2 focus:ring-primary/50" />

        {error && <p className="text-sm text-destructive-text mb-2">{error}</p>}
        <div className="flex justify-end gap-3 mt-4">
          <button type="button" onClick={onClose} className="px-4 py-2 text-text-muted hover:text-text transition-colors">
            Abbrechen
          </button>
          <button
            type="submit"
            disabled={!name.trim() || name.trim() === item.name || saving}
            className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary-muted transition-colors disabled:opacity-50">

            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Umbenennen'}
          </button>
        </div>
      </form>
    </div>);

}
