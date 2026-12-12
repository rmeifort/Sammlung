import { useState, useEffect, useRef } from 'react';
import {
  Folder,
  Plus,
  Pencil,
  Trash2,
  Loader2,
  X,
  Check,
  AlertCircle,
  Image,
  GripVertical,
  LayoutDashboard,
  Images,
  TrendingUp,
  ArrowRight,
  Upload,
  ChevronDown,
  Star,
  Save } from
'lucide-react';
import { supabase } from '@/integrations/supabase/client';

interface Album {
  id: string;
  name: string;
  description: string | null;
  cover_photo_id: string | null;
  created_at: string;
  updated_at: string;
  photo_count?: number;
  cover_url?: string | null;
}

interface Photo {
  id: string;
  title: string | null;
  description?: string | null;
  file_name: string;
  file_path: string;
  album_id: string;
  created_at: string;
  sort_order: number;
  url?: string;
  albumName?: string;
}

/** Cover wie auf der Website: gewähltes Cover-Foto, sonst automatisch das erste Foto des Albums */
async function getAlbumCoverUrl(albumId: string, coverPhotoId: string | null): Promise<string | null> {
  if (!supabase) return null;
  let path: string | null = null;
  if (coverPhotoId) {
    const { data } = await supabase.from('photos').select('file_path').eq('id', coverPhotoId).maybeSingle();
    path = data?.file_path ?? null;
  }
  if (!path) {
    const { data } = await supabase.from('photos').select('file_path').eq('album_id', albumId).
    order('sort_order', { ascending: true }).order('created_at', { ascending: true }).limit(1).maybeSingle();
    path = data?.file_path ?? null;
  }
  if (!path) return null;
  const { data: urlData } = await supabase.storage.from('photos').createSignedUrl(path, 3600);
  return urlData?.signedUrl ?? null;
}

