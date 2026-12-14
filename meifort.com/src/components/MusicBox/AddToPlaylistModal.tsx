import { useState } from 'react';
import { X, Plus, Music, Check } from 'lucide-react';
import { useMusic } from '@/contexts/MusicContext';
import type { MusicTrack } from './types';

interface AddToPlaylistModalProps {
  track: MusicTrack | null;
  onClose: () => void;
}

export default function AddToPlaylistModal({ track, onClose }: AddToPlaylistModalProps) {
  const { playlists, addToPlaylist, createPlaylist } = useMusic();
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [adding, setAdding] = useState<string | null>(null);
  const [added, setAdded] = useState<Set<string>>(new Set());

  if (!track) return null;

  const handleAddToPlaylist = async (playlistId: string) => {
    if (added.has(playlistId)) return;

    setAdding(playlistId);
    await addToPlaylist(playlistId, track.id);
    setAdded((prev) => new Set([...prev, playlistId]));
    setAdding(null);
  };

  const handleCreateAndAdd = async () => {
    if (!newName.trim()) return;

    setAdding('new');
    const playlist = await createPlaylist(newName.trim());
    if (playlist) {
      await addToPlaylist(playlist.id, track.id);
      setAdded((prev) => new Set([...prev, playlist.id]));
    }
    setNewName('');
    setShowCreate(false);
    setAdding(null);
  };

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-surface rounded-xl w-full max-w-md shadow-xl max-h-[80vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-border">
          <h3 className="text-lg font-bold">Zu Playlist hinzufügen</h3>
          <button
          onClick={onClose}
          className="p-2 rounded-full hover:bg-muted transition-colors">

            <X className="w-5 h-5" />
          </button>
        </div>
        
        {/* Track preview */}
        <div className="p-4 border-b border-border flex items-center gap-3">
          {track.coverUrl ?
          <img
          src={track.coverUrl}
          alt={track.title}
          className="w-12 h-12 rounded-lg object-cover" /> :


          <div className="w-12 h-12 rounded-lg bg-muted flex items-center justify-center">
              <Music className="w-5 h-5 text-text-muted" />
            </div>
          }
          <div className="min-w-0">
            <p className="font-medium truncate">{track.title}</p>
            <p className="text-sm text-text-muted truncate">
              {track.artist || 'Unbekannt'}
            </p>
          </div>
        </div>
        
        {/* Playlist list */}
        <div className="flex-1 overflow-y-auto p-2">
          {/* Create new */}
          {showCreate ?
          <div className="p-3 bg-muted rounded-lg mb-2">
              <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Playlist-Name"
            className="w-full px-3 py-2 bg-surface rounded-lg border border-border focus:border-primary focus:outline-none mb-2"
            autoFocus />

              <div className="flex gap-2">
                <button
              onClick={handleCreateAndAdd}
              disabled={!newName.trim() || adding === 'new'}
              className="flex-1 py-2 bg-primary text-primary-foreground rounded-lg font-medium hover:bg-primary/90 transition-colors disabled:opacity-50 text-sm">

                  {adding === 'new' ? 'Erstelle...' : 'Erstellen & Hinzufügen'}
                </button>
                <button
              onClick={() => setShowCreate(false)}
              className="px-4 py-2 bg-surface rounded-lg hover:bg-muted-foreground/10 transition-colors text-sm">

                  Abbrechen
                </button>
              </div>
            </div> :

          <button
          onClick={() => setShowCreate(true)}
          className="w-full p-3 rounded-lg hover:bg-muted transition-colors flex items-center gap-3 mb-2">

              <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                <Plus className="w-5 h-5 text-primary" />
              </div>
              <span className="font-medium">Neue Playlist erstellen</span>
            </button>
          }
          
          {/* Existing playlists */}
          {playlists.map((playlist) =>
          <button
          key={playlist.id}
          onClick={() => handleAddToPlaylist(playlist.id)}
          disabled={adding === playlist.id || added.has(playlist.id)}
          className="w-full p-3 rounded-lg hover:bg-muted transition-colors flex items-center gap-3 disabled:opacity-50">

              {playlist.coverUrl ?
            <img
            src={playlist.coverUrl}
            alt={playlist.name}
            className="w-10 h-10 rounded-lg object-cover" /> :


            <div className="w-10 h-10 rounded-lg bg-muted flex items-center justify-center">
                  <Music className="w-4 h-4 text-text-muted" />
                </div>
            }
              <div className="flex-1 min-w-0 text-left">
                <p className="font-medium truncate">{playlist.name}</p>
                <p className="text-sm text-text-muted">
                  {playlist.trackCount || 0} Titel
                </p>
              </div>
              {adding === playlist.id ?
            <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" /> :
            added.has(playlist.id) ?
            <Check className="w-5 h-5 text-green-500" /> :
            null}
            </button>
          )}
          
          {playlists.length === 0 && !showCreate &&
          <p className="text-center text-text-muted py-4">
              Keine Playlists vorhanden
            </p>
          }
        </div>
      </div>
    </div>);

}