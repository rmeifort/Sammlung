import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Copy, Folder, FolderInput, Home, Loader2, X } from 'lucide-react';
import { isSelfOrDescendant, type FolderRow, type ItemRef } from './fileboxOps';

interface FolderPickerDialogProps {
  mode: 'move' | 'copy';
  items: ItemRef[];
  folders: FolderRow[];
  currentFolderId: string | null;
  onClose: () => void;
  onConfirm: (targetFolderId: string | null) => Promise<void>;
}

export default function FolderPickerDialog({
  mode,
  items,
  folders,
  currentFolderId,
  onClose,
  onConfirm
}: FolderPickerDialogProps) {
  const [target, setTarget] = useState<string | null>(currentFolderId);
  const [expanded, setExpanded] = useState<Set<string>>(() => {
    // Pfad zum aktuellen Ordner aufklappen
    const open = new Set<string>();
    let id = currentFolderId;
    while (id) {
      open.add(id);
      id = folders.find((f) => f.id === id)?.parent_id ?? null;
    }
    return open;
  });
  const [working, setWorking] = useState(false);

  const movingFolderIds = useMemo(
    () => items.filter((i) => i.type === 'folder').map((i) => i.id),
    [items]
  );

  /** Ziel ungültig, wenn ein zu verschiebender Ordner es selbst ist oder es enthält */
  const isBlocked = (folderId: string | null) =>
  folderId !== null && movingFolderIds.some((id) => isSelfOrDescendant(id, folderId, folders));

  const children = (parentId: string | null) =>
  folders.filter((f) => f.parent_id === parentId).sort((a, b) => a.name.localeCompare(b.name));

  const toggle = (id: string) =>
  setExpanded((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id);else next.add(id);
    return next;
  });

  const renderNode = (folder: FolderRow, level: number): React.ReactNode => {
    const blocked = isBlocked(folder.id);
    const sub = children(folder.id);
    const isOpen = expanded.has(folder.id);
    return (
      <div key={folder.id}>
        <div className="flex items-center gap-1" style={{ paddingLeft: level * 14 }}>
          <button
            type="button"
            onClick={() => toggle(folder.id)}
            className={`p-0.5 rounded hover:bg-muted ${sub.length === 0 ? 'invisible' : ''}`}>

            {isOpen ? <ChevronDown className="w-3.5 h-3.5 text-text-muted" /> : <ChevronRight className="w-3.5 h-3.5 text-text-muted" />}
          </button>
          <button
            type="button"
            disabled={blocked}
            onClick={() => setTarget(folder.id)}
            onDoubleClick={() => toggle(folder.id)}
            className={`flex-1 flex items-center gap-2 px-2 py-1.5 rounded-lg text-sm text-left truncate transition-colors ${
            target === folder.id ? 'bg-primary/15 text-primary font-medium' : 'text-text hover:bg-muted'} ${
            blocked ? 'opacity-40 cursor-not-allowed' : ''}`}>

            <Folder className="w-4 h-4 shrink-0 text-primary/70" />
            <span className="truncate">{folder.name}</span>
          </button>
        </div>
        {isOpen && sub.map((c) => renderNode(c, level + 1))}
      </div>);

  };

  const handleConfirm = async () => {
    setWorking(true);
    try {
      await onConfirm(target);
    } finally {
      setWorking(false);
    }
  };

  const label = items.length === 1 ? `"${items[0].name}"` : `${items.length} Elemente`;
  const unchanged = mode === 'move' && target === currentFolderId;

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-surface border border-border rounded-2xl w-full max-w-md max-h-[80vh] flex flex-col">

        <div className="flex items-center justify-between p-4 border-b border-border">
          <h3 className="text-lg font-semibold text-text flex items-center gap-2 min-w-0">
            {mode === 'move' ? <FolderInput className="w-5 h-5 text-primary shrink-0" /> : <Copy className="w-5 h-5 text-primary shrink-0" />}
            <span className="truncate">{label} {mode === 'move' ? 'verschieben' : 'kopieren'}</span>
          </h3>
          <button onClick={onClose} className="p-1 hover:bg-muted rounded-lg">
            <X className="w-5 h-5 text-text-muted" />
          </button>
        </div>

        <div className="p-3 overflow-y-auto flex-1 min-h-48">
          <p className="text-xs text-text-muted mb-2 px-1">Zielordner wählen:</p>
          <button
            type="button"
            onClick={() => setTarget(null)}
            className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-sm transition-colors ${
            target === null ? 'bg-primary/15 text-primary font-medium' : 'text-text hover:bg-muted'}`}>

            <Home className="w-4 h-4" />
            Meine Dateien
          </button>
          <div className="mt-1">{children(null).map((f) => renderNode(f, 0))}</div>
        </div>

        <div className="flex justify-end gap-3 p-4 border-t border-border">
          <button onClick={onClose} className="px-4 py-2 text-text-muted hover:text-text transition-colors">
            Abbrechen
          </button>
          <button
            onClick={handleConfirm}
            disabled={working || unchanged || isBlocked(target)}
            className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary-muted transition-colors disabled:opacity-50">

            {working && <Loader2 className="w-4 h-4 animate-spin" />}
            {mode === 'move' ? 'Hierher verschieben' : 'Hierher kopieren'}
          </button>
        </div>
      </div>
    </div>);

}
