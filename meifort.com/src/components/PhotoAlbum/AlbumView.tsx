import { useState, useEffect, useMemo } from 'react';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useSectionTracking } from '@/hooks/useSectionTracking';
import PhotoGrid from './PhotoGrid';
import PhotoUpload from './PhotoUpload';

interface Photo {
  id: string;
  title: string | null;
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
}

export default function AlbumView({ albumId, userId, onBack }: AlbumViewProps) {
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

    // Fetch photos
    const { data: photosData } = await supabase.
    from('photos').
    select('*').
    eq('album_id', albumId).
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
    if (!supabase) return;

    const photo = photos.find((p) => p.id === photoId);
    if (!photo) return;

    setDeletingId(photoId);

    try {
      // Delete from storage
      await supabase.storage.from('photos').remove([photo.file_path]);

      // Delete from database
      await supabase.from('photos').delete().eq('id', photoId);

      setPhotos((prev) => prev.filter((p) => p.id !== photoId));
    } catch (err) {
      console.error('Error deleting photo:', err);
    } finally {
      setDeletingId(null);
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

  if (loading) {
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
				<div data-ev-id="ev_f6bdb66ec4" className="flex items-center gap-4">
					<button data-ev-id="ev_f966f6b8eb"
          onClick={onBack}
          className="p-2 bg-surface border border-border rounded-lg hover:border-primary/30 transition-colors">

						<ArrowLeft className="w-5 h-5 text-text" />
					</button>
					<div data-ev-id="ev_44676c3da8">
						<h2 data-ev-id="ev_68c2dc3464" className="text-2xl font-semibold text-text">{album.name}</h2>
						{album.description &&
            <p data-ev-id="ev_7009ea65fe" className="text-text-muted text-sm mt-1">{album.description}</p>
            }
					</div>
				</div>

				{isAdmin &&
        <PhotoUpload
          albumId={albumId}
          userId={userId}
          onUploadComplete={fetchAlbumAndPhotos} />
        }

			</div>

			{/* Photos */}
			<div data-ev-id="ev_e9a9cf2156" id={`album-photos-${albumId}`}>
				<PhotoGrid
          photos={photos}
          currentUserId={userId}
          onDeletePhoto={isAdmin ? handleDeletePhoto : undefined}
          deletingId={deletingId}
          onSetCover={isAdmin ? handleSetCover : undefined}
          currentCoverId={album?.cover_photo_id}
          settingCoverId={settingCoverId} />
			</div>
		</div>);

}