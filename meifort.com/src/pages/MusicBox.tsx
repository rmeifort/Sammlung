import { useState, useEffect, useRef, useCallback } from 'react';
import { Link } from 'react-router';
import { useSectionTracking } from '@/hooks/useSectionTracking';
import ReactCrop, { type Crop, centerCrop, makeAspectCrop } from 'react-image-crop';
import 'react-image-crop/dist/ReactCrop.css';
import {
  Music,
  Play,
  Pause,
  Trash2,
  Edit2,
  Save,
  X,
  Loader2,
  Lock,
  ArrowLeft,
  GripVertical,
  Plus,
  Disc3,
  ImagePlus,
  Check,
  RotateCcw,
  LayoutGrid,
  List,
  Settings2,
  Download,
  Heart,
  ListMusic,
  Clock,
  Search,
  MoreVertical } from
'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useMusic } from '@/contexts/MusicContext';
import { supabase } from '@/integrations/supabase/client';
import AlbumManager, { type MusicAlbum } from '@/components/MusicBox/AlbumManager';
import { UNASSIGNED_ALBUM, type MusicTrack } from '@/components/MusicBox/types';
import PageHeader from '@/components/Site/PageHeader';
import SiteFooter from '@/components/Site/SiteFooter';
import TrackAssignment from '@/components/MusicBox/TrackAssignment';
import PlayerBar from '@/components/MusicBox/PlayerBar';
import MiniPlayer from '@/components/MusicBox/MiniPlayer';
import QueueDrawer from '@/components/MusicBox/QueueDrawer';
import PlaylistManager from '@/components/MusicBox/PlaylistManager';
import PlayHistory from '@/components/MusicBox/PlayHistory';
import FavoritesView from '@/components/MusicBox/FavoritesView';
import AdvancedSearch from '@/components/MusicBox/AdvancedSearch';
import AddToPlaylistModal from '@/components/MusicBox/AddToPlaylistModal';


interface MusicPermission {
  can_listen: boolean;
  can_upload: boolean;
}

type TabType = 'library' | 'playlists' | 'history' | 'favorites' | 'search';

// Define trackable sections for all tabs
const TRACKED_SECTIONS = [
{ id: 'music-header', name: 'Musikbox Kopfbereich' },
{ id: 'music-library', name: 'Musik-Bibliothek' },
{ id: 'music-playlists', name: 'Playlists' },
{ id: 'music-favorites', name: 'Favoriten' },
{ id: 'music-history', name: 'Wiedergabe-Verlauf' },
{ id: 'music-search', name: 'Suche' },
{ id: 'music-access-request', name: 'Musikbox Zugriffsanfrage' }];



