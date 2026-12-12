import { useState, useEffect, useRef } from 'react';
import {
  Music,
  CheckCircle,
  XCircle,
  Trash2,
  Loader2,
  Clock,
  Volume2,
  Upload,
  User,
  Disc3,
  Edit2,
  Save,
  X,
  ImagePlus,
  Download,
  LayoutDashboard,
  TrendingUp,
  Users,
  AlertCircle,
  ArrowRight,
  Play,
  Pause,
  ImageOff,
  BarChart3 } from
'lucide-react';
import AdminStats from '@/components/MusicBox/AdminStats';
import type { MusicTrack as MusicTrackType } from '@/components/MusicBox/types';
import { supabase } from '@/integrations/supabase/client';

interface MusicAccessRequest {
  id: string;
  user_id: string;
  request_type: string;
  message: string | null;
  status: string;
  created_at: string;
  processed_at: string | null;
}

interface MusicPermission {
  id: string;
  user_id: string;
  can_listen: boolean;
  can_upload: boolean;
  created_at: string;
  updated_at: string;
}

interface UserProfile {
  id: string;
  email: string | null;
  full_name: string | null;
}

interface MusicTrack {
  id: string;
  title: string;
  artist: string | null;
  file_path: string;
  sort_order: number;
  uploaded_by: string;
  created_at: string;
  album_id: string | null;
  cover_image_path?: string | null;
  track_number?: number | null;
  coverUrl?: string;
}

interface MusicAlbum {
  id: string;
  title: string;
  artist: string | null;
  cover_image_path: string | null;
  description: string | null;
  release_year: number | null;
  sort_order: number;
  created_by: string;
  created_at: string;
  trackCount?: number;
  coverUrl?: string;
}

/** Signierte URLs für mehrere Pfade im Bucket "music" auf einmal */
async function signMusicPaths(paths: (string | null | undefined)[]): Promise<Map<string, string>> {
  const unique = [...new Set(paths.filter((p): p is string => !!p))];
  const map = new Map<string, string>();
  if (!supabase || unique.length === 0) return map;
  const { data } = await supabase.storage.from('music').createSignedUrls(unique, 3600);
  data?.forEach((d) => {if (d.path && d.signedUrl) map.set(d.path, d.signedUrl);});
  return map;
}

const MAX_COVER_BYTES = 5 * 1024 * 1024;

