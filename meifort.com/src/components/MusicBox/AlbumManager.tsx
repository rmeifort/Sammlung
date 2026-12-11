import { useState, useEffect, useRef } from 'react';
import ReactCrop, { type Crop, centerCrop, makeAspectCrop } from 'react-image-crop';
import 'react-image-crop/dist/ReactCrop.css';
import {
  Disc3,
  Plus,
  Edit2,
  Trash2,
  Save,
  X,
  Loader2,
  ImagePlus,
  GripVertical,
  Music,
  FolderOpen } from
'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { type MusicAlbum, UNASSIGNED_ALBUM } from './types';

export type { MusicAlbum };

interface AlbumManagerProps {
  userId: string;
  isAdmin: boolean;
  canUpload: boolean;
  onAlbumSelect: (album: MusicAlbum | null) => void;
  selectedAlbum: MusicAlbum | null;
  onRefresh: () => void;
}

export default function AlbumManager({
  userId,
  isAdmin,
  canUpload,
  onAlbumSelect,
  selectedAlbum,
  onRefresh
}: AlbumManagerProps) {
  const [albums, setAlbums] = useState<MusicAlbum[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState({ title: '', artist: '', description: '', release_year: '' });
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{type: 'success' | 'error';text: string;} | null>(null);

  // Cover upload state
  const [uploadingCoverId, setUploadingCoverId] = useState<string | null>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);
  const [selectedAlbumForCover, setSelectedAlbumForCover] = useState<string | null>(null);

  // Crop modal state
  const [cropModalOpen, setCropModalOpen] = useState(false);
  const [cropImageSrc, setCropImageSrc] = useState<string | null>(null);
  const [crop, setCrop] = useState<Crop>();
  const [completedCrop, setCompletedCrop] = useState<Crop | null>(null);
  const cropImageRef = useRef<HTMLImageElement>(null);
  const [originalFile, setOriginalFile] = useState<File | null>(null);

  // Drag state
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  // Unassigned tracks count
  const [unassignedCount, setUnassignedCount] = useState(0);

  useEffect(() => {
    fetchAlbums();
  }, []);

  const fetchAlbums = async () => {
    if (!supabase) return;
    setLoading(true);

    const { data: albumsData } = await supabase.
    from('music_albums').
    select('*').
    order('sort_order', { ascending: true });

    if (albumsData) {
      // Get track counts and cover URLs
      const albumsWithData = await Promise.all(
        albumsData.map(async (album) => {
          const { count } = await supabase.
          from('music_tracks').
          select('*', { count: 'exact', head: true }).
          eq('album_id', album.id);

          let coverUrl: string | undefined;
          if (album.cover_image_path) {
            const { data: coverData } = await supabase.storage.
            from('music').
            createSignedUrl(album.cover_image_path, 3600);
            coverUrl = coverData?.signedUrl;
          }

          return { ...album, trackCount: count || 0, coverUrl };
        })
      );
      setAlbums(albumsWithData);
    }

    // Count unassigned tracks
    const { count: unassignedTrackCount } = await supabase.
    from('music_tracks').
    select('*', { count: 'exact', head: true }).
    is('album_id', null);
    setUnassignedCount(unassignedTrackCount || 0);

    setLoading(false);
  };

  const handleCreate = () => {
    setCreating(true);
    setFormData({ title: '', artist: '', description: '', release_year: '' });
  };

  const handleEdit = (album: MusicAlbum) => {
    setEditingId(album.id);
    setFormData({
      title: album.title,
      artist: album.artist || '',
      description: album.description || '',
      release_year: album.release_year?.toString() || ''
    });
  };

  const handleSave = async () => {
    if (!supabase || !formData.title.trim()) return;
    setSaving(true);
    setMessage(null);

    try {
      if (creating) {
        const { data: maxOrderData } = await supabase.
        from('music_albums').
        select('sort_order').
        order('sort_order', { ascending: false }).
        limit(1);

        const nextOrder = (maxOrderData?.[0]?.sort_order ?? 0) + 1;

        const { error } = await supabase.from('music_albums').insert({
          title: formData.title.trim(),
          artist: formData.artist.trim() || null,
          description: formData.description.trim() || null,
          release_year: formData.release_year ? parseInt(formData.release_year) : null,
          sort_order: nextOrder,
          created_by: userId
        });

        if (error) throw error;
        setMessage({ type: 'success', text: 'Album wurde erstellt.' });
        setCreating(false);
      } else if (editingId) {
        const { error } = await supabase.
        from('music_albums').
        update({
          title: formData.title.trim(),
          artist: formData.artist.trim() || null,
          description: formData.description.trim() || null,
          release_year: formData.release_year ? parseInt(formData.release_year) : null,
          updated_at: new Date().toISOString()
        }).
        eq('id', editingId);

        if (error) throw error;
        setMessage({ type: 'success', text: 'Album wurde aktualisiert.' });
        setEditingId(null);
      }

      fetchAlbums();
      onRefresh();
    } catch (err) {
      setMessage({ type: 'error', text: 'Fehler beim Speichern des Albums.' });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (album: MusicAlbum) => {
    if (!supabase || !isAdmin) return;

    const confirmed = window.confirm(
      `Möchten Sie das Album "${album.title}" wirklich löschen? Die Titel im Album werden nicht gelöscht.`
    );
    if (!confirmed) return;

    try {
      // Remove album_id from tracks
      await supabase.
      from('music_tracks').
      update({ album_id: null, track_number: null }).
      eq('album_id', album.id);

      // Delete cover if exists
      if (album.cover_image_path) {
        await supabase.storage.from('music').remove([album.cover_image_path]);
      }

      // Delete album
      const { error } = await supabase.from('music_albums').delete().eq('id', album.id);
      if (error) throw error;

      setMessage({ type: 'success', text: 'Album wurde gelöscht.' });
      if (selectedAlbum?.id === album.id) {
        onAlbumSelect(null);
      }
      fetchAlbums();
      onRefresh();
    } catch (err) {
      setMessage({ type: 'error', text: 'Fehler beim Löschen des Albums.' });
    }
  };

  // Cover upload handlers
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
  };

  const onImageLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const { width, height } = e.currentTarget;
    const newCrop = centerCrop(
      makeAspectCrop({ unit: '%', width: 80 }, 1, width, height),
      width,
      height
    );
    setCrop(newCrop);
  };

  const getCroppedImage = (): Promise<Blob | null> => {
    return new Promise((resolve) => {
      if (!cropImageRef.current || !completedCrop) {
        resolve(null);
        return;
      }

      const image = cropImageRef.current;
      const canvas = document.createElement('canvas');
      const scaleX = image.naturalWidth / image.width;
      const scaleY = image.naturalHeight / image.height;

      const pixelCrop = {
        x: completedCrop.x * scaleX,
        y: completedCrop.y * scaleY,
        width: completedCrop.width * scaleX,
        height: completedCrop.height * scaleY
      };

      const maxSize = 500;
      const size = Math.min(pixelCrop.width, pixelCrop.height, maxSize);
      canvas.width = size;
      canvas.height = size;

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(null);
        return;
      }

      ctx.drawImage(
        image,
        pixelCrop.x,
        pixelCrop.y,
        pixelCrop.width,
        pixelCrop.height,
        0,
        0,
        size,
        size
      );

      canvas.toBlob((blob) => resolve(blob), 'image/jpeg', 0.9);
    });
  };

  const handleCoverUpload = async () => {
    if (!supabase || !selectedAlbumForCover || !originalFile) return;

    const album = albums.find((a) => a.id === selectedAlbumForCover);
    if (!album) return;

    setUploadingCoverId(selectedAlbumForCover);
    setCropModalOpen(false);

    try {
      const croppedBlob = await getCroppedImage();
      if (!croppedBlob) throw new Error('Zuschneiden fehlgeschlagen');

      const sanitizedName = originalFile.name.
      normalize('NFD').
      replace(/[\u0300-\u036f]/g, '').
      replace(/[^a-zA-Z0-9._-]/g, '_').
      replace(/_+/g, '_').
      replace(/\.[^.]+$/, '.jpg');
      const fileName = `album-covers/${userId}/${Date.now()}_${sanitizedName}`;

      if (album.cover_image_path) {
        await supabase.storage.from('music').remove([album.cover_image_path]);
      }

      const { error: uploadError } = await supabase.storage.
      from('music').
      upload(fileName, croppedBlob, { contentType: 'image/jpeg' });

      if (uploadError) throw uploadError;

      const { error: updateError } = await supabase.
      from('music_albums').
      update({ cover_image_path: fileName, updated_at: new Date().toISOString() }).
      eq('id', selectedAlbumForCover);

      if (updateError) throw updateError;

      setMessage({ type: 'success', text: 'Album-Cover wurde aktualisiert.' });
      fetchAlbums();
    } catch (err) {
      setMessage({ type: 'error', text: 'Fehler beim Hochladen des Covers.' });
    } finally {
      closeCropModal();
    }
  };

  const closeCropModal = () => {
    setCropModalOpen(false);
    setCropImageSrc(null);
    setCrop(undefined);
    setCompletedCrop(null);
    setOriginalFile(null);
    setUploadingCoverId(null);
    setSelectedAlbumForCover(null);
    if (coverInputRef.current) coverInputRef.current.value = '';
  };

  const triggerCoverUpload = (albumId: string) => {
    setSelectedAlbumForCover(albumId);
    coverInputRef.current?.click();
  };

  // Drag & Drop for reordering
  const handleDragStart = (e: React.DragEvent, albumId: string) => {
    setDraggedId(albumId);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e: React.DragEvent, albumId: string) => {
    e.preventDefault();
    if (draggedId !== albumId) {
      setDragOverId(albumId);
    }
  };

  const handleDragLeave = () => {
    setDragOverId(null);
  };

  const handleDrop = async (e: React.DragEvent, targetAlbumId: string) => {
    e.preventDefault();
    setDragOverId(null);

    if (!draggedId || draggedId === targetAlbumId || !supabase) {
      setDraggedId(null);
      return;
    }

    const draggedIndex = albums.findIndex((a) => a.id === draggedId);
    const targetIndex = albums.findIndex((a) => a.id === targetAlbumId);

    if (draggedIndex === -1 || targetIndex === -1) {
      setDraggedId(null);
      return;
    }

    const newAlbums = [...albums];
    const [draggedAlbum] = newAlbums.splice(draggedIndex, 1);
    newAlbums.splice(targetIndex, 0, draggedAlbum);

    const updatedAlbums = newAlbums.map((album, index) => ({
      ...album,
      sort_order: index
    }));

    setAlbums(updatedAlbums);
    setDraggedId(null);

    try {
      for (const album of updatedAlbums) {
        await supabase.
        from('music_albums').
        update({ sort_order: album.sort_order }).
        eq('id', album.id);
      }
    } catch (err) {
      fetchAlbums();
    }
  };

  const handleDragEnd = () => {
    setDraggedId(null);
    setDragOverId(null);
  };

  if (loading) {
    return (
      <div data-ev-id="ev_cfb32543a4" className="flex items-center justify-center py-12">
        <Loader2 className="w-6 h-6 text-primary animate-spin" />
      </div>);

  }

  return (
    <div data-ev-id="ev_2e06ea7700" className="flex flex-col gap-3">
      {/* Header */}
      <div data-ev-id="ev_d01d225d6b" className="flex items-center justify-between">
        <h2 data-ev-id="ev_8b3f70c26b" className="text-sm font-semibold text-text flex items-center gap-2">
          <Disc3 className="w-4 h-4 text-primary" />
          Alben
          <span data-ev-id="ev_62ee66a6db" className="text-text-muted font-normal">({albums.length})</span>
        </h2>
        {canUpload && !creating && !editingId &&
        <button data-ev-id="ev_f93d6572e9"
        onClick={handleCreate}
        className="flex items-center gap-1.5 px-2.5 py-1 bg-primary text-primary-foreground rounded-lg hover:bg-primary-muted transition-colors text-xs">

            <Plus className="w-3.5 h-3.5" />
            Neu
          </button>
        }
      </div>

      {/* Hidden file input */}
      <input data-ev-id="ev_898aac5fc0"
      ref={coverInputRef}
      type="file"
      accept="image/*"
      onChange={handleCoverSelect}
      className="hidden" />


      {/* Message */}
      {message &&
      <div data-ev-id="ev_84bbf97eec"
      className={`p-3 rounded-lg text-sm ${
      message.type === 'success' ?
      'bg-primary/10 border border-primary/30 text-primary' :
      'bg-destructive/10 border border-destructive/30 text-destructive'}`
      }>

          {message.text}
        </div>
      }

      {/* Create/Edit Form */}
      {(creating || editingId) &&
      <div data-ev-id="ev_5aee1e8786" className="bg-surface border border-border rounded-xl p-4">
          <h3 data-ev-id="ev_538c339842" className="font-medium text-text mb-4">
            {creating ? 'Neues Album erstellen' : 'Album bearbeiten'}
          </h3>
          <div data-ev-id="ev_c7c8e7924a" className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div data-ev-id="ev_908da47065">
              <label data-ev-id="ev_7be0deb035" className="block text-text-muted text-sm mb-1">Titel *</label>
              <input data-ev-id="ev_a8f2cc28c1"
            type="text"
            value={formData.title}
            onChange={(e) => setFormData({ ...formData, title: e.target.value })}
            className="w-full px-3 py-2 bg-background border border-border rounded-lg text-text focus:outline-none focus:ring-2 focus:ring-primary/50"
            placeholder="Albumtitel" />

            </div>
            <div data-ev-id="ev_0a51c350b3">
              <label data-ev-id="ev_52387fdd6c" className="block text-text-muted text-sm mb-1">Künstler</label>
              <input data-ev-id="ev_aea9a46efd"
            type="text"
            value={formData.artist}
            onChange={(e) => setFormData({ ...formData, artist: e.target.value })}
            className="w-full px-3 py-2 bg-background border border-border rounded-lg text-text focus:outline-none focus:ring-2 focus:ring-primary/50"
            placeholder="Künstlername" />

            </div>
            <div data-ev-id="ev_b77cc7229b">
              <label data-ev-id="ev_0e1a3459f0" className="block text-text-muted text-sm mb-1">Erscheinungsjahr</label>
              <input data-ev-id="ev_1f2c100192"
            type="number"
            value={formData.release_year}
            onChange={(e) => setFormData({ ...formData, release_year: e.target.value })}
            className="w-full px-3 py-2 bg-background border border-border rounded-lg text-text focus:outline-none focus:ring-2 focus:ring-primary/50"
            placeholder="2024"
            min="1900"
            max="2100" />

            </div>
            <div data-ev-id="ev_c642544b0c">
              <label data-ev-id="ev_f06eadc646" className="block text-text-muted text-sm mb-1">Beschreibung</label>
              <input data-ev-id="ev_9661be4d6d"
            type="text"
            value={formData.description}
            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            className="w-full px-3 py-2 bg-background border border-border rounded-lg text-text focus:outline-none focus:ring-2 focus:ring-primary/50"
            placeholder="Optionale Beschreibung" />

            </div>
          </div>
          <div data-ev-id="ev_6fc15743df" className="flex justify-end gap-2 mt-4">
            <button data-ev-id="ev_f05f26a783"
          onClick={() => {
            setCreating(false);
            setEditingId(null);
          }}
          className="px-4 py-2 text-text-muted hover:text-text transition-colors">

              Abbrechen
            </button>
            <button data-ev-id="ev_a961577545"
          onClick={handleSave}
          disabled={saving || !formData.title.trim()}
          className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary-muted transition-colors disabled:opacity-50">

              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Speichern
            </button>
          </div>
        </div>
      }

      {/* Album Grid */}
      {albums.length === 0 && unassignedCount === 0 ?
      <div data-ev-id="ev_ff532da605" className="py-6 text-center text-text-muted">
          <Disc3 className="w-10 h-10 mx-auto mb-2 opacity-50" />
          <p data-ev-id="ev_1224ae6d0c" className="text-sm">Noch keine Alben vorhanden.</p>
          {canUpload &&
        <button data-ev-id="ev_ad5be46126" onClick={handleCreate} className="mt-2 text-primary hover:underline text-sm">
              Erstes Album erstellen
            </button>
        }
        </div> :

      <div data-ev-id="ev_765c9216fc" className="flex flex-col gap-3">
          {/* Horizontal scrollable albums */}
          <div data-ev-id="ev_4e4541c578" className="flex gap-3 overflow-x-auto pb-2 -mx-1 px-1 scrollbar-thin">
            {albums.map((album) =>
          <button data-ev-id="ev_2c61e77355"
          key={album.id}
          onClick={() => onAlbumSelect(album)}
          draggable={canUpload}
          onDragStart={(e) => handleDragStart(e, album.id)}
          onDragOver={(e) => handleDragOver(e, album.id)}
          onDragLeave={handleDragLeave}
          onDrop={(e) => handleDrop(e, album.id)}
          onDragEnd={handleDragEnd}
          className={`group relative flex-shrink-0 w-44 flex flex-col rounded-xl border overflow-hidden transition-all text-left ${
          selectedAlbum?.id === album.id ?
          'border-primary ring-2 ring-primary/20' :
          'border-border hover:border-primary/40'} ${

          draggedId === album.id ? 'opacity-50' : ''} ${

          dragOverId === album.id ? 'ring-2 ring-primary' : ''}`
          }>

                {/* Cover */}
                <div data-ev-id="ev_2b8f256545" className="relative aspect-square bg-muted">
                  {album.coverUrl ?
              <img data-ev-id="ev_efd6e8c32c"
              src={album.coverUrl}
              alt={album.title}
              className="w-full h-full object-cover" /> :


              <div data-ev-id="ev_c05b80a0b8"
              className="w-full h-full flex items-center justify-center"
              style={{
                background: `linear-gradient(135deg, hsl(${album.title.charCodeAt(0) * 7 % 360}, 65%, 55%), hsl(${(album.title.charCodeAt(0) * 7 + 50) % 360}, 65%, 40%))`
              }}>

                      <Disc3 className="w-12 h-12 text-white/70" />
                    </div>
              }

                  {/* Track count badge */}
                  <div data-ev-id="ev_8268f2e7fa" className="absolute bottom-1.5 right-1.5 px-2 py-0.5 bg-black/60 backdrop-blur-sm rounded text-xs text-white font-medium">
                    {album.trackCount}
                  </div>
                </div>

                {/* Info */}
                <div data-ev-id="ev_4c7199ae1a" className="p-2 bg-surface">
                  <p data-ev-id="ev_62e595e36a" className="font-medium text-text text-sm truncate leading-tight">{album.title}</p>
                </div>
              </button>
          )}

            {/* Unassigned tracks filter - inline with albums */}
            {unassignedCount > 0 &&
          <button data-ev-id="ev_ad8e01e95c"
          onClick={() => onAlbumSelect(UNASSIGNED_ALBUM)}
          className={`flex-shrink-0 w-44 flex flex-col rounded-xl border overflow-hidden transition-all ${
          selectedAlbum?.id === UNASSIGNED_ALBUM.id ?
          'border-primary ring-2 ring-primary/20' :
          'border-border hover:border-primary/40'}`
          }>

                <div data-ev-id="ev_4e617dd69b" className="aspect-square bg-muted/50 flex items-center justify-center">
                  <FolderOpen className="w-12 h-12 text-text-muted" />
                </div>
                <div data-ev-id="ev_e31e757868" className="p-2 bg-surface flex items-center justify-between gap-1">
                  <p data-ev-id="ev_14cfa3c774" className="font-medium text-text text-sm truncate">Ohne Album</p>
                  <span data-ev-id="ev_21ca9e7061" className="text-xs text-text-muted">{unassignedCount}</span>
                </div>
              </button>
          }
          </div>
        </div>
      }

      {/* Cover Crop Modal */}
      {cropModalOpen && cropImageSrc &&
      <div data-ev-id="ev_9c7b89de4e" className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div data-ev-id="ev_d21901c8f3" className="bg-surface rounded-2xl shadow-2xl max-w-lg w-full max-h-[90vh] overflow-hidden">
            <div data-ev-id="ev_00038eeb15" className="flex items-center justify-between p-4 border-b border-border">
              <h3 data-ev-id="ev_b196f81603" className="text-lg font-semibold text-text">Album-Cover zuschneiden</h3>
              <button data-ev-id="ev_0605d7ec58"
            onClick={closeCropModal}
            className="p-2 text-text-muted hover:text-text hover:bg-muted rounded-lg transition-colors">

                <X className="w-5 h-5" />
              </button>
            </div>

            <div data-ev-id="ev_d857a4be34" className="p-4 flex justify-center bg-muted/30">
              <ReactCrop
              crop={crop}
              onChange={(_, percentCrop) => setCrop(percentCrop)}
              onComplete={(c) => setCompletedCrop(c)}
              aspect={1}
              circularCrop={false}
              className="max-h-[50vh]">

                <img data-ev-id="ev_b6336304f8"
              ref={cropImageRef}
              src={cropImageSrc}
              alt="Crop preview"
              onLoad={onImageLoad}
              className="max-h-[50vh] object-contain" />

              </ReactCrop>
            </div>

            <div data-ev-id="ev_e8f95c2b93" className="flex justify-end gap-3 p-4 border-t border-border">
              <button data-ev-id="ev_d0b7198c6e"
            onClick={closeCropModal}
            className="px-4 py-2 text-text-muted hover:text-text transition-colors">

                Abbrechen
              </button>
              <button data-ev-id="ev_9f46c252c8"
            onClick={handleCoverUpload}
            disabled={!completedCrop || uploadingCoverId !== null}
            className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary-muted transition-colors disabled:opacity-50">

                {uploadingCoverId ?
              <Loader2 className="w-4 h-4 animate-spin" /> :

              <Save className="w-4 h-4" />
              }
                Cover speichern
              </button>
            </div>
          </div>
        </div>
      }
    </div>);

}