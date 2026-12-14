import { useState } from 'react';
import { Loader2, Save, X, GripVertical, ArrowLeft, ArrowRight } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';

interface SortablePhoto {
  id: string;
  title: string | null;
  file_name: string;
  url: string;
  thumb_url?: string;
}

interface PhotoSortViewProps {
  photos: SortablePhoto[];
  onCancel: () => void;
  onSaved: () => void;
}

/** Reihenfolge der Fotos per Drag & Drop (oder Pfeiltasten-Buttons) festlegen */
export default function PhotoSortView({ photos, onCancel, onSaved }: PhotoSortViewProps) {
  const [order, setOrder] = useState<SortablePhoto[]>(photos);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const move = (from: number, to: number) => {
    if (to < 0 || to >= order.length || from === to) return;
    setOrder((prev) => {
      const next = [...prev];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      return next;
    });
  };

  const handleDrop = (targetId: string) => {
    if (!draggedId) return;
    move(order.findIndex((p) => p.id === draggedId), order.findIndex((p) => p.id === targetId));
    setDraggedId(null);
    setOverId(null);
  };

  const handleSave = async () => {
    if (!supabase) return;
    setSaving(true);
    setError(null);
    try {
      const results = await Promise.all(
        order.map((photo, index) =>
        supabase!.from('photos').update({ sort_order: index }).eq('id', photo.id)
        )
      );
      const failed = results.find((r) => r.error);
      if (failed?.error) throw failed.error;
      onSaved();
    } catch (err) {
      console.error('Reihenfolge speichern fehlgeschlagen:', err);
      setError('Die Reihenfolge konnte nicht gespeichert werden.');
      setSaving(false);
    }
  };

  return (
    <div>
      <div className="sticky top-20 z-30 flex flex-wrap items-center gap-3 mb-6 p-4 bg-primary/10 border border-primary/30 rounded-xl backdrop-blur-sm">
        <GripVertical className="w-5 h-5 text-primary" />
        <span className="text-sm text-text">Fotos ziehen, um die Reihenfolge festzulegen</span>
        <div className="flex-1" />
        {error && <span className="text-sm text-red-500">{error}</span>}
        <button
          onClick={onCancel}
          className="flex items-center gap-2 px-3 py-1.5 text-sm text-text hover:bg-muted rounded-lg transition-colors">

          <X className="w-4 h-4" />
          Abbrechen
        </button>
        <button
          onClick={handleSave}
          disabled={saving}
          className="flex items-center gap-2 px-4 py-1.5 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors text-sm font-medium disabled:opacity-50">

          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          Reihenfolge speichern
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
        {order.map((photo, index) =>
        <div
          key={photo.id}
          draggable
          onDragStart={() => setDraggedId(photo.id)}
          onDragOver={(e) => {
            e.preventDefault();
            setOverId(photo.id);
          }}
          onDragLeave={() => setOverId((id) => id === photo.id ? null : id)}
          onDrop={(e) => {
            e.preventDefault();
            handleDrop(photo.id);
          }}
          onDragEnd={() => {
            setDraggedId(null);
            setOverId(null);
          }}
          className={`relative group aspect-square rounded-lg overflow-hidden border-2 cursor-grab active:cursor-grabbing transition-all ${
          overId === photo.id && draggedId !== photo.id ? 'border-primary scale-[1.03]' : 'border-border'} ${
          draggedId === photo.id ? 'opacity-40' : ''}`}>

            <img
            src={photo.thumb_url || photo.url}
            alt={photo.title || photo.file_name}
            className="w-full h-full object-cover pointer-events-none"
            draggable={false} />

            <span className="absolute top-2 left-2 px-2 py-0.5 bg-black/60 text-white text-xs rounded">
              {index + 1}
            </span>
            <div className="absolute bottom-2 left-2 right-2 flex justify-between opacity-0 group-hover:opacity-100 transition-opacity">
              <button
              onClick={() => move(index, index - 1)}
              disabled={index === 0}
              title="Nach vorne"
              className="p-1.5 bg-black/60 text-white rounded disabled:opacity-30">

                <ArrowLeft className="w-4 h-4" />
              </button>
              <button
              onClick={() => move(index, index + 1)}
              disabled={index === order.length - 1}
              title="Nach hinten"
              className="p-1.5 bg-black/60 text-white rounded disabled:opacity-30">

                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>);

}