export default function MusicManager() {
  const [activeSubTab, setActiveSubTab] = useState<'dashboard' | 'requests' | 'permissions' | 'tracks' | 'albums' | 'stats'>('dashboard');
  const [requests, setRequests] = useState<(MusicAccessRequest & {profile?: UserProfile;})[]>([]);
  const [permissions, setPermissions] = useState<(MusicPermission & {profile?: UserProfile;})[]>([]);
  const [tracks, setTracks] = useState<(MusicTrack & {uploader?: UserProfile;})[]>([]);
  const [albums, setAlbums] = useState<MusicAlbum[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [message, setMessage] = useState<{type: 'success' | 'error';text: string;} | null>(null);
  const [pendingCount, setPendingCount] = useState(0);
  const [editingAlbumId, setEditingAlbumId] = useState<string | null>(null);
  const [albumFormData, setAlbumFormData] = useState({ title: '', artist: '', description: '', release_year: '' });
  const [editingTrack, setEditingTrack] = useState<MusicTrack | null>(null);
  const [trackFormData, setTrackFormData] = useState({ title: '', artist: '', album_id: '', track_number: '' });
  const [coverTargetAlbum, setCoverTargetAlbum] = useState<MusicAlbum | null>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playingTrackId, setPlayingTrackId] = useState<string | null>(null);

  useEffect(() => {
    fetchDashboardData();
    fetchData();
    fetchPendingCount();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSubTab]);

  // Titel/Alben einmal laden: Zähler in den Reitern und Statistik stimmen sofort
  useEffect(() => {
    loadLibrary();
    return () => {audioRef.current?.pause();};
  }, []);

  // Dashboard data
  const [dashboardStats, setDashboardStats] = useState({
    totalTracks: 0,
    totalAlbums: 0,
    totalListeners: 0,
    totalUploaders: 0,
    recentTracks: [] as (MusicTrack & {album?: MusicAlbum;})[],
    recentAlbums: [] as (MusicAlbum & {coverUrl?: string;})[]
  });

  const fetchDashboardData = async () => {
    if (!supabase) return;

    // Fetch counts
    const [tracksRes, albumsRes, permsRes] = await Promise.all([
    supabase.from('music_tracks').select('*', { count: 'exact', head: true }),
    supabase.from('music_albums').select('*', { count: 'exact', head: true }),
    supabase.from('music_permissions').select('can_listen, can_upload')]
    );

    const listeners = permsRes.data?.filter((p) => p.can_listen).length || 0;
    const uploaders = permsRes.data?.filter((p) => p.can_upload).length || 0;

    // Fetch recent tracks with album info
    const { data: recentTracksData } = await supabase.
    from('music_tracks').
    select('*').
    order('created_at', { ascending: false }).
    limit(5);

    // Fetch albums for recent tracks
    let recentTracksWithAlbums: (MusicTrack & {album?: MusicAlbum;})[] = [];
    if (recentTracksData) {
      const albumIds = [...new Set(recentTracksData.filter((t) => t.album_id).map((t) => t.album_id!))];
      const albumsData: MusicAlbum[] = albumIds.length > 0 ?
      ((await supabase.from('music_albums').select('*').in('id', albumIds)).data ?? []) as MusicAlbum[] :
      [];
      const albumMap = new Map<string, MusicAlbum>(albumsData.map((a) => [a.id, a]));
      recentTracksWithAlbums = recentTracksData.map((t) => ({
        ...t,
        album: t.album_id ? albumMap.get(t.album_id) : undefined
      }));
    }

    // Fetch recent albums with signed cover URLs
    const { data: recentAlbumsData } = await supabase.
    from('music_albums').
    select('*').
    order('created_at', { ascending: false }).
    limit(3);

    // Generate signed URLs for album covers
    const recentAlbumsWithCovers = await Promise.all(
      (recentAlbumsData || []).map(async (album) => {
        let coverUrl: string | undefined;
        if (album.cover_image_path) {
          const { data: coverData } = await supabase.storage
            .from('music')
            .createSignedUrl(album.cover_image_path, 3600);
          coverUrl = coverData?.signedUrl;
        }
        return { ...album, coverUrl };
      })
    );

    setDashboardStats({
      totalTracks: tracksRes.count || 0,
      totalAlbums: albumsRes.count || 0,
      totalListeners: listeners,
      totalUploaders: uploaders,
      recentTracks: recentTracksWithAlbums,
      recentAlbums: recentAlbumsWithCovers
    });
  };

  const fetchPendingCount = async () => {
    if (!supabase) return;
    const { count } = await supabase.
    from('music_access_requests').
    select('*', { count: 'exact', head: true }).
    eq('status', 'pending');
    setPendingCount(count || 0);
  };

  const fetchData = async () => {
    if (!supabase) return;
    setLoading(true);

    if (activeSubTab === 'requests') {
      const { data: requestsData } = await supabase.
      from('music_access_requests').
      select('*').
      order('created_at', { ascending: false });

      if (requestsData) {
        // Fetch user profiles for each request
        const userIds = [...new Set(requestsData.map((r) => r.user_id))];
        const { data: profiles } = await supabase.
        from('profiles').
        select('id, email, full_name').
        in('id', userIds);

        const profileMap = new Map(profiles?.map((p) => [p.id, p]) || []);
        setRequests(
          requestsData.map((r) => ({
            ...r,
            profile: profileMap.get(r.user_id)
          }))
        );
      }
    } else if (activeSubTab === 'permissions') {
      const { data: permData } = await supabase.
      from('music_permissions').
      select('*').
      order('created_at', { ascending: false });

      if (permData) {
        const userIds = [...new Set(permData.map((p) => p.user_id))];
        const { data: profiles } = await supabase.
        from('profiles').
        select('id, email, full_name').
        in('id', userIds);

        const profileMap = new Map(profiles?.map((p) => [p.id, p]) || []);
        setPermissions(
          permData.map((p) => ({
            ...p,
            profile: profileMap.get(p.user_id)
          }))
        );
      }
    } else if (activeSubTab === 'tracks' || activeSubTab === 'albums' || activeSubTab === 'stats') {
      await loadLibrary();
    }

    setLoading(false);
  };

  /** Titel (mit Hochlader, Cover, Album) und Alben (mit Cover, Titelanzahl) laden */
  const loadLibrary = async () => {
    if (!supabase) return;
    const [{ data: tracksData, error: tracksError }, { data: albumsData, error: albumsError }] = await Promise.all([
    supabase.from('music_tracks').select('*').order('sort_order', { ascending: true }),
    supabase.from('music_albums').select('*').order('sort_order', { ascending: true })]
    );
    if (tracksError || albumsError) {
      setMessage({ type: 'error', text: 'Musikbibliothek konnte nicht geladen werden.' });
      return;
    }
    const trackRows = (tracksData ?? []) as MusicTrack[];
    const albumRows = (albumsData ?? []) as MusicAlbum[];

    const userIds = [...new Set(trackRows.map((t) => t.uploaded_by))];
    const [{ data: profiles }, urls] = await Promise.all([
    userIds.length ?
    supabase.from('profiles').select('id, email, full_name').in('id', userIds) :
    Promise.resolve({ data: [] as UserProfile[] }),
    signMusicPaths([...trackRows.map((t) => t.cover_image_path), ...albumRows.map((a) => a.cover_image_path)])]
    );
    const profileMap = new Map((profiles ?? []).map((p) => [p.id, p as UserProfile]));

    setTracks(trackRows.map((t) => ({
      ...t,
      uploader: profileMap.get(t.uploaded_by),
      coverUrl: t.cover_image_path ? urls.get(t.cover_image_path) : undefined
    })));
    setAlbums(albumRows.map((a) => ({
      ...a,
      trackCount: trackRows.filter((t) => t.album_id === a.id).length,
      coverUrl: a.cover_image_path ? urls.get(a.cover_image_path) : undefined
    })));
  };

  const refreshAll = async () => {
    await Promise.all([loadLibrary(), fetchDashboardData()]);
  };

  // --- Probehören
  const handleTogglePlay = async (track: MusicTrack) => {
    if (!supabase) return;
    if (playingTrackId === track.id) {
      audioRef.current?.pause();
      setPlayingTrackId(null);
      return;
    }
    const { data, error } = await supabase.storage.from('music').createSignedUrl(track.file_path, 3600);
    if (error || !data?.signedUrl) {
      setMessage({ type: 'error', text: `"${track.title}" kann nicht abgespielt werden.` });
      return;
    }
    if (!audioRef.current) {
      audioRef.current = new Audio();
      audioRef.current.onended = () => setPlayingTrackId(null);
    }
    audioRef.current.src = data.signedUrl;
    try {
      await audioRef.current.play();
      setPlayingTrackId(track.id);
    } catch {
      setMessage({ type: 'error', text: `"${track.title}" kann nicht abgespielt werden.` });
    }
  };

  // --- Titel bearbeiten
  const openTrackEditor = (track: MusicTrack) => {
    setEditingTrack(track);
    setTrackFormData({
      title: track.title,
      artist: track.artist ?? '',
      album_id: track.album_id ?? '',
      track_number: track.track_number ? String(track.track_number) : ''
    });
  };

  const handleSaveTrack = async () => {
    if (!supabase || !editingTrack) return;
    const title = trackFormData.title.trim();
    if (!title) {
      setMessage({ type: 'error', text: 'Der Titel darf nicht leer sein.' });
      return;
    }
    const trackNumber = trackFormData.track_number.trim() ? parseInt(trackFormData.track_number, 10) : null;
    if (trackNumber !== null && (!Number.isFinite(trackNumber) || trackNumber < 1)) {
      setMessage({ type: 'error', text: 'Die Titelnummer muss eine positive Zahl sein.' });
      return;
    }
    setActionLoading(`track-save-${editingTrack.id}`);
    const { error } = await supabase.from('music_tracks').update({
      title,
      artist: trackFormData.artist.trim() || null,
      album_id: trackFormData.album_id || null,
      track_number: trackFormData.album_id ? trackNumber : null,
      updated_at: new Date().toISOString()
    }).eq('id', editingTrack.id);
    setActionLoading(null);
    if (error) {
      setMessage({ type: 'error', text: `Speichern fehlgeschlagen: ${error.message}` });
      return;
    }
    setMessage({ type: 'success', text: `"${title}" wurde gespeichert.` });
    setEditingTrack(null);
    refreshAll();
  };

  // --- Album bearbeiten
  const openAlbumEditor = (album: MusicAlbum) => {
    setEditingAlbumId(album.id);
    setAlbumFormData({
      title: album.title,
      artist: album.artist ?? '',
      description: album.description ?? '',
      release_year: album.release_year ? String(album.release_year) : ''
    });
  };

  const handleSaveAlbum = async () => {
    if (!supabase || !editingAlbumId) return;
    const title = albumFormData.title.trim();
    if (!title) {
      setMessage({ type: 'error', text: 'Der Albumtitel darf nicht leer sein.' });
      return;
    }
    const year = albumFormData.release_year.trim() ? parseInt(albumFormData.release_year, 10) : null;
    if (year !== null && (!Number.isFinite(year) || year < 1000 || year > 2999)) {
      setMessage({ type: 'error', text: 'Bitte ein gültiges Erscheinungsjahr eingeben.' });
      return;
    }
    setActionLoading(`album-save-${editingAlbumId}`);
    const { error } = await supabase.from('music_albums').update({
      title,
      artist: albumFormData.artist.trim() || null,
      description: albumFormData.description.trim() || null,
      release_year: year,
      updated_at: new Date().toISOString()
    }).eq('id', editingAlbumId);
    setActionLoading(null);
    if (error) {
      setMessage({ type: 'error', text: `Speichern fehlgeschlagen: ${error.message}` });
      return;
    }
    setMessage({ type: 'success', text: `Album "${title}" wurde gespeichert.` });
    setEditingAlbumId(null);
    refreshAll();
  };

  // --- Album-Cover hochladen / entfernen
  const handleAlbumCoverSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    const album = coverTargetAlbum;
    setCoverTargetAlbum(null);
    if (!supabase || !file || !album) return;
    if (!file.type.startsWith('image/')) {
      setMessage({ type: 'error', text: 'Bitte eine Bilddatei auswählen.' });
      return;
    }
    if (file.size > MAX_COVER_BYTES) {
      setMessage({ type: 'error', text: 'Das Bild ist zu groß (max. 5 MB).' });
      return;
    }
    setActionLoading(`cover-${album.id}`);
    try {
      const { data: userData } = await supabase.auth.getUser();
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const path = `album-covers/${userData.user?.id ?? 'admin'}/${Date.now()}_${safeName}`;
      const { error: uploadError } = await supabase.storage.from('music').upload(path, file, { contentType: file.type });
      if (uploadError) throw uploadError;
      const { error: updateError } = await supabase.from('music_albums').
      update({ cover_image_path: path, updated_at: new Date().toISOString() }).eq('id', album.id);
      if (updateError) {
        await supabase.storage.from('music').remove([path]);
        throw updateError;
      }
      if (album.cover_image_path?.startsWith('album-covers/')) {
        await supabase.storage.from('music').remove([album.cover_image_path]);
      }
      setMessage({ type: 'success', text: `Cover für "${album.title}" wurde gespeichert.` });
      refreshAll();
    } catch (err) {
      console.error('Cover upload error:', err);
      setMessage({ type: 'error', text: `Cover konnte nicht gespeichert werden: ${err instanceof Error ? err.message : 'Unbekannter Fehler'}` });
    } finally {
      setActionLoading(null);
    }
  };

  const handleRemoveAlbumCover = async (album: MusicAlbum) => {
    if (!supabase || !album.cover_image_path) return;
    if (!window.confirm(`Cover von "${album.title}" entfernen?`)) return;
    setActionLoading(`cover-${album.id}`);
    const { error } = await supabase.from('music_albums').
    update({ cover_image_path: null, updated_at: new Date().toISOString() }).eq('id', album.id);
    if (!error && album.cover_image_path.startsWith('album-covers/')) {
      await supabase.storage.from('music').remove([album.cover_image_path]);
    }
    setActionLoading(null);
    if (error) {
      setMessage({ type: 'error', text: `Cover konnte nicht entfernt werden: ${error.message}` });
      return;
    }
    setMessage({ type: 'success', text: `Cover von "${album.title}" wurde entfernt.` });
    refreshAll();
  };

  const handleApproveRequest = async (
  request: MusicAccessRequest & {profile?: UserProfile;}) =>
  {
    if (!supabase) return;
    setActionLoading(request.id);
    setMessage(null);

    try {
      // Check if permission exists
      const { data: existingPerm } = await supabase.
      from('music_permissions').
      select('id, can_listen, can_upload').
      eq('user_id', request.user_id).
      maybeSingle();

      const canListen = true;
      const canUpload = request.request_type === 'upload';

      const { error: permError } = existingPerm ?
      await supabase.
      from('music_permissions').
      update({
        can_listen: canListen,
        can_upload: existingPerm.can_upload || canUpload,
        updated_at: new Date().toISOString()
      }).
      eq('id', existingPerm.id) :
      await supabase.from('music_permissions').insert({
        user_id: request.user_id,
        can_listen: canListen,
        can_upload: canUpload
      });
      if (permError) throw permError;

      // Update request status
      const { error: statusError } = await supabase.
      from('music_access_requests').
      update({
        status: 'approved',
        processed_at: new Date().toISOString()
      }).
      eq('id', request.id);
      if (statusError) throw statusError;

      setMessage({
        type: 'success',
        text: `Zugang für ${request.profile?.full_name || request.profile?.email || 'Benutzer'} wurde gewährt.`
      });

      fetchData();
      fetchPendingCount();
    } catch (err) {
      setMessage({ type: 'error', text: 'Fehler beim Genehmigen der Anfrage.' });
    } finally {
      setActionLoading(null);
    }
  };

  const handleDenyRequest = async (
  request: MusicAccessRequest & {profile?: UserProfile;}) =>
  {
    if (!supabase) return;
    setActionLoading(request.id);
    setMessage(null);

    try {
      const { error } = await supabase.
      from('music_access_requests').
      update({
        status: 'rejected',
        processed_at: new Date().toISOString()
      }).
      eq('id', request.id);
      if (error) throw error;

      setMessage({
        type: 'success',
        text: `Anfrage von ${request.profile?.full_name || request.profile?.email || 'Benutzer'} wurde abgelehnt.`
      });

      fetchData();
      fetchPendingCount();
    } catch (err) {
      setMessage({ type: 'error', text: 'Fehler beim Ablehnen der Anfrage.' });
    } finally {
      setActionLoading(null);
    }
  };

  const handleTogglePermission = async (
  permission: MusicPermission & {profile?: UserProfile;},
  field: 'can_listen' | 'can_upload') =>
  {
    if (!supabase) return;
    setActionLoading(`${permission.id}-${field}`);
    setMessage(null);

    try {
      const newValue = !permission[field];

      // If disabling listen, also disable upload
      const updates: Record<string, boolean | string> = {
        [field]: newValue,
        updated_at: new Date().toISOString()
      };

      if (field === 'can_listen' && !newValue) {
        updates.can_upload = false;
      }

      const { error } = await supabase.
      from('music_permissions').
      update(updates).
      eq('id', permission.id);
      if (error) throw error;

      setMessage({
        type: 'success',
        text: `Berechtigung für ${permission.profile?.full_name || permission.profile?.email || 'Benutzer'} wurde aktualisiert.`
      });

      fetchData();
    } catch (err) {
      setMessage({ type: 'error', text: 'Fehler beim Aktualisieren der Berechtigung.' });
    } finally {
      setActionLoading(null);
    }
  };

  const handleDeletePermission = async (
  permission: MusicPermission & {profile?: UserProfile;}) =>
  {
    if (!supabase) return;

    const confirmed = window.confirm(
      `Möchten Sie alle Musikberechtigungen für ${permission.profile?.full_name || permission.profile?.email || 'diesen Benutzer'} wirklich entfernen?`
    );
    if (!confirmed) return;

    setActionLoading(permission.id);
    setMessage(null);

    try {
      const { error } = await supabase.from('music_permissions').delete().eq('id', permission.id);
      if (error) throw error;

      setMessage({
        type: 'success',
        text: `Berechtigungen für ${permission.profile?.full_name || permission.profile?.email || 'Benutzer'} wurden entfernt.`
      });

      fetchData();
    } catch (err) {
      setMessage({ type: 'error', text: 'Fehler beim Entfernen der Berechtigungen.' });
    } finally {
      setActionLoading(null);
    }
  };

  const handleDeleteTrack = async (track: MusicTrack) => {
    if (!supabase) return;

    const confirmed = window.confirm(`Möchten Sie "${track.title}" wirklich löschen?`);
    if (!confirmed) return;

    setActionLoading(track.id);
    setMessage(null);

    try {
      // Delete from database first, then the files
      const { error } = await supabase.from('music_tracks').delete().eq('id', track.id);
      if (error) throw error;
      await supabase.storage.from('music').remove([track.file_path]);

      if (playingTrackId === track.id) {audioRef.current?.pause();setPlayingTrackId(null);}
      setMessage({ type: 'success', text: `"${track.title}" wurde gelöscht.` });
      refreshAll();
    } catch (err) {
      setMessage({ type: 'error', text: 'Fehler beim Löschen.' });
    } finally {
      setActionLoading(null);
    }
  };

  const handleDownloadTrack = async (track: MusicTrack & {uploader?: UserProfile;}) => {
    if (!supabase) return;

    setActionLoading(`download-${track.id}`);
    setMessage(null);

    try {
      // Use Supabase's native download method
      const { data, error } = await supabase.storage.
      from('music').
      download(track.file_path);

      if (error) throw error;
      if (!data) throw new Error('Keine Daten erhalten');

      // Create blob URL from the downloaded data
      const blobUrl = URL.createObjectURL(data);

      // Extract file extension from file_path
      const extension = track.file_path.split('.').pop() || 'mp3';
      const fileName = `${track.artist ? `${track.artist} - ` : ''}${track.title}.${extension}`;

      // Create a temporary anchor element to trigger download
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = fileName;
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();

      // Clean up
      setTimeout(() => {
        document.body.removeChild(link);
        URL.revokeObjectURL(blobUrl);
      }, 100);

      setMessage({ type: 'success', text: `Download von "${track.title}" gestartet.` });
    } catch (err) {
      console.error('Download error:', err);
      setMessage({ type: 'error', text: 'Fehler beim Download.' });
    } finally {
      setActionLoading(null);
    }
  };

  const pendingRequests = requests.filter((r) => r.status === 'pending');
  const processedRequests = requests.filter((r) => r.status !== 'pending');

  return (
    <div data-ev-id="ev_5ed974eaf4" className="flex flex-col gap-6">
      {/* Sub-tabs */}
      <div data-ev-id="ev_4fccfb5dac" className="flex gap-2 border-b border-border pb-4 flex-wrap">
        <button data-ev-id="ev_dashboard_tab"
        onClick={() => setActiveSubTab('dashboard')}
        className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors flex items-center gap-2 ${
        activeSubTab === 'dashboard' ?
        'bg-primary/10 text-primary' :
        'text-text-muted hover:text-text'}`
        }>
          <LayoutDashboard className="w-4 h-4" />
          Übersicht
        </button>
        <button data-ev-id="ev_ac388d8cdf"
        onClick={() => setActiveSubTab('requests')}
        className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors flex items-center gap-2 ${
        activeSubTab === 'requests' ?
        'bg-primary/10 text-primary' :
        'text-text-muted hover:text-text'}`
        }>

          <Clock className="w-4 h-4" />
          Anfragen
          {pendingCount > 0 &&
          <span data-ev-id="ev_4350d390e0" className="px-1.5 py-0.5 bg-destructive text-white text-xs font-bold rounded-full">
              {pendingCount}
            </span>
          }
        </button>
        <button data-ev-id="ev_7b728bfcfd"
        onClick={() => setActiveSubTab('permissions')}
        className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors flex items-center gap-2 ${
        activeSubTab === 'permissions' ?
        'bg-primary/10 text-primary' :
        'text-text-muted hover:text-text'}`
        }>

          <User className="w-4 h-4" />
          Berechtigungen
        </button>
        <button data-ev-id="ev_862a27a862"
        onClick={() => setActiveSubTab('tracks')}
        className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors flex items-center gap-2 ${
        activeSubTab === 'tracks' ?
        'bg-primary/10 text-primary' :
        'text-text-muted hover:text-text'}`
        }>

          <Music className="w-4 h-4" />
          Titel ({tracks.length})
        </button>
        <button data-ev-id="ev_fd4fbbe608"
        onClick={() => setActiveSubTab('albums')}
        className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors flex items-center gap-2 ${
        activeSubTab === 'albums' ?
        'bg-primary/10 text-primary' :
        'text-text-muted hover:text-text'}`
        }>

          <Disc3 className="w-4 h-4" />
          Alben ({albums.length})
        </button>
        <button data-ev-id="ev_stats_tab"
        onClick={() => setActiveSubTab('stats')}
        className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors flex items-center gap-2 ${
        activeSubTab === 'stats' ?
        'bg-primary/10 text-primary' :
        'text-text-muted hover:text-text'}`
        }>
          <BarChart3 className="w-4 h-4" />
          Statistiken
        </button>
      </div>

      {/* Message */}
      {message &&
      <div data-ev-id="ev_a289156c56"
      className={`p-4 rounded-lg ${
      message.type === 'success' ?
      'bg-primary/10 border border-primary/30 text-primary' :
      'bg-destructive/10 border border-destructive/30 text-destructive'}`
      }>

          {message.text}
        </div>
      }

      {/* Loading */}
      {loading ?
      <div data-ev-id="ev_de30e4412c" className="flex items-center justify-center py-16">
          <Loader2 className="w-8 h-8 text-primary animate-spin" />
        </div> :
      activeSubTab === 'dashboard' ?
      <div data-ev-id="ev_dashboard" className="flex flex-col gap-6">
        {/* Stats Cards */}
        <div data-ev-id="ev_ce0038f2c6" className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div data-ev-id="ev_1cf793d348" className="bg-surface border border-border rounded-xl p-4">
            <div data-ev-id="ev_45971decad" className="flex items-center gap-3">
              <div data-ev-id="ev_a577f34573" className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
                <Music className="w-5 h-5 text-primary" />
              </div>
              <div data-ev-id="ev_238df7fb97">
                <p data-ev-id="ev_961bc5fda7" className="text-2xl font-bold text-text">{dashboardStats.totalTracks}</p>
                <p data-ev-id="ev_01b0c74b1c" className="text-text-muted text-sm">Titel</p>
              </div>
            </div>
          </div>
          <div data-ev-id="ev_77ffd346ff" className="bg-surface border border-border rounded-xl p-4">
            <div data-ev-id="ev_c2416122e6" className="flex items-center gap-3">
              <div data-ev-id="ev_d31171fd0f" className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
                <Disc3 className="w-5 h-5 text-primary" />
              </div>
              <div data-ev-id="ev_f5d62c6d3c">
                <p data-ev-id="ev_9447348988" className="text-2xl font-bold text-text">{dashboardStats.totalAlbums}</p>
                <p data-ev-id="ev_ff0370a6c8" className="text-text-muted text-sm">Alben</p>
              </div>
            </div>
          </div>
          <div data-ev-id="ev_84e313e9ea" className="bg-surface border border-border rounded-xl p-4">
            <div data-ev-id="ev_2723e292af" className="flex items-center gap-3">
              <div data-ev-id="ev_6eb1d30b86" className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
                <Volume2 className="w-5 h-5 text-primary" />
              </div>
              <div data-ev-id="ev_22ec069c82">
                <p data-ev-id="ev_fc51f89851" className="text-2xl font-bold text-text">{dashboardStats.totalListeners}</p>
                <p data-ev-id="ev_bec0d6c0cd" className="text-text-muted text-sm">Hörer</p>
              </div>
            </div>
          </div>
          <div data-ev-id="ev_b122a8616b" className="bg-surface border border-border rounded-xl p-4">
            <div data-ev-id="ev_035407a497" className="flex items-center gap-3">
              <div data-ev-id="ev_7f340a9a92" className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
                <Upload className="w-5 h-5 text-primary" />
              </div>
              <div data-ev-id="ev_3154db1560">
                <p data-ev-id="ev_9e9667de42" className="text-2xl font-bold text-text">{dashboardStats.totalUploaders}</p>
                <p data-ev-id="ev_a0b65a277a" className="text-text-muted text-sm">Uploader</p>
              </div>
            </div>
          </div>
        </div>

        {/* Pending Requests Alert */}
        {pendingCount > 0 &&
        <div data-ev-id="ev_dd4f8245ab"
        onClick={() => setActiveSubTab('requests')}
        className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-4 flex items-center justify-between cursor-pointer hover:bg-amber-500/15 transition-colors">

            <div data-ev-id="ev_3c4fb2e21f" className="flex items-center gap-3">
              <AlertCircle className="w-5 h-5 text-amber-500" />
              <div data-ev-id="ev_52a8cf73de">
                <p data-ev-id="ev_abe4047a59" className="text-text font-medium">{pendingCount} ausstehende {pendingCount === 1 ? 'Anfrage' : 'Anfragen'}</p>
                <p data-ev-id="ev_2376c98e6f" className="text-text-muted text-sm">Benutzer warten auf Zugang zur Musikbox</p>
              </div>
            </div>
            <ArrowRight className="w-5 h-5 text-amber-500" />
          </div>
        }

        {/* Recent Tracks */}
        <section data-ev-id="ev_5b912e1e3a">
          <div data-ev-id="ev_127db8751c" className="flex items-center justify-between mb-4">
            <h3 data-ev-id="ev_f01852a992" className="flex items-center gap-2 text-lg font-semibold text-text">
              <TrendingUp className="w-5 h-5 text-primary" />
              Neueste Titel
            </h3>
            <button data-ev-id="ev_2d3e9aa78b"
            onClick={() => setActiveSubTab('tracks')}
            className="text-primary text-sm hover:underline flex items-center gap-1">

              Alle anzeigen <ArrowRight className="w-4 h-4" />
            </button>
          </div>
          {dashboardStats.recentTracks.length === 0 ?
          <div data-ev-id="ev_d1f0724e68" className="bg-surface border border-border rounded-xl p-6 text-center text-text-muted">
              <Music className="w-10 h-10 mx-auto mb-2 opacity-50" />
              <p data-ev-id="ev_f22a97aa2d">Noch keine Titel vorhanden</p>
            </div> :

          <div data-ev-id="ev_444073784f" className="bg-surface border border-border rounded-xl divide-y divide-border">
              {dashboardStats.recentTracks.map((track, index) =>
            <div data-ev-id="ev_609e129bf4" key={track.id} className="flex items-center gap-4 p-4">
                  <div data-ev-id="ev_6239ebeccf" className="w-8 h-8 bg-primary/10 rounded-lg flex items-center justify-center flex-shrink-0">
                    <Play className="w-4 h-4 text-primary" />
                  </div>
                  <div data-ev-id="ev_95498bd704" className="flex-1 min-w-0">
                    <p data-ev-id="ev_d9969bac8e" className="text-text font-medium truncate">{track.title}</p>
                    <p data-ev-id="ev_ba3e55a145" className="text-text-muted text-sm truncate">
                      {track.artist || 'Unbekannter Künstler'}
                      {track.album && <span data-ev-id="ev_d66d02fe72" className="text-text-subtle"> • {track.album.title}</span>}
                    </p>
                  </div>
                  <p data-ev-id="ev_1c087601ac" className="text-text-subtle text-xs whitespace-nowrap">
                    {new Date(track.created_at).toLocaleDateString('de-DE')}
                  </p>
                </div>
            )}
            </div>
          }
        </section>

        {/* Recent Albums */}
        <section data-ev-id="ev_689c208fe0">
          <div data-ev-id="ev_7b6b117484" className="flex items-center justify-between mb-4">
            <h3 data-ev-id="ev_c530eb404c" className="flex items-center gap-2 text-lg font-semibold text-text">
              <Disc3 className="w-5 h-5 text-primary" />
              Neueste Alben
            </h3>
            <button data-ev-id="ev_cd7ce72a60"
            onClick={() => setActiveSubTab('albums')}
            className="text-primary text-sm hover:underline flex items-center gap-1">

              Alle anzeigen <ArrowRight className="w-4 h-4" />
            </button>
          </div>
          {dashboardStats.recentAlbums.length === 0 ?
          <div data-ev-id="ev_7642ab7f25" className="bg-surface border border-border rounded-xl p-6 text-center text-text-muted">
              <Disc3 className="w-10 h-10 mx-auto mb-2 opacity-50" />
              <p data-ev-id="ev_34eb6b6a51">Noch keine Alben vorhanden</p>
            </div> :

          <div data-ev-id="ev_e2e19bd668" className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {dashboardStats.recentAlbums.map((album) =>
            <div data-ev-id="ev_ef0b708701"
            key={album.id}
            onClick={() => setActiveSubTab('albums')}
            className="bg-surface border border-border rounded-xl p-4 hover:border-primary/30 transition-colors cursor-pointer">

                  <div data-ev-id="ev_19e6414a49" className="aspect-square bg-muted rounded-lg mb-3 flex items-center justify-center overflow-hidden">
                    {album.coverUrl ?
                <img data-ev-id="ev_751d7890e2"
                src={album.coverUrl}
                alt={album.title}
                className="w-full h-full object-cover" /> :


                <Disc3 className="w-12 h-12 text-text-muted" />
                }
                  </div>
                  <p data-ev-id="ev_8e085f79e3" className="text-text font-medium truncate">{album.title}</p>
                  <p data-ev-id="ev_c81d322b8a" className="text-text-muted text-sm truncate">{album.artist || 'Unbekannter Künstler'}</p>
                  {album.release_year &&
              <p data-ev-id="ev_a49f8bff87" className="text-text-subtle text-xs mt-1">{album.release_year}</p>
              }
                </div>
            )}
            </div>
          }
        </section>

        {/* Quick Actions */}
        <section data-ev-id="ev_60cc9ecff2">
          <h3 data-ev-id="ev_065adc9b62" className="flex items-center gap-2 text-lg font-semibold text-text mb-4">
            Schnellaktionen
          </h3>
          <div data-ev-id="ev_c1cb8e0972" className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <button data-ev-id="ev_9adb8a7c8a"
            onClick={() => setActiveSubTab('albums')}
            className="bg-surface border border-border rounded-xl p-4 flex items-center gap-3 hover:border-primary/30 transition-colors text-left">

              <div data-ev-id="ev_4a6bb13c4e" className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
                <Disc3 className="w-5 h-5 text-primary" />
              </div>
              <div data-ev-id="ev_0fc8c86b8d">
                <p data-ev-id="ev_6ffe5ba089" className="text-text font-medium">Neues Album</p>
                <p data-ev-id="ev_156e940b8c" className="text-text-muted text-sm">Album erstellen & verwalten</p>
              </div>
            </button>
            <button data-ev-id="ev_ad624f2a5b"
            onClick={() => setActiveSubTab('tracks')}
            className="bg-surface border border-border rounded-xl p-4 flex items-center gap-3 hover:border-primary/30 transition-colors text-left">

              <div data-ev-id="ev_284620339c" className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
                <Music className="w-5 h-5 text-primary" />
              </div>
              <div data-ev-id="ev_04edcdfc49">
                <p data-ev-id="ev_259ac594d3" className="text-text font-medium">Titel verwalten</p>
                <p data-ev-id="ev_adff195cd9" className="text-text-muted text-sm">Tracks bearbeiten & zuordnen</p>
              </div>
            </button>
            <button data-ev-id="ev_52e8976baf"
            onClick={() => setActiveSubTab('permissions')}
            className="bg-surface border border-border rounded-xl p-4 flex items-center gap-3 hover:border-primary/30 transition-colors text-left">

              <div data-ev-id="ev_d66da727b1" className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
                <Users className="w-5 h-5 text-primary" />
              </div>
              <div data-ev-id="ev_8b7efe06df">
                <p data-ev-id="ev_638971d3bd" className="text-text font-medium">Berechtigungen</p>
                <p data-ev-id="ev_5cee8d6b91" className="text-text-muted text-sm">Nutzerrechte einsehen</p>
              </div>
            </button>
          </div>
        </section>
      </div> :
      activeSubTab === 'requests' ?
      <div data-ev-id="ev_1b20516c4e" className="flex flex-col gap-8">
          {/* Pending Requests */}
          <section data-ev-id="ev_7932b0a582">
            <h3 data-ev-id="ev_58dcaa0c1c" className="flex items-center gap-2 text-lg font-semibold text-text mb-4">
              <Clock className="w-5 h-5 text-primary" />
              Ausstehende Anfragen
              {pendingRequests.length > 0 &&
            <span data-ev-id="ev_c50b8d503d" className="text-text-muted font-normal">({pendingRequests.length})</span>
            }
            </h3>

            {pendingRequests.length === 0 ?
          <div data-ev-id="ev_8388913409" className="bg-surface border border-border rounded-xl p-8 text-center text-text-muted">
                <CheckCircle className="w-12 h-12 mx-auto mb-3 text-primary/50" />
                Keine ausstehenden Anfragen.
              </div> :

          <div data-ev-id="ev_d9de813750" className="grid gap-4">
                {pendingRequests.map((request) =>
            <div data-ev-id="ev_8171cf13d4"
            key={request.id}
            className="bg-surface border border-border rounded-xl p-6 hover:border-primary/30 transition-colors">

                    <div data-ev-id="ev_795ca40e91" className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div data-ev-id="ev_e93d5c68fa" className="flex-1">
                        <div data-ev-id="ev_67a263168f" className="flex items-center gap-3 mb-2">
                          <div data-ev-id="ev_77bf79c602" className="w-10 h-10 bg-primary/10 rounded-full flex items-center justify-center">
                            <span data-ev-id="ev_5c9fce1767" className="text-primary font-semibold">
                              {(request.profile?.full_name || request.profile?.email || 'U').
                        charAt(0).
                        toUpperCase()}
                            </span>
                          </div>
                          <div data-ev-id="ev_69ca229e6a">
                            <h4 data-ev-id="ev_37afa6290e" className="font-medium text-text">
                              {request.profile?.full_name || 'Unbekannt'}
                            </h4>
                            <p data-ev-id="ev_496a95bf64" className="text-text-muted text-sm">{request.profile?.email}</p>
                          </div>
                        </div>
                        <div data-ev-id="ev_e7ca0cf1f7" className="flex items-center gap-2 mt-2">
                          <span data-ev-id="ev_0803f1cc11"
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium ${
                    request.request_type === 'upload' ?
                    'bg-primary/10 text-primary' :
                    'bg-muted text-text-muted'}`
                    }>

                            {request.request_type === 'upload' ?
                      <>
                                <Upload className="w-3 h-3" /> Anhören & Hochladen
                              </> :

                      <>
                                <Volume2 className="w-3 h-3" /> Nur anhören
                              </>
                      }
                          </span>
                        </div>
                        {request.message &&
                  <p data-ev-id="ev_f11b31c1d6" className="text-text-muted text-sm bg-muted rounded-lg p-3 mt-3">
                            "{request.message}"
                          </p>
                  }
                        <p data-ev-id="ev_1188481df5" className="text-text-subtle text-xs mt-2">
                          Angefragt am{' '}
                          {new Date(request.created_at).toLocaleDateString('de-DE', {
                      day: '2-digit',
                      month: '2-digit',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit'
                    })}
                        </p>
                      </div>

                      <div data-ev-id="ev_d2854fc35b" className="flex items-center gap-3">
                        <button data-ev-id="ev_8b6113c1d2"
                  onClick={() => handleApproveRequest(request)}
                  disabled={actionLoading === request.id}
                  className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary-muted transition-colors disabled:opacity-50">

                          {actionLoading === request.id ?
                    <Loader2 className="w-4 h-4 animate-spin" /> :

                    <CheckCircle className="w-4 h-4" />
                    }
                          Genehmigen
                        </button>
                        <button data-ev-id="ev_1ada60a15d"
                  onClick={() => handleDenyRequest(request)}
                  disabled={actionLoading === request.id}
                  className="flex items-center gap-2 px-4 py-2 bg-surface border border-border text-text-muted rounded-lg hover:border-destructive hover:text-destructive transition-colors disabled:opacity-50">

                          <XCircle className="w-4 h-4" />
                          Ablehnen
                        </button>
                      </div>
                    </div>
                  </div>
            )}
              </div>
          }
          </section>

          {/* Processed Requests */}
          {processedRequests.length > 0 &&
        <section data-ev-id="ev_ffa5d53b41">
              <h3 data-ev-id="ev_313ba10162" className="flex items-center gap-2 text-lg font-semibold text-text mb-4">
                <CheckCircle className="w-5 h-5 text-text-muted" />
                Bearbeitete Anfragen
                <span data-ev-id="ev_7186b12743" className="text-text-muted font-normal">({processedRequests.length})</span>
              </h3>

              <div data-ev-id="ev_0403651831" className="grid gap-3">
                {processedRequests.map((request) =>
            <div data-ev-id="ev_73e20ce9b5"
            key={request.id}
            className="bg-surface border border-border rounded-xl p-4 flex items-center justify-between">

                    <div data-ev-id="ev_c3d43e8fdd" className="flex items-center gap-3">
                      <div data-ev-id="ev_03247c182f" className="w-8 h-8 bg-muted rounded-full flex items-center justify-center">
                        <span data-ev-id="ev_9be5bd5b74" className="text-text-muted text-sm font-semibold">
                          {(request.profile?.full_name || request.profile?.email || 'U').
                    charAt(0).
                    toUpperCase()}
                        </span>
                      </div>
                      <div data-ev-id="ev_db3cba03a6">
                        <p data-ev-id="ev_b34c213ea9" className="text-text text-sm font-medium">
                          {request.profile?.full_name || request.profile?.email || 'Unbekannt'}
                        </p>
                        <p data-ev-id="ev_651e8dc60c" className="text-text-subtle text-xs">
                          {request.request_type === 'upload' ? 'Anhören & Hochladen' : 'Nur anhören'}
                        </p>
                      </div>
                    </div>
                    <span data-ev-id="ev_790ea13776"
              className={`px-2 py-1 rounded text-xs font-medium ${
              request.status === 'approved' ?
              'bg-primary/10 text-primary' :
              'bg-destructive/10 text-destructive'}`
              }>

                      {request.status === 'approved' ? 'Genehmigt' : 'Abgelehnt'}
                    </span>
                  </div>
            )}
              </div>
            </section>
        }
        </div> :
      activeSubTab === 'permissions' ?
      <div data-ev-id="ev_0dfe1da278">
          <h3 data-ev-id="ev_62f0b6c50a" className="flex items-center gap-2 text-lg font-semibold text-text mb-4">
            <User className="w-5 h-5 text-primary" />
            Benutzerberechtigungen
            <span data-ev-id="ev_f5e83e521e" className="text-text-muted font-normal">({permissions.length})</span>
          </h3>

          {permissions.length === 0 ?
        <div data-ev-id="ev_1976a54723" className="bg-surface border border-border rounded-xl p-8 text-center text-text-muted">
              <User className="w-12 h-12 mx-auto mb-3 opacity-50" />
              Keine Berechtigungen vergeben.
            </div> :

        <div data-ev-id="ev_7915bb366a" className="bg-surface border border-border rounded-xl overflow-hidden">
              <table data-ev-id="ev_a08e522720" className="w-full">
                <thead data-ev-id="ev_1ea475a67c" className="bg-muted">
                  <tr data-ev-id="ev_d9a228c5ae">
                    <th data-ev-id="ev_3873b8136f" className="text-left px-4 py-3 text-text-muted text-sm font-medium">Benutzer</th>
                    <th data-ev-id="ev_f305a0617f" className="text-center px-4 py-3 text-text-muted text-sm font-medium">Anhören</th>
                    <th data-ev-id="ev_eced9f38e6" className="text-center px-4 py-3 text-text-muted text-sm font-medium">Hochladen</th>
                    <th data-ev-id="ev_b6f120de6d" className="text-right px-4 py-3 text-text-muted text-sm font-medium">Aktionen</th>
                  </tr>
                </thead>
                <tbody data-ev-id="ev_8906bf20ec" className="divide-y divide-border">
                  {permissions.map((perm) =>
              <tr data-ev-id="ev_d4ea24206d" key={perm.id} className="hover:bg-muted/50 transition-colors">
                      <td data-ev-id="ev_8b89c4a94d" className="px-4 py-3">
                        <div data-ev-id="ev_459f09d094" className="flex items-center gap-3">
                          <div data-ev-id="ev_7731cd92a5" className="w-8 h-8 bg-primary/10 rounded-full flex items-center justify-center">
                            <span data-ev-id="ev_f2a6ee754b" className="text-primary text-sm font-semibold">
                              {(perm.profile?.full_name || perm.profile?.email || 'U').
                        charAt(0).
                        toUpperCase()}
                            </span>
                          </div>
                          <div data-ev-id="ev_35b11880ac">
                            <p data-ev-id="ev_0dfc36584b" className="text-text text-sm font-medium">
                              {perm.profile?.full_name || 'Unbekannt'}
                            </p>
                            <p data-ev-id="ev_f9beab1962" className="text-text-subtle text-xs">{perm.profile?.email}</p>
                          </div>
                        </div>
                      </td>
                      <td data-ev-id="ev_765eb3a06f" className="px-4 py-3 text-center">
                        <button data-ev-id="ev_69d40f637e"
                  onClick={() => handleTogglePermission(perm, 'can_listen')}
                  disabled={actionLoading === `${perm.id}-can_listen`}
                  className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                  perm.can_listen ?
                  'bg-primary text-primary-foreground' :
                  'bg-muted text-text-muted hover:bg-muted/80'}`
                  }>

                          {actionLoading === `${perm.id}-can_listen` ?
                    <Loader2 className="w-4 h-4 animate-spin" /> :

                    <Volume2 className="w-4 h-4" />
                    }
                        </button>
                      </td>
                      <td data-ev-id="ev_46ecdef484" className="px-4 py-3 text-center">
                        <button data-ev-id="ev_bfd794c303"
                  onClick={() => handleTogglePermission(perm, 'can_upload')}
                  disabled={actionLoading === `${perm.id}-can_upload` || !perm.can_listen}
                  className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                  perm.can_upload ?
                  'bg-primary text-primary-foreground' :
                  'bg-muted text-text-muted hover:bg-muted/80'} ${
                  !perm.can_listen ? 'opacity-50 cursor-not-allowed' : ''}`}>

                          {actionLoading === `${perm.id}-can_upload` ?
                    <Loader2 className="w-4 h-4 animate-spin" /> :

                    <Upload className="w-4 h-4" />
                    }
                        </button>
                      </td>
                      <td data-ev-id="ev_33c82e6fc0" className="px-4 py-3 text-right">
                        <button data-ev-id="ev_053a0b58a8"
                  onClick={() => handleDeletePermission(perm)}
                  disabled={actionLoading === perm.id}
                  className="p-2 text-text-muted hover:text-destructive hover:bg-destructive/10 rounded-lg transition-colors"
                  title="Berechtigungen entfernen">

                          {actionLoading === perm.id ?
                    <Loader2 className="w-4 h-4 animate-spin" /> :

                    <Trash2 className="w-4 h-4" />
                    }
                        </button>
                      </td>
                    </tr>
              )}
                </tbody>
              </table>
            </div>
        }
        </div> :
      activeSubTab === 'tracks' ?
      <div data-ev-id="ev_28da031158">
          <h3 data-ev-id="ev_e6be3c02ec" className="flex items-center gap-2 text-lg font-semibold text-text mb-4">
            <Music className="w-5 h-5 text-primary" />
            Musiktitel
            <span data-ev-id="ev_550050c1ac" className="text-text-muted font-normal">({tracks.length})</span>
          </h3>

          {tracks.length === 0 ?
        <div data-ev-id="ev_f7ffed2872" className="bg-surface border border-border rounded-xl p-8 text-center text-text-muted">
              <Music className="w-12 h-12 mx-auto mb-3 opacity-50" />
              Keine Musiktitel vorhanden.
            </div> :

        <div data-ev-id="ev_31c87fbfef" className="bg-surface border border-border rounded-xl overflow-hidden">
              <table data-ev-id="ev_d4e991fa5c" className="w-full">
                <thead data-ev-id="ev_7a2eb47b75" className="bg-muted">
                  <tr data-ev-id="ev_ac00310369">
                    <th data-ev-id="ev_1cddf39095" className="text-left px-4 py-3 text-text-muted text-sm font-medium">#</th>
                    <th data-ev-id="ev_5064075e8c" className="text-left px-4 py-3 text-text-muted text-sm font-medium">Titel</th>
                    <th data-ev-id="ev_f9e00b9b52" className="text-left px-4 py-3 text-text-muted text-sm font-medium">Künstler</th>
                    <th className="text-left px-4 py-3 text-text-muted text-sm font-medium hidden md:table-cell">Album</th>
                    <th data-ev-id="ev_7369a8568d" className="text-left px-4 py-3 text-text-muted text-sm font-medium">Hochgeladen von</th>
                    <th data-ev-id="ev_c69851d589" className="text-left px-4 py-3 text-text-muted text-sm font-medium">Datum</th>
                    <th data-ev-id="ev_740e6fce2f" className="text-right px-4 py-3 text-text-muted text-sm font-medium">Aktionen</th>
                  </tr>
                </thead>
                <tbody data-ev-id="ev_b7ac0f701c" className="divide-y divide-border">
                  {tracks.map((track, index) =>
              <tr data-ev-id="ev_a06cffd1b2" key={track.id} className="hover:bg-muted/50 transition-colors">
                      <td data-ev-id="ev_f3960b5dbc" className="px-4 py-3 text-text-muted text-sm">{index + 1}</td>
                      <td data-ev-id="ev_328d6bbb56" className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <button
                      onClick={() => handleTogglePlay(track)}
                      className="relative w-10 h-10 rounded-lg overflow-hidden flex-shrink-0 group/cover"
                      title={playingTrackId === track.id ? 'Pausieren' : 'Probehören'}>

                            {track.coverUrl ?
                      <img src={track.coverUrl} alt="" className="w-full h-full object-cover" /> :
                      <div className="w-full h-full bg-muted flex items-center justify-center"><Music className="w-4 h-4 text-text-muted" /></div>
                      }
                            <span className={`absolute inset-0 bg-black/50 flex items-center justify-center transition-opacity ${playingTrackId === track.id ? 'opacity-100' : 'opacity-0 group-hover/cover:opacity-100'}`}>
                              {playingTrackId === track.id ? <Pause className="w-4 h-4 text-white" /> : <Play className="w-4 h-4 text-white" />}
                            </span>
                          </button>
                          <p data-ev-id="ev_7b96cb1255" className={`text-sm font-medium ${playingTrackId === track.id ? 'text-primary' : 'text-text'}`}>{track.title}</p>
                        </div>
                      </td>
                      <td data-ev-id="ev_90a44a1f78" className="px-4 py-3 text-text-muted text-sm">
                        {track.artist || '-'}
                      </td>
                      <td className="px-4 py-3 text-text-muted text-sm hidden md:table-cell">
                        {albums.find((a) => a.id === track.album_id)?.title ?? '-'}
                        {track.album_id && track.track_number ? <span className="text-text-subtle"> · Nr. {track.track_number}</span> : null}
                      </td>
                      <td data-ev-id="ev_8cddbb90e7" className="px-4 py-3">
                        <p data-ev-id="ev_3ba3db3469" className="text-text-muted text-sm">
                          {track.uploader?.full_name || track.uploader?.email || 'Unbekannt'}
                        </p>
                      </td>
                      <td data-ev-id="ev_41b4578e66" className="px-4 py-3 text-text-subtle text-sm">
                        {new Date(track.created_at).toLocaleDateString('de-DE')}
                      </td>
                      <td data-ev-id="ev_2ef97d8b59" className="px-4 py-3">
                        <div data-ev-id="ev_906724416d" className="flex items-center justify-end gap-1">
                          <button
                    onClick={() => openTrackEditor(track)}
                    className="p-2 text-text-muted hover:text-primary hover:bg-primary/10 rounded-lg transition-colors"
                    title="Bearbeiten">
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button data-ev-id="ev_901d17b0be"
                    onClick={() => handleDownloadTrack(track)}
                    disabled={actionLoading === `download-${track.id}`}
                    className="p-2 text-text-muted hover:text-primary hover:bg-primary/10 rounded-lg transition-colors"
                    title="Herunterladen">
                            {actionLoading === `download-${track.id}` ?
                      <Loader2 className="w-4 h-4 animate-spin" /> :
                      <Download className="w-4 h-4" />
                      }
                          </button>
                          <button data-ev-id="ev_376553f5b8"
                    onClick={() => handleDeleteTrack(track)}
                    disabled={actionLoading === track.id}
                    className="p-2 text-text-muted hover:text-destructive hover:bg-destructive/10 rounded-lg transition-colors"
                    title="Löschen">
                            {actionLoading === track.id ?
                      <Loader2 className="w-4 h-4 animate-spin" /> :
                      <Trash2 className="w-4 h-4" />
                      }
                          </button>
                        </div>
                      </td>
                    </tr>
              )}
                </tbody>
              </table>
            </div>
        }
        </div> :
      <div data-ev-id="ev_110d7a5f11">
          <h3 data-ev-id="ev_3d7d21d20a" className="flex items-center gap-2 text-lg font-semibold text-text mb-4">
            <Disc3 className="w-5 h-5 text-primary" />
            Alben
            <span data-ev-id="ev_5edf4ccdcc" className="text-text-muted font-normal">({albums.length})</span>
          </h3>

          {albums.length === 0 ?
        <div data-ev-id="ev_8b9802898c" className="bg-surface border border-border rounded-xl p-8 text-center text-text-muted">
              <Disc3 className="w-12 h-12 mx-auto mb-3 opacity-50" />
              Keine Alben vorhanden.
            </div> :

        <div data-ev-id="ev_75a95c915a" className="bg-surface border border-border rounded-xl overflow-hidden">
              <table data-ev-id="ev_a067d6cbe2" className="w-full">
                <thead data-ev-id="ev_3a97faecff" className="bg-muted">
                  <tr data-ev-id="ev_f24fe29d3e">
                    <th data-ev-id="ev_3e74334e39" className="text-left px-4 py-3 text-text-muted text-sm font-medium">#</th>
                    <th data-ev-id="ev_06149ffb3c" className="text-left px-4 py-3 text-text-muted text-sm font-medium">Album</th>
                    <th data-ev-id="ev_6ea86f8fc9" className="text-left px-4 py-3 text-text-muted text-sm font-medium">Künstler</th>
                    <th data-ev-id="ev_fc727abb64" className="text-left px-4 py-3 text-text-muted text-sm font-medium">Jahr</th>
                    <th data-ev-id="ev_a46fd4faff" className="text-left px-4 py-3 text-text-muted text-sm font-medium">Titel</th>
                    <th data-ev-id="ev_0556e742ac" className="text-left px-4 py-3 text-text-muted text-sm font-medium">Erstellt</th>
                    <th data-ev-id="ev_2038fd5456" className="text-right px-4 py-3 text-text-muted text-sm font-medium">Aktionen</th>
                  </tr>
                </thead>
                <tbody data-ev-id="ev_9a7c79ed42" className="divide-y divide-border">
                  {albums.map((album, index) =>
              <tr data-ev-id="ev_74337b4cce" key={album.id} className="hover:bg-muted/50 transition-colors">
                      <td data-ev-id="ev_a0d5c9bcbb" className="px-4 py-3 text-text-muted text-sm">{index + 1}</td>
                      <td data-ev-id="ev_10d6665446" className="px-4 py-3">
                        <div data-ev-id="ev_75628e0e63" className="flex items-center gap-3">
                          {album.coverUrl ?
                    <img src={album.coverUrl} alt={album.title} className="w-12 h-12 rounded-lg object-cover flex-shrink-0 border border-border" /> :
                    <div data-ev-id="ev_204f83b16b"
                    className="w-12 h-12 rounded-lg flex items-center justify-center flex-shrink-0"
                    style={{
                      background: `linear-gradient(135deg, hsl(${album.title.charCodeAt(0) * 7 % 360}, 70%, 60%), hsl(${(album.title.charCodeAt(0) * 7 + 40) % 360}, 70%, 45%))`
                    }}>

                              <Disc3 className="w-5 h-5 text-white/90" />
                            </div>
                    }
                          <div className="min-w-0">
                            <p data-ev-id="ev_6a6a9bcc10" className="text-text text-sm font-medium">{album.title}</p>
                            {album.description && <p className="text-xs text-text-muted truncate max-w-xs">{album.description}</p>}
                          </div>
                        </div>
                      </td>
                      <td data-ev-id="ev_05c15ce6e3" className="px-4 py-3 text-text-muted text-sm">
                        {album.artist || '-'}
                      </td>
                      <td data-ev-id="ev_c1461b6f7d" className="px-4 py-3 text-text-muted text-sm">
                        {album.release_year || '-'}
                      </td>
                      <td data-ev-id="ev_d51aac20ba" className="px-4 py-3 text-text-muted text-sm">
                        {album.trackCount} Titel
                      </td>
                      <td data-ev-id="ev_3ca8f192a3" className="px-4 py-3 text-text-subtle text-sm">
                        {new Date(album.created_at).toLocaleDateString('de-DE')}
                      </td>
                      <td data-ev-id="ev_3b6e8205a5" className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                        <button
                  onClick={() => openAlbumEditor(album)}
                  className="p-2 text-text-muted hover:text-primary hover:bg-primary/10 rounded-lg transition-colors"
                  title="Bearbeiten">
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                  onClick={() => {setCoverTargetAlbum(album);coverInputRef.current?.click();}}
                  disabled={actionLoading === `cover-${album.id}`}
                  className="p-2 text-text-muted hover:text-primary hover:bg-primary/10 rounded-lg transition-colors"
                  title="Cover hochladen">
                          {actionLoading === `cover-${album.id}` ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImagePlus className="w-4 h-4" />}
                        </button>
                        {album.cover_image_path &&
                  <button
                    onClick={() => handleRemoveAlbumCover(album)}
                    disabled={actionLoading === `cover-${album.id}`}
                    className="p-2 text-text-muted hover:text-destructive hover:bg-destructive/10 rounded-lg transition-colors"
                    title="Cover entfernen">
                            <ImageOff className="w-4 h-4" />
                          </button>
                  }
                        <button data-ev-id="ev_a3287e7e83"
                  onClick={async () => {
                    if (!supabase) return;
                    const confirmed = window.confirm(
                      `Möchten Sie das Album "${album.title}" wirklich löschen? Die Titel werden nicht gelöscht.`
                    );
                    if (!confirmed) return;
                    setActionLoading(album.id);
                    try {
                      const { error: detachError } = await supabase.
                      from('music_tracks').
                      update({ album_id: null, track_number: null }).
                      eq('album_id', album.id);
                      if (detachError) throw detachError;
                      const { error: deleteError } = await supabase.from('music_albums').delete().eq('id', album.id);
                      if (deleteError) throw deleteError;
                      // Only delete covers uploaded for the album, not covers borrowed from a track
                      if (album.cover_image_path?.startsWith('album-covers/')) {
                        await supabase.storage.from('music').remove([album.cover_image_path]);
                      }
                      setMessage({ type: 'success', text: `Album "${album.title}" wurde gelöscht.` });
                      refreshAll();
                    } catch (err) {
                      setMessage({ type: 'error', text: 'Fehler beim Löschen.' });
                    } finally {
                      setActionLoading(null);
                    }
                  }}
                  disabled={actionLoading === album.id}
                  className="p-2 text-text-muted hover:text-destructive hover:bg-destructive/10 rounded-lg transition-colors"
                  title="Löschen">

                          {actionLoading === album.id ?
                    <Loader2 className="w-4 h-4 animate-spin" /> :

                    <Trash2 className="w-4 h-4" />
                    }
                        </button>
                        </div>
                      </td>
                    </tr>
              )}
                </tbody>
              </table>
            </div>
        }
        </div>
      }

      <input ref={coverInputRef} type="file" accept="image/*" className="hidden" onChange={handleAlbumCoverSelected} />

      {/* Titel bearbeiten */}
      {editingTrack &&
      <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={() => setEditingTrack(null)}>
          <div className="bg-surface border border-border rounded-xl w-full max-w-md p-5 space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-text">Titel bearbeiten</h3>
              <button onClick={() => setEditingTrack(null)} className="p-1.5 rounded-lg hover:bg-muted"><X className="w-5 h-5 text-text-muted" /></button>
            </div>
            <label className="block text-sm text-text">Titel
              <input value={trackFormData.title} onChange={(e) => setTrackFormData({ ...trackFormData, title: e.target.value })} className="mt-1 w-full px-3 py-2 bg-muted rounded-lg border border-border focus:border-primary focus:outline-none" />
            </label>
            <label className="block text-sm text-text">Künstler
              <input value={trackFormData.artist} onChange={(e) => setTrackFormData({ ...trackFormData, artist: e.target.value })} className="mt-1 w-full px-3 py-2 bg-muted rounded-lg border border-border focus:border-primary focus:outline-none" />
            </label>
            <div className="grid grid-cols-3 gap-3">
              <label className="block text-sm text-text col-span-2">Album
                <select value={trackFormData.album_id} onChange={(e) => setTrackFormData({ ...trackFormData, album_id: e.target.value })} className="mt-1 w-full px-3 py-2 bg-muted rounded-lg border border-border focus:border-primary focus:outline-none">
                  <option value="">– kein Album –</option>
                  {albums.map((a) => <option key={a.id} value={a.id}>{a.title}</option>)}
                </select>
              </label>
              <label className="block text-sm text-text">Nr.
                <input type="number" min={1} disabled={!trackFormData.album_id} value={trackFormData.track_number} onChange={(e) => setTrackFormData({ ...trackFormData, track_number: e.target.value })} className="mt-1 w-full px-3 py-2 bg-muted rounded-lg border border-border focus:border-primary focus:outline-none disabled:opacity-50" />
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setEditingTrack(null)} className="px-4 py-2 rounded-lg bg-muted text-text text-sm">Abbrechen</button>
              <button onClick={handleSaveTrack} disabled={actionLoading === `track-save-${editingTrack.id}`} className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm flex items-center gap-2 disabled:opacity-50">
                {actionLoading === `track-save-${editingTrack.id}` ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Speichern
              </button>
            </div>
          </div>
        </div>
      }

      {/* Album bearbeiten */}
      {editingAlbumId &&
      <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={() => setEditingAlbumId(null)}>
          <div className="bg-surface border border-border rounded-xl w-full max-w-md p-5 space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-text">Album bearbeiten</h3>
              <button onClick={() => setEditingAlbumId(null)} className="p-1.5 rounded-lg hover:bg-muted"><X className="w-5 h-5 text-text-muted" /></button>
            </div>
            <label className="block text-sm text-text">Titel
              <input value={albumFormData.title} onChange={(e) => setAlbumFormData({ ...albumFormData, title: e.target.value })} className="mt-1 w-full px-3 py-2 bg-muted rounded-lg border border-border focus:border-primary focus:outline-none" />
            </label>
            <div className="grid grid-cols-3 gap-3">
              <label className="block text-sm text-text col-span-2">Künstler
                <input value={albumFormData.artist} onChange={(e) => setAlbumFormData({ ...albumFormData, artist: e.target.value })} className="mt-1 w-full px-3 py-2 bg-muted rounded-lg border border-border focus:border-primary focus:outline-none" />
              </label>
              <label className="block text-sm text-text">Jahr
                <input type="number" value={albumFormData.release_year} onChange={(e) => setAlbumFormData({ ...albumFormData, release_year: e.target.value })} className="mt-1 w-full px-3 py-2 bg-muted rounded-lg border border-border focus:border-primary focus:outline-none" />
              </label>
            </div>
            <label className="block text-sm text-text">Beschreibung
              <textarea rows={3} value={albumFormData.description} onChange={(e) => setAlbumFormData({ ...albumFormData, description: e.target.value })} className="mt-1 w-full px-3 py-2 bg-muted rounded-lg border border-border focus:border-primary focus:outline-none resize-none" />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setEditingAlbumId(null)} className="px-4 py-2 rounded-lg bg-muted text-text text-sm">Abbrechen</button>
              <button onClick={handleSaveAlbum} disabled={actionLoading === `album-save-${editingAlbumId}`} className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm flex items-center gap-2 disabled:opacity-50">
                {actionLoading === `album-save-${editingAlbumId}` ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Speichern
              </button>
            </div>
          </div>
        </div>
      }

      {activeSubTab === 'stats' &&
        <AdminStats tracks={tracks.map(t => ({
          id: t.id,
          title: t.title,
          artist: t.artist,
          file_path: t.file_path,
          cover_image_path: t.cover_image_path ?? null,
          sort_order: t.sort_order,
          uploaded_by: t.uploaded_by,
          created_at: t.created_at,
          album_id: t.album_id,
          duration: null
        }) as MusicTrackType)} />
      }
    </div>);

}