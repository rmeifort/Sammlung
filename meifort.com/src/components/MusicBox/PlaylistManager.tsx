import { useState, useEffect, useRef } from 'react';
import ReactCrop, { type Crop, centerCrop, makeAspectCrop } from 'react-image-crop';
import 'react-image-crop/dist/ReactCrop.css';
import { Plus, X, Music, MoreVertical, Trash2, Play, Pause, ChevronRight, ImageIcon, ImageOff, Loader2, Save, Disc3 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useMusic } from '@/contexts/MusicContext';
import type { MusicPlaylist, MusicTrack } from './types';

interface PlaylistManagerProps {
  userId: string;
  tracks: MusicTrack[];
  onPlayPlaylist: (tracks: MusicTrack[]) => void;
}

export default function PlaylistManager({ userId, tracks, onPlayPlaylist }: PlaylistManagerProps) {
  const { playlists, createPlaylist, deletePlaylist, refreshPlaylists, playTrack, setTrackList, currentTrack, isPlaying } = useMusic();

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [selectedPlaylist, setSelectedPlaylist] = useState<MusicPlaylist | null>(null);
  const [playlistTracks, setPlaylistTracks] = useState<MusicTrack[]>([]);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [newPlaylistDesc, setNewPlaylistDesc] = useState('');
  const [loading, setLoading] = useState(false);
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);

  // Cover-Upload (Zuschnitt wie bei Album-Covern)
  const coverInputRef = useRef<HTMLInputElement>(null);
  const cropImageRef = useRef<HTMLImageElement>(null);
  const [coverPlaylistId, setCoverPlaylistId] = useState<string | null>(null);
  const [cropImageSrc, setCropImageSrc] = useState<string | null>(null);
  const [crop, setCrop] = useState<Crop>();
  const [completedCrop, setCompletedCrop] = useState<Crop | null>(null);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [coverError, setCoverError] = useState<string | null>(null);

  // Aktuelle Daten der geöffneten Playlist (z. B. neues Cover nach Upload)
  const currentPlaylist = selectedPlaylist ?
  playlists.find((p) => p.id === selectedPlaylist.id) ?? selectedPlaylist :
  null;

  // Load playlist tracks when selected
  useEffect(() => {
    if (!selectedPlaylist || !supabase) return;

    const loadPlaylistTracks = async () => {
      setLoading(true);
      const { data } = await supabase.
      from('music_playlist_tracks').
      select('track_id, sort_order').
      eq('playlist_id', selectedPlaylist.id).
      order('sort_order');

      if (data) {
        const trackIds = data.map((pt) => pt.track_id);
        const matchedTracks = tracks.filter((t) => trackIds.includes(t.id));
        // Sort by playlist order
        const sortedTracks = trackIds.
        map((id) => matchedTracks.find((t) => t.id === id)).
        filter((t): t is MusicTrack => t !== undefined);
        setPlaylistTracks(sortedTracks);
      }
      setLoading(false);
    };

    loadPlaylistTracks();
  }, [selectedPlaylist, tracks]);

  const handleCreatePlaylist = async () => {
    if (!newPlaylistName.trim()) return;

    setLoading(true);
    const playlist = await createPlaylist(newPlaylistName.trim(), newPlaylistDesc.trim() || undefined);
    if (playlist) {
      setNewPlaylistName('');
      setNewPlaylistDesc('');
      setShowCreateModal(false);
    }
    setLoading(false);
  };

  const handleDeletePlaylist = async (playlistId: string) => {
    if (!confirm('Playlist wirklich löschen?')) return;
    await deletePlaylist(playlistId);
    if (selectedPlaylist?.id === playlistId) {
      setSelectedPlaylist(null);
    }
    setMenuOpenId(null);
  };

  const triggerCoverUpload = (playlistId: string) => {
    setCoverPlaylistId(playlistId);
    setCoverError(null);
    setMenuOpenId(null);
    coverInputRef.current?.click();
  };

  const handleCoverSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (coverInputRef.current) coverInputRef.current.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setCoverError('Bitte wählen Sie eine Bilddatei aus.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setCropImageSrc(reader.result as string);
    reader.readAsDataURL(file);
  };

  const onCropImageLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const { width, height } = e.currentTarget;
    setCrop(centerCrop(makeAspectCrop({ unit: '%', width: 80 }, 1, width, height), width, height));
  };

  const closeCropModal = () => {
    setCropImageSrc(null);
    setCrop(undefined);
    setCompletedCrop(null);
    setCoverPlaylistId(null);
  };

  const getCroppedImage = (): Promise<Blob | null> =>
  new Promise((resolve) => {
    const image = cropImageRef.current;
    if (!image || !completedCrop) return resolve(null);
    const scaleX = image.naturalWidth / image.width;
    const scaleY = image.naturalHeight / image.height;
    const sx = completedCrop.x * scaleX;
    const sy = completedCrop.y * scaleY;
    const sw = completedCrop.width * scaleX;
    const sh = completedCrop.height * scaleY;
    const size = Math.round(Math.min(sw, sh, 500));
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return resolve(null);
    ctx.drawImage(image, sx, sy, sw, sh, 0, 0, size, size);
    canvas.toBlob((blob) => resolve(blob), 'image/jpeg', 0.9);
  });

  const handleCoverUpload = async () => {
    if (!supabase || !coverPlaylistId) return;
    const playlist = playlists.find((p) => p.id === coverPlaylistId);
    if (!playlist) return;

    setUploadingCover(true);
    setCoverError(null);
    try {
      const blob = await getCroppedImage();
      if (!blob) throw new Error('Zuschnitt fehlgeschlagen');

      const path = `playlist-covers/${userId}/${playlist.id}_${Date.now()}.jpg`;
      const { error: uploadError } = await supabase.storage.
      from('music').
      upload(path, blob, { contentType: 'image/jpeg' });
      if (uploadError) throw uploadError;

      const { error: updateError } = await supabase.
      from('music_playlists').
      update({ cover_image_path: path, updated_at: new Date().toISOString() }).
      eq('id', playlist.id);
      if (updateError) {
        await supabase.storage.from('music').remove([path]);
        throw updateError;
      }

      if (playlist.cover_image_path) {
        await supabase.storage.from('music').remove([playlist.cover_image_path]);
      }
      await refreshPlaylists();
      closeCropModal();
    } catch (err) {
      console.error('Playlist-Cover-Upload fehlgeschlagen:', err);
      setCoverError('Fehler beim Hochladen des Covers.');
    } finally {
      setUploadingCover(false);
    }
  };

  const handleRemoveCover = async (playlistId: string) => {
    if (!supabase) return;
    const playlist = playlists.find((p) => p.id === playlistId);
    setMenuOpenId(null);
    if (!playlist?.cover_image_path) return;

    await supabase.
    from('music_playlists').
    update({ cover_image_path: null, updated_at: new Date().toISOString() }).
    eq('id', playlistId);
    await supabase.storage.from('music').remove([playlist.cover_image_path]);
    await refreshPlaylists();
  };

  // Verstecktes Datei-Feld, Fehlermeldung und Zuschnitt-Dialog (in beiden Ansichten)
  const coverUi =
  <>
      <input
      ref={coverInputRef}
      type="file"
      accept="image/*"
      onChange={handleCoverSelect}
      className="hidden" />

      {coverError &&
    <div className="mb-4 p-3 rounded-lg text-sm bg-red-500/10 border border-red-500/30 text-red-500">
          {coverError}
        </div>
    }

      {cropImageSrc &&
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="bg-surface rounded-2xl shadow-2xl max-w-lg w-full max-h-[90vh] overflow-hidden">
            <div className="flex items-center justify-between p-4 border-b border-border">
              <h3 className="text-lg font-semibold text-text">Playlist-Cover zuschneiden</h3>
              <button
            onClick={closeCropModal}
            className="p-2 text-text-muted hover:text-text hover:bg-muted rounded-lg transition-colors">

                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 flex justify-center bg-muted/30">
              <ReactCrop
            crop={crop}
            onChange={(_, percentCrop) => setCrop(percentCrop)}
            onComplete={(c) => setCompletedCrop(c)}
            aspect={1}
            className="max-h-[50vh]">

                <img
              ref={cropImageRef}
              src={cropImageSrc}
              alt="Zuschnitt-Vorschau"
              onLoad={onCropImageLoad}
              className="max-h-[50vh] object-contain" />

              </ReactCrop>
            </div>

            <div className="flex justify-end gap-3 p-4 border-t border-border">
              <button
            onClick={closeCropModal}
            className="px-4 py-2 text-text-muted hover:text-text transition-colors">

                Abbrechen
              </button>
              <button
            onClick={handleCoverUpload}
            disabled={!completedCrop || uploadingCover}
            className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-50">

                {uploadingCover ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                Cover speichern
              </button>
            </div>
          </div>
        </div>
    }
    </>;

  const handlePlayPlaylist = () => {
    if (playlistTracks.length > 0) {
      onPlayPlaylist(playlistTracks);
    }
  };

  /** Einzelnen Titel abspielen – die Playlist wird zur Warteschlange (weiter mit dem nächsten Titel) */
  const handlePlayTrack = (track: MusicTrack) => {
    if (currentTrack?.id !== track.id) setTrackList(playlistTracks);
    playTrack(track);
  };

  const removeTrackFromPlaylist = async (trackId: string) => {
    if (!supabase || !selectedPlaylist) return;

    await supabase.
    from('music_playlist_tracks').
    delete().
    eq('playlist_id', selectedPlaylist.id).
    eq('track_id', trackId);

    setPlaylistTracks((prev) => prev.filter((t) => t.id !== trackId));
    refreshPlaylists();
  };

  // Playlist detail view
  if (selectedPlaylist && currentPlaylist) {
    return (
      <div data-ev-id="ev_52ad1822bd" className="p-4">
        {coverUi}
        {/* Header */}
        <div data-ev-id="ev_6fecec600a" className="flex items-start gap-4 mb-6">
          <button data-ev-id="ev_3342906c6a"
          onClick={() => setSelectedPlaylist(null)}
          title="Zurück zu Playlists"
          className="p-2 rounded-full hover:bg-muted transition-colors">

            <ChevronRight className="w-5 h-5 rotate-180" />
          </button>

          <button
          onClick={() => triggerCoverUpload(currentPlaylist.id)}
          title="Cover ändern"
          className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-xl overflow-hidden bg-muted shrink-0 border border-border group/cover">

            {currentPlaylist.coverUrl ?
            <img src={currentPlaylist.coverUrl} alt={currentPlaylist.name} className="w-full h-full object-cover" /> :

            <div className="w-full h-full bg-gradient-to-br from-primary/20 to-primary/5 flex items-center justify-center">
                <Music className="w-10 h-10 text-primary/50" />
              </div>
            }
            <div className="absolute inset-0 bg-black/50 flex items-center justify-center opacity-0 group-hover/cover:opacity-100 transition-opacity">
              <ImageIcon className="w-5 h-5 text-white" />
            </div>
          </button>
          
          <div data-ev-id="ev_209959eb20" className="min-w-0">
            <h2 data-ev-id="ev_53f5ef0b8d" className="text-xl font-semibold text-text truncate">{currentPlaylist.name}</h2>
            <p data-ev-id="ev_1d34c843d6" className="text-sm text-text-muted">
              {playlistTracks.length} Titel
            </p>
            {currentPlaylist.description &&
            <p data-ev-id="ev_5090073376" className="text-sm text-text-muted mt-2 whitespace-pre-line">{currentPlaylist.description}</p>
            }
            {playlistTracks.length > 0 &&
            <button data-ev-id="ev_dde3434109"
            onClick={handlePlayPlaylist}
            className="mt-3 flex items-center gap-2 px-4 py-1.5 bg-primary text-primary-foreground rounded-full text-sm hover:bg-primary-muted transition-colors">

                <Play className="w-4 h-4" /> Playlist abspielen
              </button>
            }
          </div>
        </div>
        
        {/* Track list */}
        {loading ?
        <div data-ev-id="ev_64aca84083" className="flex items-center justify-center py-12">
            <div data-ev-id="ev_310f6514ed" className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          </div> :
        playlistTracks.length === 0 ?
        <div data-ev-id="ev_79e39879d2" className="text-center py-12 text-text-muted">
            <Music className="w-12 h-12 mx-auto mb-3 opacity-50" />
            <p data-ev-id="ev_49ece9963f">Keine Titel in dieser Playlist</p>
            <p data-ev-id="ev_a08f9017e7" className="text-sm mt-1">Füge Titel über das Menü hinzu</p>
          </div> :

        <div data-ev-id="ev_fc6346a3bf" className="flex flex-col gap-1">
            {playlistTracks.map((track, index) =>
          <div data-ev-id="ev_09ead8fe9f"
          key={track.id}
          role="button"
          tabIndex={0}
          onClick={() => handlePlayTrack(track)}
          onKeyDown={(e) => {if (e.key === 'Enter' || e.key === ' ') {e.preventDefault();handlePlayTrack(track);}}}
          title={currentTrack?.id === track.id && isPlaying ? 'Pausieren' : 'Abspielen'}
          className={`flex items-center gap-2.5 p-2.5 rounded-lg cursor-pointer transition-all group ${
          currentTrack?.id === track.id ? 'bg-primary/10 border border-primary/20' : 'hover:bg-muted/60'}`
          }>

                <span data-ev-id="ev_939ed71914" className="w-6 text-center text-sm text-text-muted">
                  {index + 1}
                </span>

                <div className="relative">
                  {track.coverUrl ?
              <img data-ev-id="ev_18ba95fd21"
              src={track.coverUrl}
              alt={track.title}
              className="w-12 h-12 rounded-lg object-cover" /> :

              <div data-ev-id="ev_15ae11f628"
              className="w-12 h-12 rounded-lg flex items-center justify-center"
              style={{ background: `linear-gradient(135deg, hsl(${track.title.charCodeAt(0) * 7 % 360}, 70%, 60%), hsl(${(track.title.charCodeAt(0) * 7 + 40) % 360}, 70%, 45%))` }}>

                      <Disc3 className={`w-6 h-6 text-white/90 ${currentTrack?.id === track.id && isPlaying ? 'animate-spin' : ''}`} style={{ animationDuration: '3s' }} />
                    </div>
              }
                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity rounded-lg flex items-center justify-center">
                    {currentTrack?.id === track.id && isPlaying ? <Pause className="w-5 h-5 text-white" /> : <Play className="w-5 h-5 text-white" />}
                  </div>
                </div>
                
                <div data-ev-id="ev_ecb89debbf" className="flex-1 min-w-0">
                  <p data-ev-id="ev_27417c3098" className={`font-medium truncate ${currentTrack?.id === track.id ? 'text-primary' : ''}`}>{track.title}</p>
                  <p data-ev-id="ev_90301c72f3" className="text-sm text-text-muted truncate">
                    {track.artist || 'Unbekannt'}
                  </p>
                </div>
                
                <button data-ev-id="ev_5f8203468a"
            onClick={(e) => {e.stopPropagation();removeTrackFromPlaylist(track.id);}}
            title="Aus Playlist entfernen"
            className="p-2 rounded-full opacity-100 sm:opacity-0 sm:group-hover:opacity-100 hover:bg-red-500/10 text-text-muted hover:text-red-500 transition-all">

                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
          )}
          </div>
        }
      </div>);

  }

  // Playlist list view
  return (
    <div data-ev-id="ev_30c6d126ae" className="p-4">
      {coverUi}
      <div data-ev-id="ev_2763cb3a9c" className="flex items-center justify-between mb-4">
        <h2 data-ev-id="ev_7dfc5394f1" className="text-lg font-bold">Meine Playlists</h2>
        <button data-ev-id="ev_c932a593e0"
        onClick={() => setShowCreateModal(true)}
        className="p-2 rounded-full bg-primary text-primary-foreground hover:bg-primary/90 transition-colors">

          <Plus className="w-5 h-5" />
        </button>
      </div>
      
      {playlists.length === 0 ?
      <div data-ev-id="ev_7ff33c3218" className="text-center py-12 text-text-muted">
          <Music className="w-12 h-12 mx-auto mb-3 opacity-50" />
          <p data-ev-id="ev_75770c947b">Noch keine Playlists</p>
          <button data-ev-id="ev_91a3080281"
        onClick={() => setShowCreateModal(true)}
        className="mt-3 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors">

            Playlist erstellen
          </button>
        </div> :

      <div data-ev-id="ev_b89d6e049d" className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {playlists.map((playlist) =>
        <div data-ev-id="ev_248af032b8"
        key={playlist.id}
        className="relative group">

              <div data-ev-id="ev_34c338b49e"
          onClick={() => setSelectedPlaylist(playlist)}
          className="bg-muted rounded-xl overflow-hidden cursor-pointer hover:bg-muted/80 transition-colors">

                {playlist.coverUrl ?
            <img data-ev-id="ev_1e70f688b8"
            src={playlist.coverUrl}
            alt={playlist.name}
            className="w-full aspect-square object-cover" /> :


            <div data-ev-id="ev_2d7da74eb8" className="w-full aspect-square bg-gradient-to-br from-primary/20 to-primary/5 flex items-center justify-center">
                    <Music className="w-12 h-12 text-primary/50" />
                  </div>
            }
                <div data-ev-id="ev_5dd8ef454c" className="p-3">
                  <p data-ev-id="ev_20ccf706ee" className="font-medium truncate">{playlist.name}</p>
                  <p data-ev-id="ev_86026f2720" className="text-sm text-text-muted">
                    {playlist.trackCount || 0} Titel
                  </p>
                </div>
              </div>
              
              {/* Menu button */}
              <div data-ev-id="ev_72da97bce2" className="absolute top-2 right-2">
                <button data-ev-id="ev_f3057f9599"
            onClick={(e) => {
              e.stopPropagation();
              setMenuOpenId(menuOpenId === playlist.id ? null : playlist.id);
            }}
            className="p-2 rounded-full bg-black/50 text-white opacity-0 group-hover:opacity-100 transition-opacity">

                  <MoreVertical className="w-4 h-4" />
                </button>
                
                {menuOpenId === playlist.id &&
            <div data-ev-id="ev_8ee02379e6" className="absolute right-0 top-10 w-44 bg-surface border border-border rounded-lg shadow-xl overflow-hidden z-10">
                    <button
              onClick={() => triggerCoverUpload(playlist.id)}
              className="w-full px-4 py-3 text-left text-sm text-text hover:bg-muted transition-colors flex items-center gap-2">

                      <ImageIcon className="w-4 h-4" />
                      Cover ändern
                    </button>
                    {playlist.cover_image_path &&
              <button
                onClick={() => handleRemoveCover(playlist.id)}
                className="w-full px-4 py-3 text-left text-sm text-text hover:bg-muted transition-colors flex items-center gap-2">

                        <ImageOff className="w-4 h-4" />
                        Cover entfernen
                      </button>
              }
                    <button data-ev-id="ev_35cd993378"
              onClick={() => handleDeletePlaylist(playlist.id)}
              className="w-full px-4 py-3 text-left text-sm text-red-500 hover:bg-muted transition-colors flex items-center gap-2">

                      <Trash2 className="w-4 h-4" />
                      Löschen
                    </button>
                  </div>
            }
              </div>
            </div>
        )}
        </div>
      }
      
      {/* Create modal */}
      {showCreateModal &&
      <div data-ev-id="ev_7c0339e7b2" className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div data-ev-id="ev_bc650a85ca" className="bg-surface rounded-xl w-full max-w-md shadow-xl">
            <div data-ev-id="ev_55d0bbe58f" className="flex items-center justify-between p-4 border-b border-border">
              <h3 data-ev-id="ev_bc92d6fc73" className="text-lg font-bold">Neue Playlist</h3>
              <button data-ev-id="ev_18e633b013"
            onClick={() => setShowCreateModal(false)}
            className="p-2 rounded-full hover:bg-muted transition-colors">

                <X className="w-5 h-5" />
              </button>
            </div>
            
            <div data-ev-id="ev_75e5f3070e" className="p-4 flex flex-col gap-4">
              <div data-ev-id="ev_077d2b9ceb">
                <label data-ev-id="ev_f14e974420" className="block text-sm font-medium mb-1">Name</label>
                <input data-ev-id="ev_e79079286b"
              type="text"
              value={newPlaylistName}
              onChange={(e) => setNewPlaylistName(e.target.value)}
              placeholder="Meine Playlist"
              className="w-full px-4 py-2 bg-muted rounded-lg border border-border focus:border-primary focus:outline-none"
              autoFocus />

              </div>
              
              <div data-ev-id="ev_c9b4e5bfc6">
                <label data-ev-id="ev_87ff6b43f5" className="block text-sm font-medium mb-1">Beschreibung (optional)</label>
                <textarea data-ev-id="ev_9d3078a750"
              value={newPlaylistDesc}
              onChange={(e) => setNewPlaylistDesc(e.target.value)}
              placeholder="Beschreibe deine Playlist..."
              className="w-full px-4 py-2 bg-muted rounded-lg border border-border focus:border-primary focus:outline-none resize-none"
              rows={3} />

              </div>
              
              <button data-ev-id="ev_ca83b8b34a"
            onClick={handleCreatePlaylist}
            disabled={!newPlaylistName.trim() || loading}
            className="w-full py-3 bg-primary text-primary-foreground rounded-lg font-medium hover:bg-primary/90 transition-colors disabled:opacity-50">

                {loading ? 'Erstelle...' : 'Erstellen'}
              </button>
            </div>
          </div>
        </div>
      }
      
      {/* Click outside to close menu */}
      {menuOpenId &&
      <div data-ev-id="ev_4c44b313a0"
      className="fixed inset-0 z-[5]"
      onClick={() => setMenuOpenId(null)} />

      }
    </div>);

}