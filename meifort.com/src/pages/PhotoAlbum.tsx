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
          let cover_url = null;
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
      <main data-ev-id="ev_ce71a48d07" className="min-h-screen pt-24 pb-16 flex items-center justify-center">
				<Loader2 className="w-8 h-8 text-primary animate-spin" />
			</main>);

  }

  // Not logged in
  if (!user) {
    return (
      <main data-ev-id="ev_0cfa83e87a" className="min-h-screen pt-24 pb-16">
        <div data-ev-id="ev_e44707fe92" className="max-w-md mx-auto px-6">
          <Link data-ev-id="ev_4380ecb95f" to="/" className="inline-flex items-center gap-2 text-text-muted hover:text-text mb-8 transition-colors">
            <ArrowLeft className="w-4 h-4" />
            Zurück zur Startseite
          </Link>
          
          <div data-ev-id="ev_a6f605c194" className="text-center">
            <div data-ev-id="ev_d89ab4a8fe" className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center mx-auto mb-4">
              <Lock className="w-5 h-5 text-primary" />
            </div>
            <h1 data-ev-id="ev_f91459ed09" className="text-2xl font-semibold text-text mb-4">Fotoalbum</h1>
					<p data-ev-id="ev_31119bc780" className="text-text-muted mb-8">
						Das Fotoalbum ist nur für registrierte Benutzer zugänglich.
						Bitte melden Sie sich an oder erstellen Sie ein Konto.
					</p>
            <Link data-ev-id="ev_6b5579ea8c"
            to="/anmelden"
            className="inline-flex items-center gap-2 px-6 py-3 bg-primary text-primary-foreground font-medium rounded-lg hover:bg-primary-muted transition-colors">

              <LogIn className="w-4 h-4" />
              Jetzt anmelden
            </Link>
          </div>
        </div>

        <footer data-ev-id="ev_a99bd5749f" className="mt-16 py-8 border-t border-border">
          <div data-ev-id="ev_4ded015d25" className="max-w-6xl mx-auto px-6 text-center text-text-subtle text-sm">
            © {new Date().getFullYear()} Ralf Meifort. Alle Rechte vorbehalten.
          </div>
        </footer>
      </main>);


  }

  // Logged in with access - show album
  if (hasAlbumAccess) {
    return (
      <main data-ev-id="ev_bf462001d9" className="min-h-screen pt-24 pb-16">
        <div data-ev-id="ev_fa58512e6b" className="max-w-6xl mx-auto px-6">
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
              <Link data-ev-id="ev_3f017d8bc3" to="/" className="inline-flex items-center gap-2 text-text-muted hover:text-text mb-8 transition-colors">
                <ArrowLeft className="w-4 h-4" />
                Zurück zur Startseite
              </Link>

              <header id="album-header" data-ev-id="ev_817853b2bb" className="mb-8 flex flex-wrap items-center justify-between gap-4">
                <div data-ev-id="ev_373be00020" className="flex items-center gap-3">
                  <div data-ev-id="ev_6e7502ff64" className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
                    <Camera className="w-5 h-5 text-primary" />
                  </div>
                  <div data-ev-id="ev_c8df8590a9">
                    <h1 data-ev-id="ev_8adb11a4a6" className="text-2xl font-semibold text-text">Fotoalbum</h1>
                    <p data-ev-id="ev_58fba66764" className="text-sm text-text-muted">Wählen Sie ein Album aus</p>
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
            <div data-ev-id="ev_862d24f282" className="flex items-center justify-center py-16">
                  <Loader2 className="w-8 h-8 text-primary animate-spin" />
                </div> :

            <div data-ev-id="ev_b486267d66" id="album-grid">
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

        <footer data-ev-id="ev_966e2d448a" className="mt-16 py-8 border-t border-border">
          <div data-ev-id="ev_e9716b164a" className="max-w-6xl mx-auto px-6 text-center text-text-subtle text-sm">
            © {new Date().getFullYear()} Ralf Meifort. Alle Rechte vorbehalten.
          </div>
        </footer>
      </main>);


  }

  // Logged in without access - show request form
  return (
    <main data-ev-id="ev_6c54779794" className="min-h-screen pt-24 pb-16">
      <div data-ev-id="ev_f0ecb24aff" className="max-w-2xl mx-auto px-6">
        <Link data-ev-id="ev_5a5eca96d5" to="/" className="inline-flex items-center gap-2 text-text-muted hover:text-text mb-8 transition-colors">
          <ArrowLeft className="w-4 h-4" />
          Zurück zur Startseite
        </Link>

        <div data-ev-id="ev_405d4ef1f6" className="text-center mb-8">
          <div data-ev-id="ev_2a7cbf81e2" className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center mx-auto mb-4">
            <Lock className="w-5 h-5 text-primary" />
          </div>
          <h1 data-ev-id="ev_adca434a43" className="text-2xl font-semibold text-text mb-2">Fotoalbum</h1>
					<p data-ev-id="ev_d883c9de74" className="text-text-muted">
						Sie sind angemeldet, haben aber noch keinen Zugang zum Fotoalbum.
						Bitte fordern Sie Zugang an.
					</p>
				</div>

				{requestSent ?
        <div data-ev-id="ev_1b24cc8d43" className="bg-surface border border-primary/30 rounded-xl p-8 text-center">
						<CheckCircle className="w-16 h-16 text-primary mx-auto mb-4" />
						<h2 data-ev-id="ev_62d8b72f7f" className="text-xl font-semibold text-text mb-2">Anfrage gesendet!</h2>
						<p data-ev-id="ev_b576368d6b" className="text-text-muted mb-6">
							Ihre Zugriffsanfrage wurde erfolgreich gesendet. Sie erhalten eine Benachrichtigung,
							sobald Ihr Zugang freigeschaltet wurde.
						</p>
						<Link data-ev-id="ev_8cb6554588"
          to="/"
          className="inline-flex items-center gap-2 text-primary hover:text-primary-muted transition-colors">

							Zurück zur Startseite
						</Link>
					</div> :

        <div id="album-access-request" data-ev-id="ev_e7e8f1a618" className="bg-surface border border-border rounded-xl p-8">
						<div data-ev-id="ev_c26c6c9991" className="flex items-center gap-3 mb-6">
							<div data-ev-id="ev_912f1b98f5" className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
								<Mail className="w-5 h-5 text-primary" />
							</div>
							<h2 data-ev-id="ev_ab2a48afdc" className="text-xl font-semibold text-text">Zugang anfordern</h2>
						</div>

						<div data-ev-id="ev_d82e249f29" className="bg-muted rounded-lg p-4 mb-6">
							<p data-ev-id="ev_3181fd517b" className="text-text-muted text-sm">
								Angemeldet als: <span data-ev-id="ev_7a3aa5f584" className="text-text font-medium">{user.email}</span>
							</p>
						</div>

						{error &&
          <div data-ev-id="ev_0dfe5c76e6" className="bg-destructive/10 border border-destructive/30 text-destructive rounded-lg p-3 mb-4 text-sm">
								{error}
							</div>
          }

						<form data-ev-id="ev_57503266c3" onSubmit={handleAccessRequest} className="flex flex-col gap-4">
							<div data-ev-id="ev_ffc14d2bc8">
								<label data-ev-id="ev_4b7ec1f738" htmlFor="message" className="block text-sm font-medium text-text mb-2">
									Nachricht (optional)
								</label>
								<textarea data-ev-id="ev_4fdae21fc2"
              id="message"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={3}
              className="w-full px-4 py-3 bg-input border border-border rounded-lg text-text placeholder:text-text-subtle focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-colors resize-none"
              placeholder="Warum möchten Sie Zugang zum Fotoalbum?" />

							</div>

							<button data-ev-id="ev_7304725389"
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

			<footer data-ev-id="ev_bb090c9aca" className="mt-16 py-8 border-t border-border">
				<div data-ev-id="ev_a72e80c661" className="max-w-6xl mx-auto px-6 text-center text-text-subtle text-sm">
					© {new Date().getFullYear()} Ralf Meifort. Alle Rechte vorbehalten.
				</div>
			</footer>
		</main>);

}