import { useState, useEffect } from 'react';
import {
  Music,
  Plus,
  X,
  Loader2,
  GripVertical,
  Check,
  ChevronDown } from
'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import type { MusicAlbum, MusicTrack } from './AlbumManager';

interface TrackAssignmentProps {
  album: MusicAlbum;
  tracks: MusicTrack[];
  onClose: () => void;
  onRefresh: () => void;
}

export default function TrackAssignment({ album, tracks, onClose, onRefresh }: TrackAssignmentProps) {
  const [albumTracks, setAlbumTracks] = useState<MusicTrack[]>([]);
  const [availableTracks, setAvailableTracks] = useState<MusicTrack[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [addingTrackId, setAddingTrackId] = useState<string | null>(null);
  const [removingTrackId, setRemovingTrackId] = useState<string | null>(null);
  const [showAddMenu, setShowAddMenu] = useState(false);
  const [message, setMessage] = useState<{type: 'success' | 'error';text: string;} | null>(null);

  // Drag state
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  useEffect(() => {
    const inAlbum = tracks.
    filter((t) => t.album_id === album.id).
    sort((a, b) => (a.track_number || 0) - (b.track_number || 0));
    const notInAlbum = tracks.filter((t) => t.album_id !== album.id);

    setAlbumTracks(inAlbum);
    setAvailableTracks(notInAlbum);
    setLoading(false);
  }, [tracks, album.id]);

  const handleAddTrack = async (track: MusicTrack) => {
    if (!supabase) return;
    setAddingTrackId(track.id);
    setMessage(null);

    try {
      const nextTrackNumber = albumTracks.length + 1;

      const { error } = await supabase.
      from('music_tracks').
      update({
        album_id: album.id,
        track_number: nextTrackNumber,
        updated_at: new Date().toISOString()
      }).
      eq('id', track.id);

      if (error) throw error;

      setAlbumTracks([...albumTracks, { ...track, album_id: album.id, track_number: nextTrackNumber }]);
      setAvailableTracks(availableTracks.filter((t) => t.id !== track.id));
      setMessage({ type: 'success', text: `"${track.title}" wurde zum Album hinzugefügt.` });
      onRefresh();
    } catch (err) {
      setMessage({ type: 'error', text: 'Fehler beim Hinzufügen des Titels.' });
    } finally {
      setAddingTrackId(null);
      setShowAddMenu(false);
    }
  };

  const handleRemoveTrack = async (track: MusicTrack) => {
    if (!supabase) return;
    setRemovingTrackId(track.id);
    setMessage(null);

    try {
      const { error } = await supabase.
      from('music_tracks').
      update({
        album_id: null,
        track_number: null,
        updated_at: new Date().toISOString()
      }).
      eq('id', track.id);

      if (error) throw error;

      const updatedAlbumTracks = albumTracks.filter((t) => t.id !== track.id);
      setAlbumTracks(updatedAlbumTracks);
      setAvailableTracks([...availableTracks, { ...track, album_id: null, track_number: null }]);

      // Renumber remaining tracks
      for (let i = 0; i < updatedAlbumTracks.length; i++) {
        const t = updatedAlbumTracks[i];
        if (t.track_number !== i + 1) {
          await supabase.
          from('music_tracks').
          update({ track_number: i + 1 }).
          eq('id', t.id);
          updatedAlbumTracks[i] = { ...t, track_number: i + 1 };
        }
      }
      setAlbumTracks([...updatedAlbumTracks]);

      setMessage({ type: 'success', text: `"${track.title}" wurde aus dem Album entfernt.` });
      onRefresh();
    } catch (err) {
      setMessage({ type: 'error', text: 'Fehler beim Entfernen des Titels.' });
    } finally {
      setRemovingTrackId(null);
    }
  };

  // Drag & Drop for reordering
  const handleDragStart = (e: React.DragEvent, trackId: string) => {
    setDraggedId(trackId);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e: React.DragEvent, trackId: string) => {
    e.preventDefault();
    if (draggedId !== trackId) {
      setDragOverId(trackId);
    }
  };

  const handleDragLeave = () => {
    setDragOverId(null);
  };

  const handleDrop = async (e: React.DragEvent, targetTrackId: string) => {
    e.preventDefault();
    setDragOverId(null);

    if (!draggedId || draggedId === targetTrackId || !supabase) {
      setDraggedId(null);
      return;
    }

    const draggedIndex = albumTracks.findIndex((t) => t.id === draggedId);
    const targetIndex = albumTracks.findIndex((t) => t.id === targetTrackId);

    if (draggedIndex === -1 || targetIndex === -1) {
      setDraggedId(null);
      return;
    }

    const newTracks = [...albumTracks];
    const [draggedTrack] = newTracks.splice(draggedIndex, 1);
    newTracks.splice(targetIndex, 0, draggedTrack);

    const updatedTracks = newTracks.map((track, index) => ({
      ...track,
      track_number: index + 1
    }));

    setAlbumTracks(updatedTracks);
    setDraggedId(null);

    setSaving(true);
    try {
      for (const track of updatedTracks) {
        await supabase.
        from('music_tracks').
        update({ track_number: track.track_number }).
        eq('id', track.id);
      }
      onRefresh();
    } catch (err) {
      setMessage({ type: 'error', text: 'Fehler beim Speichern der Reihenfolge.' });
    } finally {
      setSaving(false);
    }
  };

  const handleDragEnd = () => {
    setDraggedId(null);
    setDragOverId(null);
  };

  if (loading) {
    return (
      <div data-ev-id="ev_d21086ad23" className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
        <div data-ev-id="ev_be6fb7b6e4" className="bg-surface rounded-2xl p-8">
          <Loader2 className="w-8 h-8 text-primary animate-spin" />
        </div>
      </div>);

  }

  return (
    <div data-ev-id="ev_fa7516974b" className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div data-ev-id="ev_a5b7db7d4f" className="bg-surface rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div data-ev-id="ev_764ba91740" className="flex items-center justify-between p-4 border-b border-border">
          <div data-ev-id="ev_d4fb5ecb16" className="flex items-center gap-3">
            {album.coverUrl ?
            <img data-ev-id="ev_73dc161cff"
            src={album.coverUrl}
            alt={album.title}
            className="w-10 h-10 rounded-lg object-cover" /> :


            <div data-ev-id="ev_6849b2c582"
            className="w-10 h-10 rounded-lg flex items-center justify-center"
            style={{
              background: `linear-gradient(135deg, hsl(${album.title.charCodeAt(0) * 7 % 360}, 70%, 60%), hsl(${(album.title.charCodeAt(0) * 7 + 40) % 360}, 70%, 45%))`
            }}>

                <Music className="w-5 h-5 text-white/90" />
              </div>
            }
            <div data-ev-id="ev_448f92e6f2">
              <h3 data-ev-id="ev_7016719152" className="text-lg font-semibold text-text">{album.title}</h3>
              <p data-ev-id="ev_a974fce5a1" className="text-sm text-text-muted">Titel verwalten</p>
            </div>
          </div>
          <button data-ev-id="ev_8cd7afc359"
          onClick={onClose}
          className="p-2 text-text-muted hover:text-text hover:bg-muted rounded-lg transition-colors">

            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Message */}
        {message &&
        <div data-ev-id="ev_cc28686a6b"
        className={`mx-4 mt-4 p-3 rounded-lg text-sm ${
        message.type === 'success' ?
        'bg-primary/10 border border-primary/30 text-primary' :
        'bg-destructive/10 border border-destructive/30 text-destructive'}`
        }>

            {message.text}
          </div>
        }

        {/* Content */}
        <div data-ev-id="ev_3f78b145ca" className="flex-1 overflow-y-auto p-4">
          {/* Add Track Button */}
          <div data-ev-id="ev_8b8d259a0a" className="relative mb-4">
            <button data-ev-id="ev_604ee1ac06"
            onClick={() => setShowAddMenu(!showAddMenu)}
            disabled={availableTracks.length === 0}
            className="flex items-center gap-2 px-4 py-2 bg-primary/10 text-primary rounded-lg hover:bg-primary/20 transition-colors disabled:opacity-50 disabled:cursor-not-allowed w-full justify-center">

              <Plus className="w-4 h-4" />
              Titel hinzufügen
              <ChevronDown className={`w-4 h-4 transition-transform ${showAddMenu ? 'rotate-180' : ''}`} />
            </button>

            {/* Dropdown Menu */}
            {showAddMenu && availableTracks.length > 0 &&
            <div data-ev-id="ev_be91c6163a" className="absolute top-full left-0 right-0 mt-2 bg-surface border border-border rounded-xl shadow-xl max-h-64 overflow-y-auto z-10">
                {availableTracks.map((track) =>
              <button data-ev-id="ev_855f03061a"
              key={track.id}
              onClick={() => handleAddTrack(track)}
              disabled={addingTrackId === track.id}
              className="flex items-center gap-3 w-full px-4 py-3 hover:bg-muted/50 transition-colors text-left border-b border-border last:border-b-0 disabled:opacity-50">

                    <div data-ev-id="ev_ed0cac1494"
                className="w-8 h-8 rounded flex items-center justify-center flex-shrink-0"
                style={{
                  background: `linear-gradient(135deg, hsl(${track.title.charCodeAt(0) * 7 % 360}, 70%, 60%), hsl(${(track.title.charCodeAt(0) * 7 + 40) % 360}, 70%, 45%))`
                }}>

                      <Music className="w-4 h-4 text-white/90" />
                    </div>
                    <div data-ev-id="ev_afe6df36bf" className="flex-1 min-w-0">
                      <p data-ev-id="ev_3abf4e0630" className="text-text font-medium truncate">{track.title}</p>
                      {track.artist &&
                  <p data-ev-id="ev_2062a61f24" className="text-text-muted text-sm truncate">{track.artist}</p>
                  }
                    </div>
                    {addingTrackId === track.id ?
                <Loader2 className="w-4 h-4 text-primary animate-spin" /> :

                <Plus className="w-4 h-4 text-primary" />
                }
                  </button>
              )}
              </div>
            }
          </div>

          {/* Album Tracks */}
          <h4 data-ev-id="ev_bfa1e94bd0" className="text-sm font-medium text-text-muted mb-2">
            Titel im Album ({albumTracks.length})
          </h4>

          {albumTracks.length === 0 ?
          <div data-ev-id="ev_e9198551cc" className="bg-muted/30 border border-border rounded-xl p-8 text-center text-text-muted">
              <Music className="w-10 h-10 mx-auto mb-3 opacity-50" />
              <p data-ev-id="ev_83a4ef089a">Noch keine Titel in diesem Album.</p>
              <p data-ev-id="ev_bd9faa11b2" className="text-sm mt-1">Fügen Sie Titel über den Button oben hinzu.</p>
            </div> :

          <div data-ev-id="ev_4e4344cb4c" className="bg-surface border border-border rounded-xl overflow-hidden">
              {albumTracks.map((track) =>
            <div data-ev-id="ev_ed96d5f2d5"
            key={track.id}
            draggable
            onDragStart={(e) => handleDragStart(e, track.id)}
            onDragOver={(e) => handleDragOver(e, track.id)}
            onDragLeave={handleDragLeave}
            onDrop={(e) => handleDrop(e, track.id)}
            onDragEnd={handleDragEnd}
            className={`flex items-center gap-3 px-4 py-3 border-b border-border last:border-b-0 transition-all cursor-grab active:cursor-grabbing ${
            draggedId === track.id ? 'opacity-50' : ''} ${

            dragOverId === track.id ? 'border-t-2 border-t-primary' : ''}`
            }>

                  <GripVertical className="w-4 h-4 text-text-subtle" />
                  <span data-ev-id="ev_54268eadba" className="text-text-muted text-sm w-6 text-center">
                    {track.track_number}
                  </span>
                  {track.coverUrl ?
              <img data-ev-id="ev_6b1bb73f61"
              src={track.coverUrl}
              alt={track.title}
              className="w-10 h-10 rounded object-cover" /> :


              <div data-ev-id="ev_7b0140c36c"
              className="w-10 h-10 rounded flex items-center justify-center"
              style={{
                background: `linear-gradient(135deg, hsl(${track.title.charCodeAt(0) * 7 % 360}, 70%, 60%), hsl(${(track.title.charCodeAt(0) * 7 + 40) % 360}, 70%, 45%))`
              }}>

                      <Music className="w-5 h-5 text-white/90" />
                    </div>
              }
                  <div data-ev-id="ev_052f8e7f8e" className="flex-1 min-w-0">
                    <p data-ev-id="ev_2d7d551a42" className="text-text font-medium truncate">{track.title}</p>
                    {track.artist &&
                <p data-ev-id="ev_c29eb3e507" className="text-text-muted text-sm truncate">{track.artist}</p>
                }
                  </div>
                  <button data-ev-id="ev_7ff0e6e022"
              onClick={() => handleRemoveTrack(track)}
              disabled={removingTrackId === track.id}
              className="p-2 text-text-muted hover:text-destructive hover:bg-destructive/10 rounded-lg transition-colors"
              title="Aus Album entfernen">

                    {removingTrackId === track.id ?
                <Loader2 className="w-4 h-4 animate-spin" /> :

                <X className="w-4 h-4" />
                }
                  </button>
                </div>
            )}
            </div>
          }

          {saving &&
          <div data-ev-id="ev_45543b3109" className="mt-4 flex items-center justify-center gap-2 text-primary text-sm">
              <Loader2 className="w-4 h-4 animate-spin" />
              Speichere Reihenfolge...
            </div>
          }
        </div>

        {/* Footer */}
        <div data-ev-id="ev_d61382dc1f" className="flex justify-end p-4 border-t border-border">
          <button data-ev-id="ev_b00af65f82"
          onClick={onClose}
          className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary-muted transition-colors">

            <Check className="w-4 h-4" />
            Fertig
          </button>
        </div>
      </div>
    </div>);

}