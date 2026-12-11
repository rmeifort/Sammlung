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
  FolderOpen,
  MoreVertical,
  ImageOff,
  Check } from
'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { type MusicAlbum, UNASSIGNED_ALBUM } from './types';

export type { MusicAlbum, MusicTrack } from './types';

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

  // Kartenmenü und Cover-Auswahl im Bearbeiten-Formular
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);
  const [trackCovers, setTrackCovers] = useState<{path: string;url: string;title: string;}[]>([]);
  const [coverChoice, setCoverChoice] = useState<string | null | undefined>(undefined);

  const canEditAlbum = (album: MusicAlbum) => isAdmin || canUpload && album.created_by === userId;
  /** Nur selbst hochgeladene Album-Cover löschen – Titel-Cover gehören dem Titel */
  const isOwnAlbumCover = (path: string | null | undefined) => !!path && path.startsWith('album-covers/');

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

  const handleEdit = async (album: MusicAlbum) => {
    setCreating(false);
    setEditingId(album.id);
    setMenuOpenId(null);
    setCoverChoice(undefined);
    setTrackCovers([]);
    setFormData({
      title: album.title,
      artist: album.artist || '',
      description: album.description || '',
      release_year: album.release_year?.toString() || ''
    });

    // Cover der Titel im Album als Auswahl anbieten
    if (!supabase) return;
    const { data: tracks } = await supabase.
    from('music_tracks').
    select('title, cover_image_path').
    eq('album_id', album.id).
    not('cover_image_path', 'is', null).
    order('track_number', { ascending: true });
    const unique = Array.from(new Map((tracks ?? []).map((t) => [t.cover_image_path as string, t.title])).entries());
    if (unique.length === 0) return;
    const { data: signed } = await supabase.storage.
    from('music').
    createSignedUrls(unique.map(([path]) => path), 3600);
    setTrackCovers(unique.map(([path, title], i) => ({ path, title, url: signed?.[i]?.signedUrl ?? '' })).filter((c) => c.url));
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
          ...(coverChoice !== undefined ? { cover_image_path: coverChoice } : {}),
          updated_at: new Date().toISOString()
        }).
        eq('id', editingId);

        if (error) throw error;

        // Altes, selbst hochgeladenes Cover aufräumen, wenn es ersetzt/entfernt wurde
        const before = albums.find((a) => a.id === editingId)?.cover_image_path;
        if (coverChoice !== undefined && coverChoice !== before && isOwnAlbumCover(before)) {
          await supabase.storage.from('music').remove([before!]);
        }
        setCoverChoice(undefined);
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
    setMenuOpenId(null);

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

      // Eigenes Album-Cover löschen (Titel-Cover bleiben erhalten)
      if (isOwnAlbumCover(album.cover_image_path)) {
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

      if (isOwnAlbumCover(album.cover_image_path)) {
        await supabase.storage.from('music').remove([album.cover_image_path!]);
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
      // Im offenen Formular nicht mit einer alten Auswahl überschreiben
      if (editingId === album.id) setCoverChoice(undefined);
      fetchAlbums();
      onRefresh();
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
    setMenuOpenId(null);
    setSelectedAlbumForCover(albumId);
    coverInputRef.current?.click();
  };

  const removeCover = async (album: MusicAlbum) => {
    if (!supabase) return;
    setMenuOpenId(null);
    const { error } = await supabase.
    from('music_albums').
    update({ cover_image_path: null, updated_at: new Date().toISOString() }).
    eq('id', album.id);
    if (error) {
      setMessage({ type: 'error', text: 'Cover konnte nicht entfernt werden.' });
      return;
    }
    if (isOwnAlbumCover(album.cover_image_path)) {
      await supabase.storage.from('music').remove([album.cover_image_path!]);
    }
    setMessage({ type: 'success', text: 'Cover entfernt.' });
    fetchAlbums();
    onRefresh();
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
            <div data-ev-id="ev_c642544b0c" className="md:col-span-2">
              <label data-ev-id="ev_f06eadc646" className="block text-text-muted text-sm mb-1">Beschreibung</label>
              <textarea data-ev-id="ev_9661be4d6d"
            value={formData.description}
            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            rows={3}
            maxLength={1000}
            className="w-full px-3 py-2 bg-background border border-border rounded-lg text-text focus:outline-none focus:ring-2 focus:ring-primary/50 resize-y"
            placeholder="Optionale Beschreibung" />

            </div>
          </div>

          {/* Cover (nur beim Bearbeiten) */}
          {editingId && (() => {
          const album = albums.find((a) => a.id === editingId);
          if (!album) return null;
          const effectivePath = coverChoice !== undefined ? coverChoice : album.cover_image_path;
          const previewUrl = coverChoice === undefined ?
          album.coverUrl :
          coverChoice === null ? undefined : trackCovers.find((c) => c.path === coverChoice)?.url;
          return (
            <div className="mt-4">
                <label className="block text-text-muted text-sm mb-2">Cover</label>
                <div className="flex flex-wrap items-start gap-4">
                  <div className="w-24 h-24 rounded-lg overflow-hidden bg-muted border border-border flex items-center justify-center shrink-0">
                    {previewUrl ?
                  <img src={previewUrl} alt="Cover" className="w-full h-full object-cover" /> :
                  <Disc3 className="w-8 h-8 text-text-muted" />}
                  </div>
                  <div className="flex flex-col gap-2">
                    <button
                    type="button"
                    onClick={() => triggerCoverUpload(album.id)}
                    disabled={uploadingCoverId !== null}
                    className="flex items-center gap-2 px-3 py-1.5 bg-muted text-text rounded-lg hover:bg-muted/80 text-sm disabled:opacity-50">

                      {uploadingCoverId === album.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImagePlus className="w-4 h-4" />}
                      Bild hochladen …
                    </button>
                    {effectivePath &&
                  <button
                    type="button"
                    onClick={() => setCoverChoice(null)}
                    className="flex items-center gap-2 px-3 py-1.5 text-destructive hover:bg-destructive/10 rounded-lg text-sm">

                        <ImageOff className="w-4 h-4" />
                        Cover entfernen
                      </button>
                  }
                  </div>
                </div>
                {trackCovers.length > 0 &&
              <div className="mt-3">
                    <p className="text-xs text-text-muted mb-2">Oder ein Cover aus den Titeln dieses Albums wählen:</p>
                    <div className="flex flex-wrap gap-2">
                      {trackCovers.map((c) =>
                  <button
                    key={c.path}
                    type="button"
                    title={c.title}
                    onClick={() => setCoverChoice(c.path)}
                    className={`relative w-16 h-16 rounded-lg overflow-hidden border-2 transition-colors ${
                    effectivePath === c.path ? 'border-primary ring-2 ring-primary/40' : 'border-transparent hover:border-primary/40'}`
                    }>

                          <img src={c.url} alt={c.title} className="w-full h-full object-cover" />
                          {effectivePath === c.path && <Check className="absolute top-0.5 right-0.5 w-4 h-4 p-0.5 bg-primary text-primary-foreground rounded-full" />}
                        </button>
                  )}
                    </div>
                  </div>
              }
                {coverChoice !== undefined &&
              <p className="text-xs text-primary mt-2">Die Cover-Änderung wird mit „Speichern“ übernommen.</p>
              }
              </div>);

        })()}
          <div data-ev-id="ev_6fc15743df" className="flex justify-end gap-2 mt-4">
            <button data-ev-id="ev_f05f26a783"
          onClick={() => {
            setCreating(false);
            setEditingId(null);
            setCoverChoice(undefined);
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
          <div key={album.id} className="relative flex-shrink-0 group/album">
          <button data-ev-id="ev_2c61e77355"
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
                  {(album.artist || album.release_year) &&
                <p className="text-xs text-text-muted truncate mt-0.5">
                      {[album.artist, album.release_year].filter(Boolean).join(' · ')}
                    </p>
                }
                  {album.description &&
                <p className="text-xs text-text-muted line-clamp-2 mt-0.5" title={album.description}>{album.description}</p>
                }
                </div>
              </button>

              {/* Verwaltungsmenü */}
              {canEditAlbum(album) &&
            <>
                  <button
                onClick={(e) => {e.stopPropagation();setMenuOpenId(menuOpenId === album.id ? null : album.id);}}
                title="Album verwalten"
                className={`absolute top-1.5 right-1.5 p-1.5 rounded-lg bg-black/50 text-white backdrop-blur-sm transition-opacity hover:bg-black/70 ${
                menuOpenId === album.id ? 'opacity-100' : 'opacity-100 sm:opacity-0 sm:group-hover/album:opacity-100'}`
                }>

                    <MoreVertical className="w-4 h-4" />
                  </button>
                  {menuOpenId === album.id &&
              <>
                      <div className="fixed inset-0 z-10" onClick={() => setMenuOpenId(null)} />
                      <div className="absolute top-10 right-1.5 z-20 w-48 bg-surface border border-border rounded-lg shadow-xl py-1 text-sm">
                        <button onClick={() => handleEdit(album)} className="w-full flex items-center gap-2 px-3 py-2 text-text hover:bg-muted text-left">
                          <Edit2 className="w-4 h-4" /> Bearbeiten
                        </button>
                        <button onClick={() => handleEdit(album)} className="w-full flex items-center gap-2 px-3 py-2 text-text hover:bg-muted text-left">
                          <Disc3 className="w-4 h-4" /> Cover wählen …
                        </button>
                        <button onClick={() => triggerCoverUpload(album.id)} className="w-full flex items-center gap-2 px-3 py-2 text-text hover:bg-muted text-left">
                          <ImagePlus className="w-4 h-4" /> Cover hochladen …
                        </button>
                        {album.cover_image_path &&
                  <button onClick={() => removeCover(album)} className="w-full flex items-center gap-2 px-3 py-2 text-text hover:bg-muted text-left">
                            <ImageOff className="w-4 h-4" /> Cover entfernen
                          </button>
                  }
                        {isAdmin &&
                  <button onClick={() => handleDelete(album)} className="w-full flex items-center gap-2 px-3 py-2 text-destructive hover:bg-destructive/10 text-left">
                            <Trash2 className="w-4 h-4" /> Löschen
                          </button>
                  }
                      </div>
                    </>
              }
                </>
            }
              {uploadingCoverId === album.id &&
            <div className="absolute inset-x-0 top-0 aspect-square flex items-center justify-center bg-black/40 rounded-t-xl pointer-events-none">
                  <Loader2 className="w-6 h-6 text-white animate-spin" />
                </div>
            }
            </div>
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