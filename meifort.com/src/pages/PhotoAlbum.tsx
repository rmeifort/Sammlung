import { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router';
import { Lock, Camera, Mail, CheckCircle, Loader2, LogIn, ArrowLeft, FolderPlus } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { useSectionTracking } from '@/hooks/useSectionTracking';

// Define trackable sections
const TRACKED_SECTIONS = [
{ id: 'album-header', name: 'Fotoalbum Kopfbereich' },
{ id: 'album-grid', name: 'Album-Übersicht' },
{ id: 'album-access-request', name: 'Zugriffsanfrage' }];

import AlbumGrid from '@/components/PhotoAlbum/AlbumGrid';
import AlbumView from '@/components/PhotoAlbum/AlbumView';
import AlbumFormModal, { type AlbumFormValues } from '@/components/PhotoAlbum/AlbumFormModal';
import { deleteAlbum } from '@/components/PhotoAlbum/photoActions';
import SiteFooter from '@/components/Site/SiteFooter';

interface Album {
  id: string;
  name: string;
  description: string | null;
  photo_count?: number;
  cover_url?: string | null;
  cover_photo_id?: string | null;
}

export default function PhotoAlbum() {
  // Track which sections users actually read
  useSectionTracking(TRACKED_SECTIONS);

  const { user, loading: authLoading, hasAlbumAccess, isAdmin } = useAuth();
  const location = useLocation();
  const [requestSent, setRequestSent] = useState(false);
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Album state
  const [albums, setAlbums] = useState<Album[]>([]);
  const [selectedAlbumId, setSelectedAlbumId] = useState<string | null>(null);
  const [loadingAlbums, setLoadingAlbums] = useState(true);

  // Album-Verwaltung (nur Admins)
  const [albumForm, setAlbumForm] = useState<AlbumFormValues | null>(null);
  const [albumError, setAlbumError] = useState<string | null>(null);

  // Reset to album overview when navigating to this page
  useEffect(() => {
    setSelectedAlbumId(null);
  }, [location.key]);

  useEffect(() => {
    if (hasAlbumAccess) {
      fetchAlbums();
    }
  }, [hasAlbumAccess]);

  const fetchAlbums = async () => {
    if (!supabase) return;

    setLoadingAlbums(true);

    // Fetch albums with photo count
    const { data: albumsData } = await supabase.
    from('photo_albums').
    select('*').
    order('name');

    if (albumsData) {
      // Get photo counts for each album
      const albumsWithCounts = await Promise.all(
        albumsData.map(async (album) => {
          const { count } = await supabase.
          from('photos').
          select('*', { count: 'exact', head: true }).
          eq('album_id', album.id);

          // Cover: gewähltes Foto, sonst das erste Foto des Albums
          let cover_url: string | null = null;
          let coverPath: string | null = null;
          if (album.cover_photo_id) {
            const { data: coverPhoto } = await supabase.
            from('photos').
            select('file_path').
            eq('id', album.cover_photo_id).
            maybeSingle();
            coverPath = coverPhoto?.file_path ?? null;
          }
          if (!coverPath && count) {
            const { data: firstPhoto } = await supabase.
            from('photos').
            select('file_path').
            eq('album_id', album.id).
            order('sort_order', { ascending: true }).
            order('created_at', { ascending: false }).
            limit(1).
            maybeSingle();
            coverPath = firstPhoto?.file_path ?? null;
          }
          if (coverPath) {
            const { data } = await supabase.storage.
            from('photos').
            createSignedUrl(coverPath, 3600);
            cover_url = data?.signedUrl || null;
          }

          return {
            ...album,
            photo_count: count || 0,
            cover_url
          };
        })
      );

      setAlbums(albumsWithCounts);
    }

    setLoadingAlbums(false);
  };

  const handleAlbumSaved = async (albumId: string) => {
    const isNew = !albumForm?.id;
    setAlbumForm(null);
    await fetchAlbums();
    if (isNew) setSelectedAlbumId(albumId);
  };

  const handleDeleteAlbum = async (album: Album) => {
    const count = album.photo_count ?? 0;
    const warning = count > 0 ?
    `Album "${album.name}" mit ${count} ${count === 1 ? 'Foto' : 'Fotos'} endgültig löschen?` :
    `Album "${album.name}" löschen?`;
    if (!confirm(warning)) return;

    setAlbumError(null);
    try {
      await deleteAlbum(album.id);
      if (selectedAlbumId === album.id) setSelectedAlbumId(null);
      await fetchAlbums();
    } catch (err) {
      console.error('Album löschen fehlgeschlagen:', err);
      setAlbumError('Das Album konnte nicht gelöscht werden.');
    }
  };

  const handleAccessRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !user) return;

    setSubmitting(true);
    setError(null);

    try {
      const { error: insertError } = await supabase.
      from('album_access_requests').
      insert({
        user_id: user.id,
        name: user.user_metadata?.full_name || user.email?.split('@')[0] || 'Unbekannt',
        email: user.email || '',
        message: message || null
      });

      if (insertError) throw insertError;
      setRequestSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ein Fehler ist aufgetreten');
    } finally {
      setSubmitting(false);
    }
  };

  if (authLoading) {
    return (
      <main className="min-h-screen pt-24 pb-16 flex items-center justify-center">
				<Loader2 className="w-8 h-8 text-primary animate-spin" />
			</main>);

  }

  // Not logged in
  if (!user) {
    return (
      <main className="min-h-screen pt-24 pb-16">
        <div className="max-w-md mx-auto px-6">
          <Link to="/" className="inline-flex items-center gap-2 text-text-muted hover:text-text mb-8 transition-colors">
            <ArrowLeft className="w-4 h-4" />
            Zurück zur Startseite
          </Link>
          
          <div className="text-center">
            <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center mx-auto mb-4">
              <Lock className="w-5 h-5 text-primary" />
            </div>
            <h1 className="text-2xl font-semibold text-text mb-4">Fotoalbum</h1>
					<p className="text-text-muted mb-8">
						Das Fotoalbum ist nur für registrierte Benutzer zugänglich.
						Bitte melden Sie sich an oder erstellen Sie ein Konto.
					</p>
            <Link
            to="/anmelden"
            className="inline-flex items-center gap-2 px-6 py-3 bg-primary text-primary-foreground font-medium rounded-lg hover:bg-primary-muted transition-colors">

              <LogIn className="w-4 h-4" />
              Jetzt anmelden
            </Link>
          </div>
        </div>

        <SiteFooter />
      </main>);


  }

  // Logged in with access - show album
  if (hasAlbumAccess) {
    return (
      <main className="min-h-screen pt-24 pb-16">
        <div className="max-w-6xl mx-auto px-6">
          {selectedAlbumId ?
          <AlbumView
            albumId={selectedAlbumId}
            userId={user.id}
            onBack={() => {
              setSelectedAlbumId(null);
              fetchAlbums();
            }}
            onAlbumDeleted={() => {
              setSelectedAlbumId(null);
              fetchAlbums();
            }} /> :


          <>
              <Link to="/" className="inline-flex items-center gap-2 text-text-muted hover:text-text mb-8 transition-colors">
                <ArrowLeft className="w-4 h-4" />
                Zurück zur Startseite
              </Link>

              <header id="album-header" className="mb-8 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
                    <Camera className="w-5 h-5 text-primary" />
                  </div>
                  <div>
                    <h1 className="text-2xl font-semibold text-text">Fotoalbum</h1>
                    <p className="text-sm text-text-muted">Wählen Sie ein Album aus</p>
                  </div>
                </div>
                {isAdmin &&
              <button
                onClick={() => setAlbumForm({ name: '', description: null })}
                className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground font-medium rounded-lg hover:bg-primary-muted transition-colors">

                    <FolderPlus className="w-4 h-4" />
                    Neues Album
                  </button>
              }
              </header>

              {albumError &&
            <div className="mb-6 p-3 rounded-lg text-sm bg-red-500/10 border border-red-500/30 text-red-500">
                  {albumError}
                </div>
            }

              {loadingAlbums ?
            <div className="flex items-center justify-center py-16">
                  <Loader2 className="w-8 h-8 text-primary animate-spin" />
                </div> :

            <div id="album-grid">
              {albums.length === 0 ?
              <div className="text-center py-16 border border-dashed border-border rounded-lg">
                  <p className="text-text-muted">Noch keine Alben vorhanden.</p>
                  {isAdmin &&
                <button
                  onClick={() => setAlbumForm({ name: '', description: null })}
                  className="mt-4 inline-flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary-muted transition-colors">

                      <FolderPlus className="w-4 h-4" />
                      Erstes Album anlegen
                    </button>
                }
                </div> :

              <AlbumGrid
                albums={albums}
                onSelectAlbum={setSelectedAlbumId}
                onEditAlbum={isAdmin ? (album) => setAlbumForm({ id: album.id, name: album.name, description: album.description, cover_photo_id: album.cover_photo_id }) : undefined}
                onDeleteAlbum={isAdmin ? handleDeleteAlbum : undefined} />
              }
            </div>

            }
            </>
          }
        </div>

        {albumForm &&
        <AlbumFormModal
          album={albumForm}
          onClose={() => setAlbumForm(null)}
          onSaved={handleAlbumSaved} />
        }

        <SiteFooter />
      </main>);


  }

  // Logged in without access - show request form
  return (
    <main className="min-h-screen pt-24 pb-16">
      <div className="max-w-2xl mx-auto px-6">
        <Link to="/" className="inline-flex items-center gap-2 text-text-muted hover:text-text mb-8 transition-colors">
          <ArrowLeft className="w-4 h-4" />
          Zurück zur Startseite
        </Link>

        <div className="text-center mb-8">
          <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center mx-auto mb-4">
            <Lock className="w-5 h-5 text-primary" />
          </div>
          <h1 className="text-2xl font-semibold text-text mb-2">Fotoalbum</h1>
					<p className="text-text-muted">
						Sie sind angemeldet, haben aber noch keinen Zugang zum Fotoalbum.
						Bitte fordern Sie Zugang an.
					</p>
				</div>

				{requestSent ?
        <div className="bg-surface border border-primary/30 rounded-xl p-8 text-center">
						<CheckCircle className="w-16 h-16 text-primary mx-auto mb-4" />
						<h2 className="text-xl font-semibold text-text mb-2">Anfrage gesendet!</h2>
						<p className="text-text-muted mb-6">
							Ihre Zugriffsanfrage wurde erfolgreich gesendet. Sie erhalten eine Benachrichtigung,
							sobald Ihr Zugang freigeschaltet wurde.
						</p>
						<Link
          to="/"
          className="inline-flex items-center gap-2 text-primary hover:text-primary-muted transition-colors">

							Zurück zur Startseite
						</Link>
					</div> :

        <div id="album-access-request" className="bg-surface border border-border rounded-xl p-8">
						<div className="flex items-center gap-3 mb-6">
							<div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
								<Mail className="w-5 h-5 text-primary" />
							</div>
							<h2 className="text-xl font-semibold text-text">Zugang anfordern</h2>
						</div>

						<div className="bg-muted rounded-lg p-4 mb-6">
							<p className="text-text-muted text-sm">
								Angemeldet als: <span className="text-text font-medium">{user.email}</span>
							</p>
						</div>

						{error &&
          <div className="bg-destructive/10 border border-destructive/30 text-destructive-text rounded-lg p-3 mb-4 text-sm">
								{error}
							</div>
          }

						<form onSubmit={handleAccessRequest} className="flex flex-col gap-4">
							<div>
								<label htmlFor="message" className="block text-sm font-medium text-text mb-2">
									Nachricht (optional)
								</label>
								<textarea
              id="message"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={3}
              className="w-full px-4 py-3 bg-input border border-border rounded-lg text-text placeholder:text-text-subtle focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-colors resize-none"
              placeholder="Warum möchten Sie Zugang zum Fotoalbum?" />

							</div>

							<button
            type="submit"
            disabled={submitting}
            className="w-full py-3 bg-primary text-primary-foreground font-medium rounded-lg hover:bg-primary-muted transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2">

								{submitting && <Loader2 className="w-4 h-4 animate-spin" />}
								Zugang anfordern
							</button>
						</form>
					</div>
        }
			</div>

			<SiteFooter />
		</main>);

}