export default function PhotoAlbumManager() {
  const [activeSubTab, setActiveSubTab] = useState<'dashboard' | 'albums' | 'upload'>('dashboard');
  const [albums, setAlbums] = useState<Album[]>([]);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<{type: 'success' | 'error';text: string;} | null>(null);

  // Album management state
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selectingCoverId, setSelectingCoverId] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [albumPhotos, setAlbumPhotos] = useState<{id: string;file_path: string;title: string | null;sort_order: number;url?: string;}[]>([]);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');

  // Photo upload state
  const [selectedAlbumId, setSelectedAlbumId] = useState<string>('');
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [editingPhoto, setEditingPhoto] = useState<Photo | null>(null);
  const [photoForm, setPhotoForm] = useState({ title: '', description: '', album_id: '' });
  const [photoSaving, setPhotoSaving] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragCounterRef = useRef(0);

  // Photo reordering state
  const [draggedPhotoId, setDraggedPhotoId] = useState<string | null>(null);
  const [dragOverPhotoId, setDragOverPhotoId] = useState<string | null>(null);
  const [savingOrder, setSavingOrder] = useState(false);

  // Dashboard stats
  const [dashboardStats, setDashboardStats] = useState({
    totalAlbums: 0,
    totalPhotos: 0,
    recentAlbums: [] as (Album & {coverUrl?: string;})[],
    recentPhotos: [] as Photo[]
  });

  useEffect(() => {
    fetchAlbums();
    fetchDashboardStats();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (selectedAlbumId && activeSubTab === 'upload') {
      fetchPhotos();
    }
  }, [selectedAlbumId, activeSubTab]); // eslint-disable-line react-hooks/exhaustive-deps

  const fetchDashboardStats = async () => {
    if (!supabase) return;

    const { count: photosCount } = await supabase.
    from('photos').
    select('*', { count: 'exact', head: true });

    const { count: albumsCount } = await supabase.
    from('photo_albums').
    select('*', { count: 'exact', head: true });

    // Recent albums with covers and photo counts
    const { data: recentAlbumsData } = await supabase.
    from('photo_albums').
    select('*').
    order('created_at', { ascending: false }).
    limit(4);

    let recentAlbums: (Album & {coverUrl?: string;})[] = [];
    if (recentAlbumsData) {
      recentAlbums = await Promise.all(
        recentAlbumsData.map(async (album) => {
          const { count: photoCount } = await supabase.
          from('photos').
          select('*', { count: 'exact', head: true }).
          eq('album_id', album.id);

          const coverUrl = (await getAlbumCoverUrl(album.id, album.cover_photo_id)) ?? undefined;
          return { ...album, coverUrl, photo_count: photoCount || 0 };
        })
      );
    }

    // Recent photos
    const { data: recentPhotosData } = await supabase.
    from('photos').
    select('*, photo_albums(name)').
    order('created_at', { ascending: false }).
    limit(6);

    let recentPhotos: Photo[] = [];
    if (recentPhotosData) {
      recentPhotos = await Promise.all(
        recentPhotosData.map(async (photo: Photo & {photo_albums?: {name: string;};}) => {
          const { data: urlData } = await supabase.storage.
          from('photos').
          createSignedUrl(photo.file_path, 3600);
          return {
            ...photo,
            url: urlData?.signedUrl,
            albumName: photo.photo_albums?.name
          };
        })
      );
    }

    setDashboardStats({
      totalAlbums: albumsCount || 0,
      totalPhotos: photosCount || 0,
      recentAlbums,
      recentPhotos
    });
  };

  const fetchAlbums = async () => {
    if (!supabase) return;
    setLoading(true);

    const { data } = await supabase.
    from('photo_albums').
    select('*').
    order('created_at', { ascending: false });

    if (data) {
      const albumsWithDetails = await Promise.all(
        data.map(async (album) => {
          const { count } = await supabase.
          from('photos').
          select('*', { count: 'exact', head: true }).
          eq('album_id', album.id);

          const cover_url = await getAlbumCoverUrl(album.id, album.cover_photo_id);

          return { ...album, photo_count: count || 0, cover_url };
        })
      );
      setAlbums(albumsWithDetails);
      if (albumsWithDetails.length > 0 && !selectedAlbumId) {
        setSelectedAlbumId(albumsWithDetails[0].id);
      }
    }
    setLoading(false);
  };

  const fetchPhotos = async () => {
    if (!supabase || !selectedAlbumId) return;
    setLoading(true);

    const { data } = await supabase.
    from('photos').
    select('*').
    eq('album_id', selectedAlbumId).
    order('sort_order', { ascending: true });

    if (data) {
      const photosWithUrls = await Promise.all(
        data.map(async (photo) => {
          const { data: urlData } = await supabase.storage.
          from('photos').
          createSignedUrl(photo.file_path, 3600);
          return { ...photo, url: urlData?.signedUrl };
        })
      );
      setPhotos(photosWithUrls);
    }
    setLoading(false);
  };

  // Album CRUD functions
  const handleCreateAlbum = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !newName.trim()) return;

    setActionLoading('create');
    setMessage(null);

    try {
      const { error } = await supabase.from('photo_albums').insert({
        name: newName.trim(),
        description: newDescription.trim() || null
      });

      if (error) throw error;

      setMessage({ type: 'success', text: 'Album erfolgreich erstellt.' });
      setNewName('');
      setNewDescription('');
      setShowCreateForm(false);
      fetchAlbums();
      fetchDashboardStats();
    } catch (err) {
      setMessage({ type: 'error', text: 'Fehler beim Erstellen des Albums.' });
    } finally {
      setActionLoading(null);
    }
  };

  const handleEditAlbum = async (albumId: string) => {
    if (!supabase || !editName.trim()) return;

    setActionLoading(albumId);
    setMessage(null);

    try {
      const { error } = await supabase.
      from('photo_albums').
      update({
        name: editName.trim(),
        description: editDescription.trim() || null,
        updated_at: new Date().toISOString()
      }).
      eq('id', albumId);

      if (error) throw error;

      setMessage({ type: 'success', text: 'Album aktualisiert.' });
      setEditingId(null);
      fetchAlbums();
      fetchDashboardStats();
    } catch (err) {
      setMessage({ type: 'error', text: 'Fehler beim Aktualisieren.' });
    } finally {
      setActionLoading(null);
    }
  };

  const handleDeleteAlbum = async (album: Album) => {
    if (!supabase) return;

    setActionLoading(album.id);
    setMessage(null);

    try {
      // Get all photos in this album
      const { data: photosData } = await supabase.
      from('photos').
      select('file_path').
      eq('album_id', album.id);

      // Delete photos from storage
      if (photosData && photosData.length > 0) {
        const filePaths = photosData.map((p) => p.file_path);
        await supabase.storage.from('photos').remove(filePaths);
      }

      // Delete album (cascade deletes photos in db)
      const { error } = await supabase.
      from('photo_albums').
      delete().
      eq('id', album.id);

      if (error) throw error;

      setMessage({ type: 'success', text: `Album "${album.name}" gelöscht.` });
      setDeleteConfirmId(null);
      fetchAlbums();
      fetchDashboardStats();
    } catch (err) {
      setMessage({ type: 'error', text: 'Fehler beim Löschen.' });
    } finally {
      setActionLoading(null);
    }
  };

  const loadAlbumPhotos = async (albumId: string) => {
    if (!supabase) return;

    const { data } = await supabase.
    from('photos').
    select('id, file_path, title, sort_order').
    eq('album_id', albumId).
    order('sort_order', { ascending: true });

    if (data) {
      const photosWithUrls = await Promise.all(
        data.map(async (photo) => {
          const { data: urlData } = await supabase.storage.
          from('photos').
          createSignedUrl(photo.file_path, 3600);
          return { ...photo, url: urlData?.signedUrl || '' };
        })
      );
      setAlbumPhotos(photosWithUrls);
    } else {
      setAlbumPhotos([]);
    }
  };

  // Photo reordering functions
  const handlePhotoDragStart = (e: React.DragEvent, photoId: string) => {
    setDraggedPhotoId(photoId);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', photoId);
  };

  const handlePhotoDragOver = (e: React.DragEvent, photoId: string) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (draggedPhotoId && photoId !== draggedPhotoId) {
      setDragOverPhotoId(photoId);
    }
  };

  const handlePhotoDragLeave = () => {
    setDragOverPhotoId(null);
  };

  const handlePhotoDragEnd = () => {
    setDraggedPhotoId(null);
    setDragOverPhotoId(null);
  };

  const handlePhotoDrop = async (e: React.DragEvent, targetPhotoId: string) => {
    e.preventDefault();
    if (!draggedPhotoId || draggedPhotoId === targetPhotoId) {
      handlePhotoDragEnd();
      return;
    }

    const draggedIndex = photos.findIndex((p) => p.id === draggedPhotoId);
    const targetIndex = photos.findIndex((p) => p.id === targetPhotoId);

    if (draggedIndex === -1 || targetIndex === -1) {
      handlePhotoDragEnd();
      return;
    }

    // Reorder photos array
    const newPhotos = [...photos];
    const [draggedPhoto] = newPhotos.splice(draggedIndex, 1);
    newPhotos.splice(targetIndex, 0, draggedPhoto);

    // Update local state immediately for responsiveness
    setPhotos(newPhotos);
    handlePhotoDragEnd();

    // Save new order to database
    await savePhotoOrder(newPhotos);
  };

  const savePhotoOrder = async (orderedPhotos: Photo[]) => {
    if (!supabase) return;

    setSavingOrder(true);
    try {
      // Update sort_order for each photo
      const updates = orderedPhotos.map((photo, index) => ({
        id: photo.id,
        sort_order: index + 1
      }));

      const results = await Promise.all(updates.map((update) => supabase!.
      from('photos').
      update({ sort_order: update.sort_order }).
      eq('id', update.id)));
      const failed = results.find((r) => r.error);
      if (failed?.error) throw failed.error;

      setMessage({ type: 'success', text: 'Reihenfolge gespeichert.' });
    } catch (err) {
      setMessage({ type: 'error', text: 'Fehler beim Speichern der Reihenfolge.' });
      // Refresh to get correct order
      fetchPhotos();
    } finally {
      setSavingOrder(false);
    }
  };

  const handleSelectCover = async (albumId: string, photoId: string | null) => {
    if (!supabase) return;

    setActionLoading(`cover-${albumId}`);

    try {
      const { error } = await supabase.
      from('photo_albums').
      update({ cover_photo_id: photoId, updated_at: new Date().toISOString() }).
      eq('id', albumId);

      if (error) throw error;

      setMessage({ type: 'success', text: photoId ? 'Cover gesetzt.' : 'Cover entfernt.' });
      setSelectingCoverId(null);
      setAlbumPhotos([]);
      fetchAlbums();
      fetchDashboardStats();
    } catch (err) {
      setMessage({ type: 'error', text: 'Fehler beim Setzen des Covers.' });
    } finally {
      setActionLoading(null);
    }
  };

  // Photo upload functions
  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const validFiles = Array.from(e.target.files).filter((file) =>
      file.type.startsWith('image/')
      );
      setFiles(validFiles);
    }
  };

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current++;
    if (e.dataTransfer.items && e.dataTransfer.items.length > 0) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current--;
    if (dragCounterRef.current === 0) {
      setIsDragging(false);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    dragCounterRef.current = 0;

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const validFiles = Array.from(e.dataTransfer.files).filter((file) =>
      file.type.startsWith('image/')
      );
      setFiles(validFiles);
    }
  };

  const handleUpload = async () => {
    if (!supabase || !selectedAlbumId || files.length === 0) return;

    setUploading(true);
    setUploadProgress(0);
    setMessage(null);

    try {
      // Get current max sort_order for the album
      const { data: existingPhotos } = await supabase
        .from('photos')
        .select('sort_order')
        .eq('album_id', selectedAlbumId)
        .order('sort_order', { ascending: false })
        .limit(1);

      const nextSortOrder = (existingPhotos?.[0]?.sort_order ?? 0) + 1;

      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const ext = file.name.split('.').pop();
        const fileName = `${selectedAlbumId}/${Date.now()}_${i}.${ext}`;

        const { error: uploadError } = await supabase.storage.
        from('photos').
        upload(fileName, file);

        if (uploadError) throw uploadError;

        const { error: dbError } = await supabase.from('photos').insert({
          album_id: selectedAlbumId,
          file_path: fileName,
          file_name: file.name,
          title: file.name.replace(/\.[^.]+$/, ''),
          sort_order: nextSortOrder + i
        });

        if (dbError) throw dbError;

        setUploadProgress((i + 1) / files.length * 100);
      }

      setMessage({ type: 'success', text: `${files.length} Foto(s) hochgeladen.` });
      setFiles([]);
      if (fileInputRef.current) fileInputRef.current.value = '';
      fetchPhotos();
      fetchAlbums();
      fetchDashboardStats();
    } catch (err) {
      setMessage({ type: 'error', text: 'Fehler beim Hochladen.' });
    } finally {
      setUploading(false);
    }
  };

  const handleDeletePhoto = async (photo: Photo) => {
    if (!supabase) return;

    const confirmed = window.confirm(`Foto "${photo.file_name}" wirklich löschen?`);
    if (!confirmed) return;

    setDeletingId(photo.id);
    setMessage(null);

    try {
      await supabase.storage.from('photos').remove([photo.file_path]);
      const { error } = await supabase.from('photos').delete().eq('id', photo.id);
      if (error) throw error;

      setMessage({ type: 'success', text: 'Foto gelöscht.' });
      setPhotos((prev) => prev.filter((p) => p.id !== photo.id));
      fetchAlbums();
      fetchDashboardStats();
    } catch (err) {
      setMessage({ type: 'error', text: 'Fehler beim Löschen.' });
    } finally {
      setDeletingId(null);
    }
  };

  const openPhotoEditor = (photo: Photo) => {
    setEditingPhoto(photo);
    setPhotoForm({ title: photo.title ?? '', description: photo.description ?? '', album_id: photo.album_id });
  };

  /** Titel/Beschreibung speichern und ggf. in ein anderes Album verschieben */
  const handleSavePhoto = async () => {
    if (!supabase || !editingPhoto) return;
    setPhotoSaving(true);
    try {
      const moving = photoForm.album_id !== editingPhoto.album_id;
      const updates: Record<string, unknown> = {
        title: photoForm.title.trim() || null,
        description: photoForm.description.trim() || null
      };
      if (moving) {
        // ans Ende des Zielalbums
        const { data: last } = await supabase.from('photos').select('sort_order').eq('album_id', photoForm.album_id).
        order('sort_order', { ascending: false }).limit(1).maybeSingle();
        updates.album_id = photoForm.album_id;
        updates.sort_order = (last?.sort_order ?? -1) + 1;
      }
      const { error } = await supabase.from('photos').update(updates).eq('id', editingPhoto.id);
      if (error) throw error;
      if (moving) {
        // War das Foto Cover des alten Albums? Dann dort auf "automatisch" zurücksetzen
        const { error: coverError } = await supabase.from('photo_albums').
        update({ cover_photo_id: null, updated_at: new Date().toISOString() }).
        eq('id', editingPhoto.album_id).eq('cover_photo_id', editingPhoto.id);
        if (coverError) throw coverError;
      }
      const target = albums.find((a) => a.id === photoForm.album_id);
      setMessage({ type: 'success', text: moving ? `Foto nach „${target?.name ?? 'Album'}“ verschoben.` : 'Foto gespeichert.' });
      setEditingPhoto(null);
      fetchPhotos();
      fetchAlbums();
    } catch (err) {
      console.error('Photo save error:', err);
      setMessage({ type: 'error', text: `Foto konnte nicht gespeichert werden: ${err instanceof Error ? err.message : 'Unbekannter Fehler'}` });
    } finally {
      setPhotoSaving(false);
    }
  };

  const startEditing = (album: Album) => {
    setEditingId(album.id);
    setEditName(album.name);
    setEditDescription(album.description || '');
    setDeleteConfirmId(null);
    setSelectingCoverId(null);
  };

  const cancelAll = () => {
    setEditingId(null);
    setDeleteConfirmId(null);
    setSelectingCoverId(null);
    setAlbumPhotos([]);
  };

  const selectedAlbum = albums.find((a) => a.id === selectedAlbumId);

  if (loading && activeSubTab === 'dashboard') {
    return (
      <div data-ev-id="ev_a20e7bbc62" className="flex items-center justify-center py-16">
        <Loader2 className="w-8 h-8 text-primary animate-spin" />
      </div>);

  }

  return (
    <div data-ev-id="ev_e4426010e8" className="flex flex-col gap-6">
      {/* Sub-tabs */}
      <div data-ev-id="ev_8dd1d242a6" className="flex gap-2 border-b border-border pb-4 flex-wrap">
        <button data-ev-id="ev_d8d2f77af3"
        onClick={() => setActiveSubTab('dashboard')}
        className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors flex items-center gap-2 ${
        activeSubTab === 'dashboard' ?
        'bg-primary/10 text-primary' :
        'text-text-muted hover:text-text'}`
        }>

          <LayoutDashboard className="w-4 h-4" />
          Übersicht
        </button>
        <button data-ev-id="ev_7b8c57b71e"
        onClick={() => setActiveSubTab('albums')}
        className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors flex items-center gap-2 ${
        activeSubTab === 'albums' ?
        'bg-primary/10 text-primary' :
        'text-text-muted hover:text-text'}`
        }>

          <Folder className="w-4 h-4" />
          Alben verwalten ({albums.length})
        </button>
        <button data-ev-id="ev_e3f6a46a98"
        onClick={() => setActiveSubTab('upload')}
        className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors flex items-center gap-2 ${
        activeSubTab === 'upload' ?
        'bg-primary/10 text-primary' :
        'text-text-muted hover:text-text'}`
        }>

          <Upload className="w-4 h-4" />
          Fotos hochladen
        </button>
      </div>

      {/* Message */}
      {message &&
      <div data-ev-id="ev_686fb5863d"
      className={`p-4 rounded-lg flex items-start gap-3 ${
      message.type === 'success' ?
      'bg-primary/10 border border-primary/30 text-primary' :
      'bg-destructive/10 border border-destructive/30 text-destructive'}`
      }>

          {message.type === 'error' && <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />}
          {message.type === 'success' && <Check className="w-5 h-5 flex-shrink-0 mt-0.5" />}
          <span data-ev-id="ev_5feda4cdb8">{message.text}</span>
        </div>
      }

      {/* Dashboard View */}
      {activeSubTab === 'dashboard' &&
      <div data-ev-id="ev_5d245c7eb1" className="flex flex-col gap-6">
          {/* Stats Cards */}
          <div data-ev-id="ev_0261bc17a6" className="grid grid-cols-2 gap-4">
            <div data-ev-id="ev_85a42a9e66" className="bg-surface border border-border rounded-xl p-4">
              <div data-ev-id="ev_c029e7515e" className="flex items-center gap-3">
                <div data-ev-id="ev_cf62813ff1" className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
                  <Folder className="w-5 h-5 text-primary" />
                </div>
                <div data-ev-id="ev_fa9382c410">
                  <p data-ev-id="ev_f37357aac4" className="text-2xl font-bold text-text">{dashboardStats.totalAlbums}</p>
                  <p data-ev-id="ev_9d8ec9d794" className="text-text-muted text-sm">Alben</p>
                </div>
              </div>
            </div>
            <div data-ev-id="ev_7bb5dbd29f" className="bg-surface border border-border rounded-xl p-4">
              <div data-ev-id="ev_d3c805da79" className="flex items-center gap-3">
                <div data-ev-id="ev_56f0e2d005" className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
                  <Images className="w-5 h-5 text-primary" />
                </div>
                <div data-ev-id="ev_1c2fedcb0c">
                  <p data-ev-id="ev_8e58d436a7" className="text-2xl font-bold text-text">{dashboardStats.totalPhotos}</p>
                  <p data-ev-id="ev_fc0783556e" className="text-text-muted text-sm">Fotos gesamt</p>
                </div>
              </div>
            </div>
          </div>

          {/* Recent Albums */}
          <section data-ev-id="ev_8601f7d02c">
            <div data-ev-id="ev_9b7f85b4ba" className="flex items-center justify-between mb-4">
              <h3 data-ev-id="ev_b0a5565838" className="flex items-center gap-2 text-lg font-semibold text-text">
                <TrendingUp className="w-5 h-5 text-primary" />
                Neueste Alben
              </h3>
              <button data-ev-id="ev_9150b73108"
            onClick={() => setActiveSubTab('albums')}
            className="text-primary text-sm hover:underline flex items-center gap-1">

                Alle anzeigen <ArrowRight className="w-4 h-4" />
              </button>
            </div>
            {dashboardStats.recentAlbums.length === 0 ?
          <div data-ev-id="ev_b38658d9e8" className="bg-surface border border-border rounded-xl p-6 text-center text-text-muted">
                <Folder className="w-10 h-10 mx-auto mb-2 opacity-50" />
                <p data-ev-id="ev_7ab039f0f8">Noch keine Alben vorhanden</p>
              </div> :

          <div data-ev-id="ev_fd9785be3f" className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {dashboardStats.recentAlbums.map((album) =>
            <div data-ev-id="ev_deda1e6081"
            key={album.id}
            onClick={() => setActiveSubTab('albums')}
            className="bg-surface border border-border rounded-xl p-3 hover:border-primary/30 transition-colors cursor-pointer">

                    <div data-ev-id="ev_f37b28349a" className="aspect-square bg-muted rounded-lg mb-2 flex items-center justify-center overflow-hidden">
                      {album.coverUrl ?
                <img data-ev-id="ev_d74f314477"
                src={album.coverUrl}
                alt={album.name}
                className="w-full h-full object-cover" /> :


                <Image className="w-8 h-8 text-text-muted" />
                }
                    </div>
                    <p data-ev-id="ev_5745f4290f" className="text-text font-medium truncate text-sm">{album.name}</p>
                    <p data-ev-id="ev_d894feda6f" className="text-text-muted text-xs truncate">{album.photo_count || 0} Fotos</p>
                  </div>
            )}
              </div>
          }
          </section>

          {/* Recent Photos */}
          <section data-ev-id="ev_48c2f74858">
            <div data-ev-id="ev_4f75cac8d2" className="flex items-center justify-between mb-4">
              <h3 data-ev-id="ev_2738b8cfac" className="flex items-center gap-2 text-lg font-semibold text-text">
                <Images className="w-5 h-5 text-primary" />
                Neueste Fotos
              </h3>
              <button data-ev-id="ev_0ea387a1b6"
            onClick={() => setActiveSubTab('upload')}
            className="text-primary text-sm hover:underline flex items-center gap-1">

                Fotos hochladen <ArrowRight className="w-4 h-4" />
              </button>
            </div>
            {dashboardStats.recentPhotos.length === 0 ?
          <div data-ev-id="ev_4a97d5badd" className="bg-surface border border-border rounded-xl p-6 text-center text-text-muted">
                <Image className="w-10 h-10 mx-auto mb-2 opacity-50" />
                <p data-ev-id="ev_4d054a04c3">Noch keine Fotos vorhanden</p>
              </div> :

          <div data-ev-id="ev_f891edf8c5" className="grid grid-cols-2 md:grid-cols-3 gap-4">
                {dashboardStats.recentPhotos.map((photo) =>
            <div data-ev-id="ev_5fa6b34304"
            key={photo.id}
            className="bg-surface border border-border rounded-xl overflow-hidden">

                    <div data-ev-id="ev_733d861b8b" className="aspect-square bg-muted flex items-center justify-center overflow-hidden">
                      {photo.url ?
                <img data-ev-id="ev_6332b64174"
                src={photo.url}
                alt={photo.title || photo.file_name}
                className="w-full h-full object-cover" /> :


                <Image className="w-8 h-8 text-text-muted" />
                }
                    </div>
                    <div data-ev-id="ev_1b172dbbb2" className="p-2">
                      <p data-ev-id="ev_e594a66469" className="text-text text-sm font-medium truncate">
                        {photo.title || photo.file_name}
                      </p>
                      <p data-ev-id="ev_c4c9168ad6" className="text-text-muted text-xs truncate">
                        {photo.albumName || 'Kein Album'}
                      </p>
                    </div>
                  </div>
            )}
              </div>
          }
          </section>

          {/* Quick Actions */}
          <section data-ev-id="ev_d57c39d807">
            <h3 data-ev-id="ev_9d4627866e" className="flex items-center gap-2 text-lg font-semibold text-text mb-4">
              Schnellaktionen
            </h3>
            <div data-ev-id="ev_267a922c53" className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <button data-ev-id="ev_565358c3db"
            onClick={() => {
              setActiveSubTab('albums');
              setShowCreateForm(true);
            }}
            className="bg-surface border border-border rounded-xl p-4 flex items-center gap-3 hover:border-primary/30 transition-colors text-left">

                <div data-ev-id="ev_3a64ee3da9" className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
                  <Plus className="w-5 h-5 text-primary" />
                </div>
                <div data-ev-id="ev_5329f99f54">
                  <p data-ev-id="ev_042f873ddc" className="text-text font-medium">Neues Album</p>
                  <p data-ev-id="ev_f3b34d0746" className="text-text-muted text-sm">Album erstellen</p>
                </div>
              </button>
              <button data-ev-id="ev_7052534e60"
            onClick={() => setActiveSubTab('upload')}
            className="bg-surface border border-border rounded-xl p-4 flex items-center gap-3 hover:border-primary/30 transition-colors text-left">

                <div data-ev-id="ev_31f9b0cbcf" className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
                  <Upload className="w-5 h-5 text-primary" />
                </div>
                <div data-ev-id="ev_cce6df9943">
                  <p data-ev-id="ev_a06b6da5af" className="text-text font-medium">Fotos hochladen</p>
                  <p data-ev-id="ev_6ee787d867" className="text-text-muted text-sm">Neue Fotos hinzufügen</p>
                </div>
              </button>
              <button data-ev-id="ev_f8476ed27e"
            onClick={() => setActiveSubTab('albums')}
            className="bg-surface border border-border rounded-xl p-4 flex items-center gap-3 hover:border-primary/30 transition-colors text-left">

                <div data-ev-id="ev_c2b735e290" className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
                  <Folder className="w-5 h-5 text-primary" />
                </div>
                <div data-ev-id="ev_e93fe8682b">
                  <p data-ev-id="ev_6e71b47405" className="text-text font-medium">Alben verwalten</p>
                  <p data-ev-id="ev_1c2ed8de58" className="text-text-muted text-sm">Bearbeiten & organisieren</p>
                </div>
              </button>
            </div>
          </section>
        </div>
      }

      {/* Albums Management View */}
      {activeSubTab === 'albums' &&
      <div data-ev-id="ev_474da983f8" className="flex flex-col gap-6">
          {/* Header */}
          <div data-ev-id="ev_b597ab54a0" className="flex items-center justify-between">
            <div data-ev-id="ev_2e6ce7490e">
              <h2 data-ev-id="ev_70b49b825b" className="text-xl font-semibold text-text">Alben verwalten</h2>
              <p data-ev-id="ev_8083298dd5" className="text-text-muted text-sm mt-1">
                {albums.length} {albums.length === 1 ? 'Album' : 'Alben'} vorhanden
              </p>
            </div>
            {!showCreateForm &&
          <button data-ev-id="ev_4cf6c4c904"
          onClick={() => {
            setShowCreateForm(true);
            cancelAll();
          }}
          className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary-muted transition-colors font-medium">

                <Plus className="w-4 h-4" />
                Neues Album
              </button>
          }
          </div>

          {/* Create Form */}
          {showCreateForm &&
        <form data-ev-id="ev_59c435da7e" onSubmit={handleCreateAlbum} className="bg-surface border border-border rounded-xl p-6">
              <h3 data-ev-id="ev_e1faac6a62" className="font-semibold text-text mb-4 flex items-center gap-2">
                <Folder className="w-5 h-5 text-primary" />
                Neues Album erstellen
              </h3>
              <div data-ev-id="ev_b61d178d84" className="flex flex-col gap-4">
                <div data-ev-id="ev_6d95a5fa76">
                  <label data-ev-id="ev_d905a63cb6" className="block text-sm font-medium text-text mb-2">Albumname *</label>
                  <input data-ev-id="ev_b4ba04e04d"
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="w-full px-4 py-3 bg-input border border-border rounded-lg text-text focus:outline-none focus:ring-2 focus:ring-primary/50"
              placeholder="z.B. Urlaub 2024"
              autoFocus
              required />

                </div>
                <div data-ev-id="ev_7210c16595">
                  <label data-ev-id="ev_2be86991bb" className="block text-sm font-medium text-text mb-2">Beschreibung</label>
                  <textarea data-ev-id="ev_25eb72b02a"
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
              className="w-full px-4 py-3 bg-input border border-border rounded-lg text-text focus:outline-none focus:ring-2 focus:ring-primary/50 resize-none"
              placeholder="Beschreibung (optional)"
              rows={3} />

                </div>
                <div data-ev-id="ev_4314da2bb1" className="flex gap-3 pt-2">
                  <button data-ev-id="ev_6173aac716"
              type="button"
              onClick={() => {
                setShowCreateForm(false);
                setNewName('');
                setNewDescription('');
              }}
              className="px-4 py-2.5 bg-secondary text-text-muted rounded-lg hover:bg-surface-hover hover:text-text transition-colors">

                    Abbrechen
                  </button>
                  <button data-ev-id="ev_b7f57f4261"
              type="submit"
              disabled={actionLoading === 'create' || !newName.trim()}
              className="px-6 py-2.5 bg-primary text-primary-foreground rounded-lg hover:bg-primary-muted transition-colors disabled:opacity-50 flex items-center gap-2 font-medium">

                    {actionLoading === 'create' ?
                <><Loader2 className="w-4 h-4 animate-spin" /> Wird erstellt...</> :

                <><Plus className="w-4 h-4" /> Album erstellen</>
                }
                  </button>
                </div>
              </div>
            </form>
        }

          {/* Albums List */}
          {albums.length === 0 ?
        <div data-ev-id="ev_b82a97532d" className="bg-surface border border-border rounded-xl p-12 text-center">
              <Folder className="w-16 h-16 mx-auto mb-4 text-text-subtle" />
              <h3 data-ev-id="ev_f26749e7e3" className="text-lg font-medium text-text mb-2">Noch keine Alben</h3>
              <p data-ev-id="ev_e3da39c137" className="text-text-muted mb-6">Erstelle dein erstes Album.</p>
              {!showCreateForm &&
          <button data-ev-id="ev_a51c918704"
          onClick={() => setShowCreateForm(true)}
          className="inline-flex items-center gap-2 px-6 py-3 bg-primary text-primary-foreground rounded-lg hover:bg-primary-muted transition-colors font-medium">

                  <Plus className="w-5 h-5" />
                  Erstes Album erstellen
                </button>
          }
            </div> :

        <div data-ev-id="ev_9b54b302ae" className="flex flex-col gap-3">
              {albums.map((album) =>
          <div data-ev-id="ev_ad69d69f20"
          key={album.id}
          className="bg-surface border border-border rounded-xl overflow-hidden hover:border-primary/30 transition-colors">

                  {/* Cover Selection Mode */}
                  {selectingCoverId === album.id ?
            <div data-ev-id="ev_e41dd5e2df" className="p-4">
                      <div data-ev-id="ev_af6582e62a" className="flex items-center justify-between mb-3">
                        <h4 data-ev-id="ev_468ae6f85f" className="font-medium text-text">Cover-Foto auswählen</h4>
                        <button data-ev-id="ev_04baf58bd1"
                onClick={cancelAll}
                className="p-1 text-text-muted hover:text-text rounded">

                          <X className="w-4 h-4" />
                        </button>
                      </div>
                      {albumPhotos.length === 0 ?
              <p data-ev-id="ev_cbeec87907" className="text-text-muted text-sm py-4 text-center">Keine Fotos in diesem Album.</p> :

              <div data-ev-id="ev_0a0d333ed6" className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-2">
                          {albumPhotos.map((photo) =>
                <button data-ev-id="ev_a3575ea009"
                key={photo.id}
                onClick={() => handleSelectCover(album.id, photo.id)}
                disabled={actionLoading === `cover-${album.id}`}
                className={`aspect-square rounded-lg overflow-hidden border-2 transition-all ${
                album.cover_photo_id === photo.id ?
                'border-primary ring-2 ring-primary/30' :
                'border-transparent hover:border-primary/50'}`
                }>

                              <img data-ev-id="ev_8dfbba863d" src={photo.url} alt="" className="w-full h-full object-cover" />
                            </button>
                )}
                        </div>
              }
                      {album.cover_photo_id &&
              <button data-ev-id="ev_ed12207605"
              onClick={() => handleSelectCover(album.id, null)}
              disabled={actionLoading === `cover-${album.id}`}
              className="mt-3 text-sm text-destructive hover:underline">

                          Cover entfernen
                        </button>
              }
                    </div> :
            editingId === album.id ? (
            /* Edit Mode */
            <div data-ev-id="ev_7ff5c25320" className="p-4">
                      <div data-ev-id="ev_61d976a773" className="flex flex-col gap-3">
                        <div data-ev-id="ev_a8627a626d">
                          <label data-ev-id="ev_621dfdf088" className="block text-xs font-medium text-text-muted mb-1">Name</label>
                          <input data-ev-id="ev_90091787cc"
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3 py-2 bg-input border border-border rounded-lg text-text focus:outline-none focus:ring-2 focus:ring-primary/50"
                  autoFocus />

                        </div>
                        <div data-ev-id="ev_5790e4feac">
                          <label data-ev-id="ev_577f9e6c53" className="block text-xs font-medium text-text-muted mb-1">Beschreibung</label>
                          <input data-ev-id="ev_6ec99ca8ff"
                  type="text"
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="w-full px-3 py-2 bg-input border border-border rounded-lg text-text focus:outline-none focus:ring-2 focus:ring-primary/50" />

                        </div>
                        <div data-ev-id="ev_fe08cbc97a" className="flex gap-2 pt-1">
                          <button data-ev-id="ev_b6385e2a71"
                  onClick={cancelAll}
                  className="px-3 py-1.5 bg-secondary text-text-muted rounded-lg hover:bg-surface-hover hover:text-text transition-colors text-sm">

                            Abbrechen
                          </button>
                          <button data-ev-id="ev_a2189d2e6a"
                  onClick={() => handleEditAlbum(album.id)}
                  disabled={actionLoading === album.id || !editName.trim()}
                  className="px-3 py-1.5 bg-primary text-primary-foreground rounded-lg hover:bg-primary-muted transition-colors text-sm flex items-center gap-1.5 disabled:opacity-50">

                            {actionLoading === album.id ?
                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> :

                    <Check className="w-3.5 h-3.5" />
                    }
                            Speichern
                          </button>
                        </div>
                      </div>
                    </div>) :
            deleteConfirmId === album.id ? (
            /* Delete Confirmation */
            <div data-ev-id="ev_19398683c0" className="p-4">
                      <div data-ev-id="ev_1869f31b61" className="flex items-start gap-3">
                        <div data-ev-id="ev_8201cbda9e" className="w-10 h-10 bg-destructive/10 rounded-full flex items-center justify-center flex-shrink-0">
                          <AlertCircle className="w-5 h-5 text-destructive" />
                        </div>
                        <div data-ev-id="ev_8a50f29785" className="flex-1">
                          <h3 data-ev-id="ev_91a43c6698" className="font-medium text-text">Album "{album.name}" löschen?</h3>
                          <p data-ev-id="ev_d26d32ab68" className="text-text-muted text-sm mt-1">
                            {album.photo_count && album.photo_count > 0 ?
                    `${album.photo_count} Foto(s) werden ebenfalls gelöscht.` :
                    'Diese Aktion kann nicht rückgängig gemacht werden.'}
                          </p>
                          <div data-ev-id="ev_bfe5951541" className="flex gap-2 mt-3">
                            <button data-ev-id="ev_1c2caaa467"
                    onClick={cancelAll}
                    className="px-3 py-1.5 bg-secondary text-text-muted rounded-lg hover:bg-surface-hover text-sm">

                              Abbrechen
                            </button>
                            <button data-ev-id="ev_7a2cdc48ba"
                    onClick={() => handleDeleteAlbum(album)}
                    disabled={actionLoading === album.id}
                    className="px-3 py-1.5 bg-destructive text-white rounded-lg hover:bg-destructive/90 text-sm flex items-center gap-1.5 disabled:opacity-50">

                              {actionLoading === album.id ?
                      <Loader2 className="w-3.5 h-3.5 animate-spin" /> :

                      <Trash2 className="w-3.5 h-3.5" />
                      }
                              Löschen
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>) : (

            /* Normal View */
            <div data-ev-id="ev_1d2f4367b4" className="flex items-center p-4 gap-4">
                      <div data-ev-id="ev_5d6f624871" className="w-16 h-16 rounded-lg overflow-hidden flex-shrink-0 bg-primary/10 flex items-center justify-center">
                        {album.cover_url ?
                <img data-ev-id="ev_c10078de99" src={album.cover_url} alt={album.name} className="w-full h-full object-cover" /> :

                <Folder className="w-7 h-7 text-primary" />
                }
                      </div>
                      <div data-ev-id="ev_8fefb7e468" className="flex-1 min-w-0">
                        <h3 data-ev-id="ev_37ae4cd9be" className="font-medium text-text truncate">{album.name}</h3>
                        <p data-ev-id="ev_884757223d" className="text-text-muted text-sm truncate">
                          {album.description || 'Keine Beschreibung'}
                        </p>
                        <p data-ev-id="ev_e151acd712" className="text-text-subtle text-xs mt-1">
                          {album.photo_count} {album.photo_count === 1 ? 'Foto' : 'Fotos'} •
                          Erstellt: {new Date(album.created_at).toLocaleDateString('de-DE')}
                        </p>
                      </div>
                      <div data-ev-id="ev_65ff764040" className="flex items-center gap-1">
                        <button data-ev-id="ev_82ad3108aa"
                onClick={() => {
                  setSelectingCoverId(album.id);
                  loadAlbumPhotos(album.id);
                  setEditingId(null);
                  setDeleteConfirmId(null);
                }}
                className="p-2 text-text-muted hover:text-primary hover:bg-primary/10 rounded-lg transition-colors"
                title="Cover wählen">

                          <Image className="w-4 h-4" />
                        </button>
                        <button data-ev-id="ev_2b3a0c50f1"
                onClick={() => startEditing(album)}
                className="p-2 text-text-muted hover:text-primary hover:bg-primary/10 rounded-lg transition-colors"
                title="Bearbeiten">

                          <Pencil className="w-4 h-4" />
                        </button>
                        <button data-ev-id="ev_6e0791a79c"
                onClick={() => {
                  setDeleteConfirmId(album.id);
                  setEditingId(null);
                  setSelectingCoverId(null);
                }}
                className="p-2 text-text-muted hover:text-destructive hover:bg-destructive/10 rounded-lg transition-colors"
                title="Löschen">

                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>)
            }
                </div>
          )}
            </div>
        }
        </div>
      }

      {/* Photo Upload View */}
      {activeSubTab === 'upload' &&
      <div data-ev-id="ev_a2522de603" className="flex flex-col gap-6">
          {/* Album Selector */}
          <div data-ev-id="ev_2938ddfe13" className="bg-surface border border-border rounded-xl p-6">
            <label data-ev-id="ev_5d2350278f" className="block text-sm font-medium text-text mb-2">Album auswählen</label>
            <div data-ev-id="ev_06f519ebd8" className="relative">
              <select data-ev-id="ev_8e7d4e12e6"
            value={selectedAlbumId}
            onChange={(e) => setSelectedAlbumId(e.target.value)}
            className="w-full px-4 py-3 bg-input border border-border rounded-lg text-text appearance-none cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/50">

                {albums.length === 0 ?
              <option data-ev-id="ev_cac2437908" value="">Keine Alben vorhanden</option> :

              albums.map((album) =>
              <option data-ev-id="ev_048a19e8ff" key={album.id} value={album.id}>
                      {album.name}
                    </option>
              )
              }
              </select>
              <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 text-text-muted pointer-events-none" />
            </div>
          </div>

          {/* Upload Area */}
          {selectedAlbumId &&
        <div data-ev-id="ev_4c6260beb6" className="bg-surface border border-border rounded-xl p-6">
              <h3 data-ev-id="ev_1fefa3c30f" className="font-semibold text-text mb-4 flex items-center gap-2">
                <Upload className="w-5 h-5 text-primary" />
                Fotos hochladen nach "{selectedAlbum?.name}"
              </h3>

              <div data-ev-id="ev_acb2d175eb"
          onDragEnter={handleDragEnter}
          onDragLeave={handleDragLeave}
          onDragOver={handleDragOver}
          onDrop={handleDrop}
          className={`border-2 border-dashed rounded-xl p-8 text-center transition-colors ${
          isDragging ?
          'border-primary bg-primary/5' :
          'border-border hover:border-primary/50'}`
          }>

                <input data-ev-id="ev_01c0838de1"
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            onChange={handleFileSelect}
            className="hidden"
            id="photo-upload" />

                <label data-ev-id="ev_35a67594fa" htmlFor="photo-upload" className="cursor-pointer">
                  <Images className="w-12 h-12 mx-auto mb-4 text-text-muted" />
                  <p data-ev-id="ev_098bfddff4" className="text-text font-medium mb-1">
                    {isDragging ? 'Fotos hier ablegen' : 'Fotos auswählen oder hierher ziehen'}
                  </p>
                  <p data-ev-id="ev_2caca7017c" className="text-text-muted text-sm">JPG, PNG, GIF, WebP</p>
                </label>
              </div>

              {files.length > 0 &&
          <div data-ev-id="ev_052487cd08" className="mt-4">
                  <div data-ev-id="ev_5967d87c4a" className="flex items-center justify-between mb-3">
                    <p data-ev-id="ev_a52f5f8e66" className="text-text font-medium">
                      {files.length} {files.length === 1 ? 'Foto' : 'Fotos'} ausgewählt
                    </p>
                    <button data-ev-id="ev_29ee9b11ec"
              onClick={() => {
                setFiles([]);
                if (fileInputRef.current) fileInputRef.current.value = '';
              }}
              className="text-text-muted hover:text-text text-sm">

                      Auswahl löschen
                    </button>
                  </div>

                  <div data-ev-id="ev_e882cabb51" className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-2 mb-4">
                    {files.slice(0, 16).map((file, i) =>
              <div data-ev-id="ev_e5324ca524" key={i} className="aspect-square rounded-lg overflow-hidden bg-muted">
                        <img data-ev-id="ev_19138e6bd6"
                src={URL.createObjectURL(file)}
                alt=""
                className="w-full h-full object-cover" />

                      </div>
              )}
                    {files.length > 16 &&
              <div data-ev-id="ev_ffd727f91f" className="aspect-square rounded-lg bg-muted flex items-center justify-center text-text-muted text-sm">
                        +{files.length - 16}
                      </div>
              }
                  </div>

                  <button data-ev-id="ev_9081cde311"
            onClick={handleUpload}
            disabled={uploading}
            className="w-full px-6 py-3 bg-primary text-primary-foreground rounded-lg hover:bg-primary-muted transition-colors disabled:opacity-50 flex items-center justify-center gap-2 font-medium">

                    {uploading ?
              <>
                        <Loader2 className="w-5 h-5 animate-spin" />
                        {Math.round(uploadProgress)}% hochgeladen
                      </> :

              <>
                        <Upload className="w-5 h-5" />
                        {files.length} {files.length === 1 ? 'Foto' : 'Fotos'} hochladen
                      </>
              }
                  </button>
                </div>
          }
            </div>
        }

          {/* Photos Grid */}
          {selectedAlbumId &&
        <div data-ev-id="ev_e9290e60ab">
              <h3 data-ev-id="ev_ee2ebc7daa" className="font-semibold text-text mb-4 flex items-center gap-2">
                <Folder className="w-5 h-5 text-primary" />
                Fotos in "{selectedAlbum?.name}" ({photos.length})
                {savingOrder && <Loader2 className="w-4 h-4 animate-spin text-primary" />}
              </h3>
              {photos.length > 1 &&
          <p data-ev-id="ev_dafa70afdc" className="text-sm text-text-muted mb-4 flex items-center gap-2">
                  <GripVertical className="w-4 h-4" />
                  Fotos per Drag & Drop neu anordnen
                </p>
          }

              {loading ?
          <div data-ev-id="ev_8ca6807bb7" className="flex items-center justify-center py-16">
                  <Loader2 className="w-8 h-8 text-primary animate-spin" />
                </div> :
          photos.length === 0 ?
          <div data-ev-id="ev_894ddb1bd3" className="bg-surface border border-border rounded-xl p-8 text-center text-text-muted">
                  <Image className="w-12 h-12 mx-auto mb-3 text-text-subtle" />
                  Noch keine Fotos in diesem Album.
                </div> :

          <div data-ev-id="ev_76f8d410ee" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                  {photos.map((photo) =>
            <div data-ev-id="ev_1c2ac1bf81"
            key={photo.id}
            draggable
            onDragStart={(e) => handlePhotoDragStart(e, photo.id)}
            onDragOver={(e) => handlePhotoDragOver(e, photo.id)}
            onDragLeave={handlePhotoDragLeave}
            onDragEnd={handlePhotoDragEnd}
            onDrop={(e) => handlePhotoDrop(e, photo.id)}
            className={`group relative aspect-[4/3] bg-surface rounded-xl overflow-hidden shadow-lg hover:shadow-xl transition-all cursor-grab active:cursor-grabbing ${draggedPhotoId === photo.id ? 'opacity-50 scale-95' : ''} ${dragOverPhotoId === photo.id ? 'ring-2 ring-primary ring-offset-2' : ''}`}>

                      {photo.url ?
              <img data-ev-id="ev_d18447c70c"
              src={photo.url}
              alt={photo.file_name}
              className="w-full h-full object-cover"
              loading="lazy" /> :


              <div data-ev-id="ev_62c2f655af" className="w-full h-full flex items-center justify-center bg-muted">
                          <Image className="w-12 h-12 text-text-subtle" />
                        </div>
              }

                      <div data-ev-id="ev_aaee7d2353" className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent opacity-0 group-hover:opacity-100 transition-all" />

                      <div className="absolute top-2 left-2 flex gap-1 opacity-0 group-hover:opacity-100 transition-all">
                        <button
                onClick={() => openPhotoEditor(photo)}
                className="p-2 bg-black/50 backdrop-blur-sm text-white rounded-lg hover:bg-primary"
                title="Bearbeiten / verschieben">
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                onClick={() => handleSelectCover(photo.album_id, photo.id)}
                className={`p-2 backdrop-blur-sm rounded-lg ${albums.find((a) => a.id === photo.album_id)?.cover_photo_id === photo.id ? 'bg-amber-500 text-white' : 'bg-black/50 text-white hover:bg-amber-500'}`}
                title="Als Album-Cover festlegen">
                          <Star className="w-4 h-4" />
                        </button>
                      </div>
                      {albums.find((a) => a.id === photo.album_id)?.cover_photo_id === photo.id &&
              <span className="absolute bottom-2 right-2 px-2 py-0.5 bg-amber-500 text-white text-xs rounded-full group-hover:opacity-0 transition-opacity">Cover</span>
              }

                      <button data-ev-id="ev_1c05a0484b"
              onClick={() => handleDeletePhoto(photo)}
              disabled={deletingId === photo.id}
              className="absolute top-2 right-2 p-2 bg-black/50 backdrop-blur-sm text-white rounded-lg opacity-0 group-hover:opacity-100 transition-all hover:bg-destructive disabled:opacity-50">

                        {deletingId === photo.id ?
                <Loader2 className="w-4 h-4 animate-spin" /> :

                <Trash2 className="w-4 h-4" />
                }
                      </button>

                      <div data-ev-id="ev_167720353f" className="absolute bottom-0 left-0 right-0 p-3 opacity-0 group-hover:opacity-100 transition-all">
                        <p data-ev-id="ev_df4c855ace" className="text-white text-sm font-medium truncate drop-shadow-lg">
                          {photo.title || photo.file_name}
                        </p>
                      </div>
                    </div>
            )}
                </div>
          }
            </div>
        }
        </div>
      }
      {editingPhoto &&
      <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={() => setEditingPhoto(null)}>
          <div className="bg-surface border border-border rounded-xl w-full max-w-md p-5 space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-text">Foto bearbeiten</h3>
              <button onClick={() => setEditingPhoto(null)} className="p-1.5 rounded-lg hover:bg-muted"><X className="w-5 h-5 text-text-muted" /></button>
            </div>
            {editingPhoto.url && <img src={editingPhoto.url} alt="" className="w-full max-h-48 object-contain rounded-lg bg-muted" />}
            <p className="text-xs text-text-muted break-all">{editingPhoto.file_name}</p>
            <label className="block text-sm text-text">Titel
              <input value={photoForm.title} onChange={(e) => setPhotoForm({ ...photoForm, title: e.target.value })} placeholder="optional" className="mt-1 w-full px-3 py-2 bg-muted rounded-lg border border-border focus:border-primary focus:outline-none" />
            </label>
            <label className="block text-sm text-text">Beschreibung
              <textarea rows={2} value={photoForm.description} onChange={(e) => setPhotoForm({ ...photoForm, description: e.target.value })} placeholder="optional" className="mt-1 w-full px-3 py-2 bg-muted rounded-lg border border-border focus:border-primary focus:outline-none resize-none" />
            </label>
            <label className="block text-sm text-text">Album
              <select value={photoForm.album_id} onChange={(e) => setPhotoForm({ ...photoForm, album_id: e.target.value })} className="mt-1 w-full px-3 py-2 bg-muted rounded-lg border border-border focus:border-primary focus:outline-none">
                {albums.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setEditingPhoto(null)} className="px-4 py-2 rounded-lg bg-muted text-text text-sm">Abbrechen</button>
              <button onClick={handleSavePhoto} disabled={photoSaving} className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm flex items-center gap-2 disabled:opacity-50">
                {photoSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Speichern
              </button>
            </div>
          </div>
        </div>
      }
    </div>);

}