export default function MusicBox() {
  // Track which sections users actually read
  useSectionTracking(TRACKED_SECTIONS);

  const { user, isAdmin } = useAuth();
  const music = useMusic();
  const audioRef = useRef<HTMLAudioElement>(null);

  const [tracks, setTracks] = useState<MusicTrack[]>([]);
  const [albums, setAlbums] = useState<MusicAlbum[]>([]);
  const [permission, setPermission] = useState<MusicPermission | null>(null);
  const [loading, setLoading] = useState(true);
  const [hasRequested, setHasRequested] = useState(false);
  const [requestMessage, setRequestMessage] = useState('');
  const [requestType, setRequestType] = useState<'listen' | 'upload'>('listen');
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{type: 'success' | 'error';text: string;} | null>(null);

  // Tab navigation
  const [activeTab, setActiveTab] = useState<TabType>('library');

  // Queue drawer
  const [queueOpen, setQueueOpen] = useState(false);

  // Mini player visibility
  const [showMiniPlayer, setShowMiniPlayer] = useState(false);

  // Add to playlist modal
  const [trackForPlaylist, setTrackForPlaylist] = useState<MusicTrack | null>(null);

  // Upload state
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editArtist, setEditArtist] = useState('');

  // Drag & Drop state
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  // Cover upload state
  const [uploadingCoverId, setUploadingCoverId] = useState<string | null>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);
  const [selectedTrackForCover, setSelectedTrackForCover] = useState<string | null>(null);

  // Crop modal state
  const [cropModalOpen, setCropModalOpen] = useState(false);
  const [cropImageSrc, setCropImageSrc] = useState<string | null>(null);
  const [crop, setCrop] = useState<Crop>();
  const [completedCrop, setCompletedCrop] = useState<Crop | null>(null);
  const cropImageRef = useRef<HTMLImageElement>(null);
  const [originalFile, setOriginalFile] = useState<File | null>(null);

  // Album state
  const [viewMode, setViewMode] = useState<'albums' | 'tracks'>('albums');
  const [selectedAlbum, setSelectedAlbum] = useState<MusicAlbum | null>(null);
  const [showTrackAssignment, setShowTrackAssignment] = useState(false);
  const [albumToManage, setAlbumToManage] = useState<MusicAlbum | null>(null);

  // Track menu
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);

  // Scroll detection for mini player
  useEffect(() => {
    const handleScroll = () => {
      setShowMiniPlayer(window.scrollY > 300 && music.currentTrack !== null);
    };

    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, [music.currentTrack]);

  // Set track list for navigation
  useEffect(() => {
    music.setTrackList(tracks);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tracks]);

  useEffect(() => {
    if (user) {
      fetchPermissions();
      checkExistingRequest();
    } else {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  useEffect(() => {
    if (permission?.can_listen || isAdmin) {
      fetchTracks();
      fetchAlbums();
    }
  }, [permission, isAdmin]);

  const fetchPermissions = async () => {
    if (!supabase || !user) return;

    const { data } = await supabase.
    from('music_permissions').
    select('can_listen, can_upload').
    eq('user_id', user.id).
    maybeSingle();

    setPermission(data || { can_listen: false, can_upload: false });
    setLoading(false);
  };

  const checkExistingRequest = async () => {
    if (!supabase || !user) return;

    const { data } = await supabase.
    from('music_access_requests').
    select('id').
    eq('user_id', user.id).
    eq('status', 'pending').
    limit(1);

    setHasRequested((data?.length ?? 0) > 0);
  };

  const fetchTracks = async () => {
    if (!supabase) return;

    const { data } = await supabase.
    from('music_tracks').
    select('*').
    order('sort_order', { ascending: true });

    if (data) {
      const tracksWithUrls = await Promise.all(
        data.map(async (track) => {
          const { data: urlData } = await supabase.storage.
          from('music').
          createSignedUrl(track.file_path, 3600);

          let coverUrl: string | undefined;
          if (track.cover_image_path) {
            const { data: coverData } = await supabase.storage.
            from('music').
            createSignedUrl(track.cover_image_path, 3600);
            coverUrl = coverData?.signedUrl;
          }

          return { ...track, url: urlData?.signedUrl, coverUrl } as MusicTrack;
        })
      );
      setTracks(tracksWithUrls);
    }
  };

  const fetchAlbums = async () => {
    if (!supabase) return;

    const { data } = await supabase.
    from('music_albums').
    select('*').
    order('sort_order');

    if (data) {
      const albumsWithUrls = await Promise.all(
        data.map(async (album) => {
          let coverUrl: string | undefined;
          if (album.cover_image_path) {
            const { data: coverData } = await supabase.storage.
            from('music').
            createSignedUrl(album.cover_image_path, 3600);
            coverUrl = coverData?.signedUrl;
          }
          return { ...album, coverUrl } as MusicAlbum;
        })
      );
      setAlbums(albumsWithUrls);
    }
  };

  // Open crop modal when file is selected
  const handleCoverSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setMessage({ type: 'error', text: 'Bitte wählen Sie eine Bilddatei aus.' });
      if (coverInputRef.current) coverInputRef.current.value = '';
      return;
    }

    setOriginalFile(file);
    const reader = new FileReader();
    reader.onload = () => {
      setCropImageSrc(reader.result as string);
      setCropModalOpen(true);
    };
    reader.readAsDataURL(file);

    if (coverInputRef.current) coverInputRef.current.value = '';
  };

  const onImageLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const { width, height } = e.currentTarget;
    const cropInit = centerCrop(
      makeAspectCrop({ unit: '%', width: 90 }, 1, width, height),
      width, height
    );
    setCrop(cropInit);
    setCompletedCrop(cropInit);
  };

  const closeCropModal = () => {
    setCropModalOpen(false);
    setCropImageSrc(null);
    setCrop(undefined);
    setCompletedCrop(null);
    setOriginalFile(null);
    setSelectedTrackForCover(null);
  };

  const getCroppedImage = async (image: HTMLImageElement, cropData: Crop): Promise<Blob> => {
    const canvas = document.createElement('canvas');
    const scaleX = image.naturalWidth / image.width;
    const scaleY = image.naturalHeight / image.height;
    const pixelRatio = window.devicePixelRatio || 1;

    canvas.width = cropData.width * scaleX;
    canvas.height = cropData.height * scaleY;

    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('No 2d context');

    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    ctx.imageSmoothingQuality = 'high';

    ctx.drawImage(
      image,
      cropData.x * scaleX,
      cropData.y * scaleY,
      cropData.width * scaleX,
      cropData.height * scaleY,
      0, 0,
      cropData.width * scaleX,
      cropData.height * scaleY
    );

    return new Promise((resolve, reject) => {
      canvas.toBlob(
        (blob) => {if (blob) resolve(blob);else reject(new Error('Canvas to Blob failed'));},
        'image/jpeg', 0.9
      );
    });
  };

  const handleCoverUpload = async () => {
    if (!supabase || !completedCrop || !cropImageRef.current || !selectedTrackForCover) return;

    setUploadingCoverId(selectedTrackForCover);

    try {
      const croppedBlob = await getCroppedImage(cropImageRef.current, completedCrop);
      const track = tracks.find((t) => t.id === selectedTrackForCover);
      if (!track) throw new Error('Track not found');

      const fileName = `covers/${selectedTrackForCover}-${Date.now()}.jpg`;
      const { error: uploadError } = await supabase.storage.
      from('music').
      upload(fileName, croppedBlob, { contentType: 'image/jpeg', upsert: true });

      if (uploadError) throw uploadError;

      if (track.cover_image_path) {
        await supabase.storage.from('music').remove([track.cover_image_path]);
      }

      await supabase.from('music_tracks').update({ cover_image_path: fileName }).eq('id', selectedTrackForCover);

      setMessage({ type: 'success', text: 'Cover erfolgreich hochgeladen!' });
      fetchTracks();
      closeCropModal();
    } catch (err) {
      console.error('Cover upload error:', err);
      setMessage({ type: 'error', text: 'Fehler beim Hochladen des Covers.' });
    } finally {
      setUploadingCoverId(null);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0 || !supabase || !user) return;

    setUploading(true);
    setUploadProgress(0);

    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const fileExt = file.name.split('.').pop();
        const fileName = `${Date.now()}-${Math.random().toString(36).substr(2, 9)}.${fileExt}`;
        const filePath = `tracks/${fileName}`;

        const { error: uploadError } = await supabase.storage.
        from('music').
        upload(filePath, file);

        if (uploadError) throw uploadError;

        const title = file.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' ');

        await supabase.from('music_tracks').insert({
          title,
          file_path: filePath,
          uploaded_by: user.id,
          sort_order: tracks.length + i
        });

        setUploadProgress(Math.round((i + 1) / files.length * 100));
      }

      setMessage({ type: 'success', text: `${files.length} Titel erfolgreich hochgeladen!` });
      fetchTracks();
    } catch (err) {
      console.error('Upload error:', err);
      setMessage({ type: 'error', text: 'Fehler beim Hochladen.' });
    } finally {
      setUploading(false);
      setUploadProgress(0);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handlePlay = (track: MusicTrack) => {
    music.playTrack(track);
  };

  const handleEdit = (track: MusicTrack) => {
    setEditingId(track.id);
    setEditTitle(track.title);
    setEditArtist(track.artist || '');
  };

  const handleSaveEdit = async (trackId: string) => {
    if (!supabase) return;

    await supabase.from('music_tracks').
    update({ title: editTitle, artist: editArtist || null }).
    eq('id', trackId);

    setEditingId(null);
    fetchTracks();
  };

  const handleDelete = async (track: MusicTrack) => {
    if (!supabase || !confirm('Titel wirklich löschen?')) return;

    try {
      await supabase.storage.from('music').remove([track.file_path]);
      if (track.cover_image_path) {
        await supabase.storage.from('music').remove([track.cover_image_path]);
      }
      await supabase.from('music_tracks').delete().eq('id', track.id);

      if (music.currentTrack?.id === track.id) {
        music.playNext();
      }

      fetchTracks();
      setMessage({ type: 'success', text: 'Titel gelöscht.' });
    } catch (err) {
      console.error('Delete error:', err);
      setMessage({ type: 'error', text: 'Fehler beim Löschen.' });
    }
  };

  const handleRequestAccess = async () => {
    if (!supabase || !user) return;

    setSubmitting(true);
    try {
      await supabase.from('music_access_requests').insert({
        user_id: user.id,
        request_type: requestType,
        message: requestMessage || null
      });

      setHasRequested(true);
      setRequestMessage('');
      setMessage({ type: 'success', text: 'Anfrage gesendet!' });
    } catch (err) {
      console.error('Request error:', err);
      setMessage({ type: 'error', text: 'Fehler beim Senden.' });
    } finally {
      setSubmitting(false);
    }
  };

  const formatTime = (seconds: number) => {
    if (!isFinite(seconds)) return '0:00';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const handleDownload = async (track: MusicTrack) => {
    if (!track.url) return;
    try {
      const response = await fetch(track.url);
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${track.title}.mp3`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Download error:', err);
      setMessage({ type: 'error', text: 'Fehler beim Download.' });
    }
  };

  // Drag & Drop handlers
  const handleDragStart = (e: React.DragEvent, trackId: string) => {
    setDraggedId(trackId);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e: React.DragEvent, trackId: string) => {
    e.preventDefault();
    if (draggedId !== trackId) setDragOverId(trackId);
  };

  const handleDragLeave = () => setDragOverId(null);

  const handleDrop = async (e: React.DragEvent, targetTrackId: string) => {
    e.preventDefault();
    setDragOverId(null);

    if (!draggedId || draggedId === targetTrackId || !supabase) {
      setDraggedId(null);
      return;
    }

    const draggedIndex = tracks.findIndex((t) => t.id === draggedId);
    const targetIndex = tracks.findIndex((t) => t.id === targetTrackId);

    if (draggedIndex === -1 || targetIndex === -1) {
      setDraggedId(null);
      return;
    }

    const newTracks = [...tracks];
    const [draggedTrack] = newTracks.splice(draggedIndex, 1);
    newTracks.splice(targetIndex, 0, draggedTrack);

    const updatedTracks = newTracks.map((track, index) => ({ ...track, sort_order: index }));
    setTracks(updatedTracks);
    setDraggedId(null);

    try {
      for (const track of updatedTracks) {
        await supabase.from('music_tracks').update({ sort_order: track.sort_order }).eq('id', track.id);
      }
    } catch (err) {
      console.error('Error saving order:', err);
      fetchTracks();
    }
  };

  const handleDragEnd = () => {
    setDraggedId(null);
    setDragOverId(null);
  };

  const handlePlayAll = (trackList: MusicTrack[]) => {
    if (trackList.length > 0) {
      music.setTrackList(trackList);
      music.playTrack(trackList[0]);
    }
  };

  const scrollToPlayer = () => {
    window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
  };

  const canListen = permission?.can_listen || isAdmin;
  const canUpload = permission?.can_upload || isAdmin;

  // Filter tracks based on selected album
  const filteredTracks = selectedAlbum ?
  selectedAlbum.id === UNASSIGNED_ALBUM.id ?
  tracks.filter((t) => t.album_id === null) :
  tracks.filter((t) => t.album_id === selectedAlbum.id).sort((a, b) => (a.track_number || 0) - (b.track_number || 0)) :
  tracks;

  // Die zuletzt hochgeladenen Titel für die Übersicht
  const recentTracks = [...tracks].
  sort((a, b) => b.created_at.localeCompare(a.created_at)).
  slice(0, 6);

  // Loading state
  if (loading) {
    return (
      <main className="min-h-screen pt-24 pb-16 flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-primary animate-spin" />
      </main>);

  }

  // Not logged in
  if (!user) {
    return (
      <main className="min-h-screen pt-24 pb-16">
        <div className="max-w-2xl mx-auto px-6 text-center pt-8">
          <div className="w-20 h-20 bg-primary/10 rounded-2xl flex items-center justify-center mx-auto mb-6">
            <Music className="w-10 h-10 text-primary" />
          </div>
          <h1 className="font-serif text-3xl font-semibold text-text mb-4">Musikbox</h1>
          <p className="text-text-muted mb-8">Bitte melden Sie sich an, um auf die Musikbox zuzugreifen.</p>
          <Link to="/anmelden" className="inline-flex items-center gap-2 px-6 py-3 bg-primary text-primary-foreground rounded-lg hover:bg-primary-muted transition-colors">
            Jetzt anmelden
          </Link>
        </div>
        <SiteFooter />
      </main>);

  }

  // No access - show request form
  if (!canListen) {
    return (
      <main className="min-h-screen pt-24 pb-16">
        <div className="max-w-2xl mx-auto px-6">
          <div className="text-center pt-8">
            <div className="w-20 h-20 bg-primary/10 rounded-2xl flex items-center justify-center mx-auto mb-6">
              <Lock className="w-10 h-10 text-primary" />
            </div>
            <h1 className="font-serif text-3xl font-semibold text-text mb-4">Musikbox</h1>
            <p className="text-text-muted mb-8">Der Zugriff auf die Musikbox ist beschränkt. Fordern Sie Zugang an.</p>

            {hasRequested ?
            <div className="bg-primary/10 border border-primary/30 rounded-xl p-6">
                <p className="text-primary">Ihre Anfrage wurde gesendet und wird geprüft.</p>
              </div> :

            <div id="music-access-request" className="bg-surface border border-border rounded-xl p-6 max-w-md mx-auto">
                {message &&
              <div className={`mb-4 p-3 rounded-lg text-sm ${message.type === 'success' ? 'bg-primary/10 text-primary' : 'bg-destructive/10 text-destructive-text'}`}>
                    {message.text}
                  </div>
              }

                <div className="flex flex-col gap-4 mb-4">
                  <select
                value={requestType}
                onChange={(e) => setRequestType(e.target.value as 'listen' | 'upload')}
                className="w-full px-4 py-2 bg-muted rounded-lg border border-border focus:border-primary focus:outline-none">

                    <option value="listen">Musik hören</option>
                    <option value="upload">Musik hochladen</option>
                  </select>

                  <textarea
                value={requestMessage}
                onChange={(e) => setRequestMessage(e.target.value)}
                placeholder="Optionale Nachricht..."
                className="w-full px-4 py-2 bg-muted rounded-lg border border-border focus:border-primary focus:outline-none resize-none"
                rows={3} />

                </div>

                <button
              onClick={handleRequestAccess}
              disabled={submitting}
              className="w-full py-3 bg-primary text-primary-foreground rounded-lg hover:bg-primary-muted transition-colors disabled:opacity-50">

                  {submitting ? 'Senden...' : 'Zugang anfragen'}
                </button>
              </div>
            }
          </div>
        </div>
        <SiteFooter />
      </main>);

  }

  // Has access - show music player
  return (
    <main className="min-h-screen pt-24 pb-48">
      <div className="max-w-6xl mx-auto px-6">
        <PageHeader
          id="music-header"
          icon={Music}
          title="Musikbox"
          subtitle={`${tracks.length} Titel · ${albums.length} ${albums.length === 1 ? 'Album' : 'Alben'}`}
          className="mb-6"
          actions={canUpload && activeTab === 'library' &&
          <>
              <input ref={fileInputRef} type="file" accept="audio/*" multiple onChange={handleFileUpload} className="hidden" />
              <input ref={coverInputRef} type="file" accept="image/*" onChange={handleCoverSelect} className="hidden" />
              <button
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="flex items-center gap-2 px-4 py-2 text-sm font-medium bg-primary text-primary-foreground rounded-lg hover:bg-primary-muted transition-colors disabled:opacity-50">
                {uploading ?
              <><Loader2 className="w-4 h-4 animate-spin" />{uploadProgress}%</> :
              <><Plus className="w-4 h-4" />Hochladen</>
              }
              </button>
            </>
          } />

        {/* Reiter (auf dem Handy waagerecht wischbar) und Ansicht */}
        <nav className="mb-6 flex items-center gap-3">
          <div className="flex-1 min-w-0 overflow-x-auto scrollbar-none -mx-1 px-1">
            <div className="inline-flex gap-1 bg-muted/40 rounded-lg p-1">
              {[
              { id: 'library' as const, label: 'Musik', icon: Music },
              { id: 'playlists' as const, label: 'Playlists', icon: ListMusic },
              { id: 'favorites' as const, label: 'Favoriten', icon: Heart },
              { id: 'history' as const, label: 'Verlauf', icon: Clock },
              { id: 'search' as const, label: 'Suche', icon: Search }].
              map((tab) =>
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                aria-pressed={activeTab === tab.id}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium whitespace-nowrap transition-all ${
                activeTab === tab.id ?
                'bg-surface text-primary shadow-sm' :
                'text-text-muted hover:text-text hover:bg-surface/50'}`
                }>
                  <tab.icon className="w-4 h-4" />
                  {tab.label}
                </button>
              )}
            </div>
          </div>

          {activeTab === 'library' &&
          <div className="flex items-center bg-muted/40 rounded-lg p-1 shrink-0">
              <button
              onClick={() => setViewMode('albums')}
              title="Alben"
              aria-pressed={viewMode === 'albums'}
              className={`p-1.5 rounded-md transition-colors ${viewMode === 'albums' ? 'bg-surface text-primary shadow-sm' : 'text-text-muted hover:text-text'}`}>
                <LayoutGrid className="w-4 h-4" />
              </button>
              <button
              onClick={() => {setViewMode('tracks');setSelectedAlbum(null);}}
              title="Alle Titel"
              aria-pressed={viewMode === 'tracks'}
              className={`p-1.5 rounded-md transition-colors ${viewMode === 'tracks' ? 'bg-surface text-primary shadow-sm' : 'text-text-muted hover:text-text'}`}>
                <List className="w-4 h-4" />
              </button>
            </div>
          }
        </nav>

        {/* Message */}
        {message &&
        <div className={`mb-4 p-4 rounded-xl flex items-center justify-between ${message.type === 'success' ? 'bg-primary/10 text-primary' : 'bg-destructive/10 text-destructive-text'}`}>
            <span>{message.text}</span>
            <button onClick={() => setMessage(null)} className="p-1 hover:bg-black/10 rounded"><X className="w-4 h-4" /></button>
          </div>
        }

        {/* Tab Content */}
        {activeTab === 'library' &&
        <div id="music-library">
            {canUpload && selectedAlbum && selectedAlbum.id !== UNASSIGNED_ALBUM.id &&
            <div className="flex justify-end mb-4">
                <button
              onClick={() => {setAlbumToManage(selectedAlbum);setShowTrackAssignment(true);}}
              className="flex items-center gap-2 px-3 py-2 bg-surface border border-border rounded-lg text-text-muted hover:text-text hover:border-primary/30 transition-colors">
                  <Settings2 className="w-4 h-4" />
                  <span className="hidden sm:inline">Titel verwalten</span>
                </button>
              </div>
            }

            {/* Album Manager */}
            {viewMode === 'albums' && !selectedAlbum &&
          <AlbumManager
            userId={user.id}
            isAdmin={isAdmin}
            canUpload={canUpload}
            onAlbumSelect={setSelectedAlbum}
            selectedAlbum={selectedAlbum}
            onRefresh={() => {fetchTracks();fetchAlbums();}} />

          }

            {/* Zuletzt hinzugefügt – füllt die Übersicht auch bei wenigen Alben */}
            {viewMode === 'albums' && !selectedAlbum && recentTracks.length > 0 &&
          <section className="mt-8">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-sm font-semibold text-text flex items-center gap-2">
                    <Clock className="w-4 h-4 text-primary" />
                    Zuletzt hinzugefügt
                  </h2>
                  <button
                onClick={() => {setViewMode('tracks');setSelectedAlbum(null);}}
                className="text-xs text-text-muted hover:text-primary transition-colors">
                    Alle {tracks.length} Titel anzeigen
                  </button>
                </div>
                <div className="grid sm:grid-cols-2 gap-1.5">
                  {recentTracks.map((track) => {
                const isCurrent = music.currentTrack?.id === track.id;
                return (
                  <button
                    key={track.id}
                    onClick={() => handlePlay(track)}
                    className={`group flex items-center gap-3 p-2 rounded-lg text-left transition-colors ${
                    isCurrent ? 'bg-primary/10' : 'hover:bg-muted/60'}`}>
                        <div className="relative w-11 h-11 rounded-md overflow-hidden shrink-0 bg-muted flex items-center justify-center">
                          {track.coverUrl ?
                      <img src={track.coverUrl} alt="" className="w-full h-full object-cover" /> :
                      <Disc3 className="w-5 h-5 text-text-muted" />}
                          <span className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                            {isCurrent && music.isPlaying ? <Pause className="w-4 h-4 text-white" /> : <Play className="w-4 h-4 text-white" />}
                          </span>
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className={`text-sm font-medium truncate ${isCurrent ? 'text-primary' : 'text-text'}`}>{track.title}</p>
                          <p className="text-xs text-text-muted truncate">{track.artist || 'Unbekannt'}</p>
                        </div>
                        {track.duration &&
                    <span className="text-xs text-text-subtle tabular-nums">{formatTime(track.duration)}</span>
                    }
                      </button>);

              })}
                </div>
              </section>
          }

            {/* Track List */}
            {(viewMode === 'tracks' || selectedAlbum) &&
          <>
                {selectedAlbum &&
            <button
            onClick={() => setSelectedAlbum(null)}
            className="flex items-center gap-2 text-text-muted hover:text-text mb-4 transition-colors">

                    <ArrowLeft className="w-4 h-4" />
                    Zurück zu Alben
                  </button>
            }
                {selectedAlbum && selectedAlbum.id !== UNASSIGNED_ALBUM.id && (() => {
              const info = albums.find((a) => a.id === selectedAlbum.id) ?? selectedAlbum;
              return (
                <div className="flex items-start gap-4 mb-6">
                      <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-xl overflow-hidden bg-muted shrink-0 flex items-center justify-center border border-border">
                        {info.coverUrl ?
                    <img src={info.coverUrl} alt={info.title} className="w-full h-full object-cover" /> :
                    <Music className="w-10 h-10 text-text-muted" />}
                      </div>
                      <div className="min-w-0">
                        <h2 className="text-xl font-semibold text-text truncate">{info.title}</h2>
                        {(info.artist || info.release_year) &&
                    <p className="text-sm text-text-muted">{[info.artist, info.release_year].filter(Boolean).join(' · ')}</p>
                    }
                        {info.description &&
                    <p className="text-sm text-text-muted mt-2 whitespace-pre-line">{info.description}</p>
                    }
                        {filteredTracks.length > 0 &&
                    <button
                      onClick={() => handlePlayAll(filteredTracks)}
                      className="mt-3 flex items-center gap-2 px-4 py-1.5 bg-primary text-primary-foreground rounded-full text-sm hover:bg-primary-muted transition-colors">

                            <Play className="w-4 h-4" /> Album abspielen
                          </button>
                    }
                      </div>
                    </div>);

            })()}

                {filteredTracks.length === 0 ?
            <div className="text-center py-12 text-text-muted">
                    <Music className="w-12 h-12 mx-auto mb-3 opacity-50" />
                    <p>Keine Titel gefunden</p>
                  </div> :

            <div className="flex flex-col gap-1">
                    {filteredTracks.map((track, index) => {
                const isCurrentTrack = music.currentTrack?.id === track.id;
                const isFavorite = music.isFavorite(track.id);

                return (
                  <div
                  key={track.id}
                  draggable={canUpload && !selectedAlbum}
                  onDragStart={(e) => handleDragStart(e, track.id)}
                  onDragOver={(e) => handleDragOver(e, track.id)}
                  onDragLeave={handleDragLeave}
                  onDrop={(e) => handleDrop(e, track.id)}
                  onDragEnd={handleDragEnd}
                  className={`flex items-center gap-2.5 p-2.5 rounded-lg transition-all group ${
                  isCurrentTrack ? 'bg-primary/10 border border-primary/20' : 'hover:bg-muted/60'} ${
                  dragOverId === track.id ? 'border-t-2 border-primary' : ''}`}>

                          {canUpload && !selectedAlbum &&
                    <div className="cursor-grab text-text-muted hover:text-text">
                              <GripVertical className="w-4 h-4" />
                            </div>
                    }

                          <span className="w-6 text-center text-sm text-text-muted">
                            {selectedAlbum ? track.track_number || index + 1 : index + 1}
                          </span>

                          <div className="relative cursor-pointer" onClick={() => handlePlay(track)}>
                            {track.coverUrl ?
                      <img src={track.coverUrl} alt={track.title} className="w-12 h-12 rounded-lg object-cover" /> :

                      <div
                      className="w-12 h-12 rounded-lg flex items-center justify-center"
                      style={{ background: `linear-gradient(135deg, hsl(${track.title.charCodeAt(0) * 7 % 360}, 70%, 60%), hsl(${(track.title.charCodeAt(0) * 7 + 40) % 360}, 70%, 45%))` }}>

                                <Disc3 className={`w-6 h-6 text-white/90 ${isCurrentTrack && music.isPlaying ? 'animate-spin' : ''}`} style={{ animationDuration: '3s' }} />
                              </div>
                      }
                            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity rounded-lg flex items-center justify-center">
                              {isCurrentTrack && music.isPlaying ? <Pause className="w-5 h-5 text-white" /> : <Play className="w-5 h-5 text-white" />}
                            </div>
                          </div>

                          <div className="flex-1 min-w-0">
                            {editingId === track.id ?
                      <div className="flex flex-col gap-2">
                                <input
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        className="px-2 py-1 bg-muted rounded border border-border focus:border-primary focus:outline-none text-sm" />

                                <input
                        value={editArtist}
                        onChange={(e) => setEditArtist(e.target.value)}
                        placeholder="Künstler"
                        className="px-2 py-1 bg-muted rounded border border-border focus:border-primary focus:outline-none text-sm" />

                              </div> :

                      <>
                                <p className="font-medium truncate">{track.title}</p>
                                <p className="text-sm text-text-muted truncate">{track.artist || 'Unbekannt'}</p>
                              </>
                      }
                          </div>

                          {track.duration &&
                    <span className="text-sm text-text-muted hidden sm:block">
                              {formatTime(track.duration)}
                            </span>
                    }

                          {/* Favorite - always visible for better UX */}
                          <button
                    onClick={() => music.toggleFavorite(track.id)}
                    className={`p-1.5 rounded-full transition-colors ${
                    isFavorite ? 'text-red-500' : 'text-text-subtle hover:text-red-400'}`
                    }>

                            <Heart className={`w-4 h-4 ${isFavorite ? 'fill-current' : ''}`} />
                          </button>

                          {/* Quick Actions für normale Nutzer */}
                          <div className="flex items-center gap-1">
                            {/* Queue Button */}
                            <button
                      onClick={() => music.addToQueue(track)}
                      className="p-1.5 rounded-full text-text-subtle hover:text-primary hover:bg-primary/10 transition-colors"
                      title="Zur Warteschlange">

                              <Plus className="w-4 h-4" />
                            </button>

                            {/* More menu */}
                            {editingId === track.id ?
                      <div className="flex items-center gap-1">
                                <button onClick={() => handleSaveEdit(track.id)} className="p-2 text-primary hover:bg-primary/10 rounded-full">
                                  <Save className="w-4 h-4" />
                                </button>
                                <button onClick={() => setEditingId(null)} className="p-2 text-text-muted hover:bg-muted rounded-full">
                                  <X className="w-4 h-4" />
                                </button>
                              </div> :

                      <div className="relative">
                                <button
                        onClick={() => setMenuOpenId(menuOpenId === track.id ? null : track.id)}
                        className="p-2 rounded-full text-text-muted opacity-0 group-hover:opacity-100 hover:text-text hover:bg-muted transition-all">

                                  <MoreVertical className="w-4 h-4" />
                                </button>

                                {menuOpenId === track.id &&
                        <div className="absolute right-0 top-10 w-44 bg-surface border border-border rounded-xl shadow-xl overflow-hidden z-20">
                                    <button
                          onClick={() => {setTrackForPlaylist(track);setMenuOpenId(null);}}
                          className="w-full px-4 py-2.5 text-left text-sm hover:bg-muted transition-colors flex items-center gap-2.5">

                                      <ListMusic className="w-4 h-4 text-text-muted" />
                                      Zu Playlist
                                    </button>
                                    <button
                          onClick={() => {handleDownload(track);setMenuOpenId(null);}}
                          className="w-full px-4 py-2.5 text-left text-sm hover:bg-muted transition-colors flex items-center gap-2.5">

                                      <Download className="w-4 h-4 text-text-muted" />
                                      Download
                                    </button>
                                    {canUpload &&
                          <>
                                        <div className="border-t border-border my-1" />
                                        <button
                            onClick={() => {setSelectedTrackForCover(track.id);coverInputRef.current?.click();setMenuOpenId(null);}}
                            className="w-full px-4 py-2.5 text-left text-sm hover:bg-muted transition-colors flex items-center gap-2.5">

                                          <ImagePlus className="w-4 h-4 text-text-muted" />
                                          Cover ändern
                                        </button>
                                        <button
                            onClick={() => {handleEdit(track);setMenuOpenId(null);}}
                            className="w-full px-4 py-2.5 text-left text-sm hover:bg-muted transition-colors flex items-center gap-2.5">

                                          <Edit2 className="w-4 h-4 text-text-muted" />
                                          Bearbeiten
                                        </button>
                                        <button
                            onClick={() => {handleDelete(track);setMenuOpenId(null);}}
                            className="w-full px-4 py-2.5 text-left text-sm text-destructive-text hover:bg-destructive/10 transition-colors flex items-center gap-2.5">

                                          <Trash2 className="w-4 h-4" />
                                          Löschen
                                        </button>
                                      </>
                          }
                                  </div>
                        }
                              </div>
                      }
                          </div>
                        </div>);


              })}
                  </div>
            }
              </>
          }
        </div>
        }

        {activeTab === 'playlists' &&
        <div id="music-playlists">
          <PlaylistManager userId={user.id} tracks={tracks} onPlayPlaylist={handlePlayAll} />
        </div>
        }

        {activeTab === 'history' &&
        <div id="music-history">
          <PlayHistory tracks={tracks} onAddToPlaylist={setTrackForPlaylist} />
        </div>
        }

        {activeTab === 'favorites' &&
        <div id="music-favorites">
          <FavoritesView tracks={tracks} onAddToPlaylist={setTrackForPlaylist} onPlayAll={handlePlayAll} />
        </div>
        }

        {activeTab === 'search' &&
        <div id="music-search">
          <AdvancedSearch
            tracks={tracks}
            albums={albums}
            onAddToPlaylist={setTrackForPlaylist}
            onSelectAlbum={(album) => {setSelectedAlbum(album);setActiveTab('library');setViewMode('albums');}} />
        </div>
        }


      </div>

      {/* Track Assignment Modal */}
      {showTrackAssignment && albumToManage &&
      <TrackAssignment
        album={albumToManage}
        tracks={tracks}
        onClose={() => {setShowTrackAssignment(false);setAlbumToManage(null);}}
        onRefresh={fetchTracks} />

      }

      {/* Add to Playlist Modal */}
      {trackForPlaylist &&
      <AddToPlaylistModal track={trackForPlaylist} onClose={() => setTrackForPlaylist(null)} />
      }

      {/* Mini Player */}
      <MiniPlayer visible={showMiniPlayer} onExpand={scrollToPlayer} />

      {/* Queue Drawer */}
      <QueueDrawer isOpen={queueOpen} onClose={() => setQueueOpen(false)} />

      {/* Player Bar */}
      <PlayerBar
        onToggleQueue={() => setQueueOpen(!queueOpen)}
        queueOpen={queueOpen}
        onAddToPlaylist={setTrackForPlaylist} />


      {/* Cover Crop Modal */}
      {cropModalOpen && cropImageSrc &&
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="bg-surface rounded-2xl shadow-2xl max-w-lg w-full max-h-[90vh] overflow-hidden">
            <div className="flex items-center justify-between p-4 border-b border-border">
              <h3 className="text-lg font-semibold text-text">Cover zuschneiden</h3>
              <button onClick={closeCropModal} className="p-2 text-text-muted hover:text-text hover:bg-muted rounded-lg transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 flex justify-center bg-muted/30">
              <ReactCrop
              crop={crop}
              onChange={(c) => setCrop(c)}
              onComplete={(c) => setCompletedCrop(c)}
              aspect={1}
              circularCrop={false}
              className="max-h-[50vh]">

                <img ref={cropImageRef} src={cropImageSrc} alt="Zuschneiden" onLoad={onImageLoad} className="max-h-[50vh] object-contain" />
              </ReactCrop>
            </div>
            <div className="flex items-center justify-between p-4 border-t border-border bg-muted/20">
              <p className="text-text-muted text-sm">Ziehen Sie den Rahmen, um den Ausschnitt anzupassen</p>
              <div className="flex items-center gap-2">
                <button onClick={closeCropModal} className="flex items-center gap-2 px-4 py-2 text-text-muted hover:text-text border border-border rounded-lg hover:bg-muted transition-colors">
                  <RotateCcw className="w-4 h-4" />
                  Abbrechen
                </button>
                <button
              onClick={handleCoverUpload}
              disabled={!completedCrop || uploadingCoverId !== null}
              className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary-muted transition-colors disabled:opacity-50">

                  {uploadingCoverId ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                  Speichern
                </button>
              </div>
            </div>
          </div>
        </div>
      }

      {/* Click outside to close menu */}
      {menuOpenId &&
      <div className="fixed inset-0 z-10" onClick={() => setMenuOpenId(null)} />
      }
      <SiteFooter />
    </main>);

}