import { useState, useEffect, useMemo } from 'react';
import { ArrowLeft, Loader2, Pencil, Trash2, ArrowUpDown, ImageIcon } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useSectionTracking } from '@/hooks/useSectionTracking';
import PhotoGrid from './PhotoGrid';
import PhotoUpload from './PhotoUpload';
import PhotoSortView from './PhotoSortView';
import PhotoEditModal from './PhotoEditModal';
import AlbumFormModal from './AlbumFormModal';
import { deleteAlbum, deletePhotos } from './photoActions';

interface Photo {
  id: string;
  title: string | null;
  description: string | null;
  file_name: string;
  file_path: string;
  file_size?: number | null;
  url: string;
  uploaded_by: string | null;
}

interface Album {
  id: string;
  name: string;
  description: string | null;
  cover_photo_id: string | null;
}

interface AlbumViewProps {
  albumId: string;
  userId: string;
  onBack: () => void;
  onAlbumDeleted: () => void;
}

export default function AlbumView({ albumId, userId, onBack, onAlbumDeleted }: AlbumViewProps) {
  const { isAdmin } = useAuth();
  const [album, setAlbum] = useState<Album | null>(null);

  // Build dynamic tracked sections based on album
  const trackedSections = useMemo(() => [
  { id: `album-view-${albumId}`, name: `Album: ${album?.name || 'Lädt...'}` },
  { id: `album-photos-${albumId}`, name: `Fotos in ${album?.name || 'Album'}` }],
  [albumId, album?.name]);

  useSectionTracking(trackedSections);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [settingCoverId, setSettingCoverId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Verwaltung (Admins)
  const [sortMode, setSortMode] = useState(false);
  const [editingAlbum, setEditingAlbum] = useState(false);
  const [editingPhoto, setEditingPhoto] = useState<Photo | null>(null);
  const [movingIds, setMovingIds] = useState<string[] | null>(null);

  const fetchAlbumAndPhotos = async () => {
    if (!supabase) return;

    setLoading(true);

    // Fetch album details
    const { data: albumData } = await supabase.
    from('photo_albums').
    select('*').
    eq('id', albumId).
    single();

    if (albumData) {
      setAlbum(albumData);
    }

    // Fotos in festgelegter Reihenfolge, sonst neueste zuerst
    const { data: photosData } = await supabase.
    from('photos').
    select('*').
    eq('album_id', albumId).
    order('sort_order', { ascending: true }).
    order('created_at', { ascending: false });

    if (photosData) {
      // Get signed URLs for each photo
      const photosWithUrls = await Promise.all(
        photosData.map(async (photo) => {
          const { data } = await supabase.storage.
          from('photos').
          createSignedUrl(photo.file_path, 3600);
          return {
            ...photo,
            url: data?.signedUrl || ''
          };
        })
      );
      setPhotos(photosWithUrls);
    }

    setLoading(false);
  };

  useEffect(() => {
    fetchAlbumAndPhotos();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [albumId]);

  const handleDeletePhoto = async (photoId: string) => {
    const photo = photos.find((p) => p.id === photoId);
    if (!photo) return;
    if (!confirm(`Foto "${photo.title || photo.file_name}" endgültig löschen?`)) return;

    setDeletingId(photoId);
    setError(null);
    try {
      await deletePhotos([photo]);
      setPhotos((prev) => prev.filter((p) => p.id !== photoId));
      if (album?.cover_photo_id === photoId) setAlbum({ ...album, cover_photo_id: null });
    } catch (err) {
      console.error('Error deleting photo:', err);
      setError('Das Foto konnte nicht gelöscht werden.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleBulkDelete = async (photoIds: string[]) => {
    const selected = photos.filter((p) => photoIds.includes(p.id));
    if (selected.length === 0) return false;
    if (!confirm(`${selected.length} ${selected.length === 1 ? 'Foto' : 'Fotos'} endgültig löschen?`)) return false;

    setError(null);
    try {
      await deletePhotos(selected);
      setPhotos((prev) => prev.filter((p) => !photoIds.includes(p.id)));
      if (album?.cover_photo_id && photoIds.includes(album.cover_photo_id)) {
        setAlbum({ ...album, cover_photo_id: null });
      }
      return true;
    } catch (err) {
      console.error('Error deleting photos:', err);
      setError('Die Fotos konnten nicht gelöscht werden.');
      return false;
    }
  };

  const handleSetCover = async (photoId: string) => {
    if (!supabase || !album) return;

    setSettingCoverId(photoId);

    try {
      const { error } = await supabase.
      from('photo_albums').
      update({ cover_photo_id: photoId }).
      eq('id', album.id);

      if (error) throw error;

      // Update local state
      setAlbum({ ...album, cover_photo_id: photoId });
    } catch (err) {
      console.error('Error setting cover photo:', err);
    } finally {
      setSettingCoverId(null);
    }
  };

  const handleDeleteAlbum = async () => {
    if (!album) return;
    const count = photos.length;
    const warning = count > 0 ?
    `Album "${album.name}" mit ${count} ${count === 1 ? 'Foto' : 'Fotos'} endgültig löschen?` :
    `Album "${album.name}" löschen?`;
    if (!confirm(warning)) return;

    setError(null);
    try {
      await deleteAlbum(album.id);
      onAlbumDeleted();
    } catch (err) {
      console.error('Album löschen fehlgeschlagen:', err);
      setError('Das Album konnte nicht gelöscht werden.');
    }
  };

  // Nach Bearbeiten/Verschieben: verschobene Fotos ausblenden, sonst neu laden
  const handlePhotosSaved = (movedIds: string[]) => {
    setEditingPhoto(null);
    setMovingIds(null);
    if (movedIds.length > 0) {
      setPhotos((prev) => prev.filter((p) => !movedIds.includes(p.id)));
      if (album?.cover_photo_id && movedIds.includes(album.cover_photo_id)) {
        setAlbum({ ...album, cover_photo_id: null });
      }
    } else {
      fetchAlbumAndPhotos();
    }
  };

  // Gewähltes Cover, sonst das erste Foto
  const coverPhoto = photos.find((p) => p.id === album?.cover_photo_id && p.url) ?? photos.find((p) => p.url);

  if (loading && !album) {
    return (
      <div data-ev-id="ev_bccfa770cf" className="flex items-center justify-center py-16">
				<Loader2 className="w-8 h-8 text-primary animate-spin" />
			</div>);

  }

  if (!album) {
    return (
      <div data-ev-id="ev_4492561321" className="text-center py-16">
				<p data-ev-id="ev_3d1be591c2" className="text-text-muted">Album nicht gefunden.</p>
				<button data-ev-id="ev_9338097e50" onClick={onBack} className="mt-4 text-primary hover:text-primary-muted">
					Zurück zur Übersicht
				</button>
			</div>);

  }

  return (
    <div id={`album-view-${albumId}`} data-ev-id="ev_d10d14d7a0">
			{/* Header */}
			<div data-ev-id="ev_02f209523b" className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
				<div data-ev-id="ev_f6bdb66ec4" className="flex items-center gap-4 min-w-0">
					<button data-ev-id="ev_f966f6b8eb"
          onClick={onBack}
          className="p-2 bg-surface border border-border rounded-lg hover:border-primary/30 transition-colors">

						<ArrowLeft className="w-5 h-5 text-text" />
					</button>
					{coverPhoto &&
          (isAdmin ?
          <button
            onClick={() => setEditingAlbum(true)}
            title="Coverbild ändern"
            className="relative shrink-0 w-16 h-16 rounded-lg overflow-hidden border border-border hover:border-primary/50 transition-colors group/cover">

								<img src={coverPhoto.url} alt={`Cover ${album.name}`} className="w-full h-full object-cover" />
								<span className="absolute inset-0 flex items-center justify-center bg-black/0 group-hover/cover:bg-black/40 transition-colors">
									<ImageIcon className="w-5 h-5 text-white opacity-0 group-hover/cover:opacity-100 transition-opacity" />
								</span>
							</button> :

          <img
            src={coverPhoto.url}
            alt={`Cover ${album.name}`}
            className="shrink-0 w-16 h-16 rounded-lg object-cover border border-border" />)

          }
					<div data-ev-id="ev_44676c3da8" className="min-w-0">
						<h2 data-ev-id="ev_68c2dc3464" className="text-2xl font-semibold text-text truncate">{album.name}</h2>
						{album.description &&
            <p data-ev-id="ev_7009ea65fe" className="text-text-muted text-sm mt-1">{album.description}</p>
            }
						<p className="text-text-subtle text-xs mt-1">
							{photos.length} {photos.length === 1 ? 'Foto' : 'Fotos'}
						</p>
					</div>
				</div>

				{isAdmin && !sortMode &&
        <div className="flex flex-wrap items-center gap-2">
						<PhotoUpload
            albumId={albumId}
            userId={userId}
            onUploadComplete={fetchAlbumAndPhotos} />

						{photos.length > 1 &&
          <button
            onClick={() => setSortMode(true)}
            title="Reihenfolge ändern"
            className="flex items-center gap-2 px-3 py-2 bg-surface border border-border text-text rounded-lg hover:border-primary/30 transition-colors">

								<ArrowUpDown className="w-4 h-4" />
								<span className="hidden md:inline">Sortieren</span>
							</button>
          }
						<button
            onClick={() => setEditingAlbum(true)}
            title="Album bearbeiten"
            className="flex items-center gap-2 px-3 py-2 bg-surface border border-border text-text rounded-lg hover:border-primary/30 transition-colors">

							<Pencil className="w-4 h-4" />
							<span className="hidden md:inline">Bearbeiten</span>
						</button>
						<button
            onClick={handleDeleteAlbum}
            title="Album löschen"
            className="flex items-center gap-2 px-3 py-2 bg-surface border border-border text-red-500 rounded-lg hover:border-red-500/40 hover:bg-red-500/5 transition-colors">

							<Trash2 className="w-4 h-4" />
							<span className="hidden md:inline">Löschen</span>
						</button>
					</div>
        }
			</div>

			{error &&
      <div className="mb-6 p-3 rounded-lg text-sm bg-red-500/10 border border-red-500/30 text-red-500">
					{error}
				</div>
      }

			{/* Photos */}
			<div data-ev-id="ev_e9a9cf2156" id={`album-photos-${albumId}`}>
				{sortMode ?
        <PhotoSortView
          photos={photos}
          onCancel={() => setSortMode(false)}
          onSaved={() => {
            setSortMode(false);
            fetchAlbumAndPhotos();
          }} /> :


        <PhotoGrid
          photos={photos}
          currentUserId={userId}
          canManage={isAdmin}
          onDeletePhoto={handleDeletePhoto}
          deletingId={deletingId}
          onSetCover={isAdmin ? handleSetCover : undefined}
          currentCoverId={album?.cover_photo_id}
          settingCoverId={settingCoverId}
          onEditPhoto={isAdmin ? (p) => setEditingPhoto(photos.find((x) => x.id === p.id) ?? null) : undefined}
          onBulkDelete={isAdmin ? handleBulkDelete : undefined}
          onBulkMove={isAdmin ? setMovingIds : undefined} />
        }
			</div>

			{editingAlbum &&
      <AlbumFormModal
        album={album}
        onClose={() => setEditingAlbum(false)}
        onSaved={() => {
          setEditingAlbum(false);
          fetchAlbumAndPhotos();
        }} />
      }

			{(editingPhoto || movingIds) &&
      <PhotoEditModal
        photo={editingPhoto ?? undefined}
        photoIds={movingIds ?? undefined}
        currentAlbumId={albumId}
        onClose={() => {
          setEditingPhoto(null);
          setMovingIds(null);
        }}
        onSaved={handlePhotosSaved} />
      }
		</div>);

}
