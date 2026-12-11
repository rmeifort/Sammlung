import { useState, useEffect } from 'react';
import { Heart, Play, Plus, MoreVertical, Shuffle, Music } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useMusic } from '@/contexts/MusicContext';
import type { MusicTrack } from './types';

interface FavoritesViewProps {
  tracks: MusicTrack[];
  onAddToPlaylist: (track: MusicTrack) => void;
  onPlayAll: (tracks: MusicTrack[]) => void;
}

export default function FavoritesView({ tracks, onAddToPlaylist, onPlayAll }: FavoritesViewProps) {
  const { user } = useAuth();
  const { playTrack, toggleFavorite, isFavorite, addToQueue, toggleShuffle, isShuffle } = useMusic();

  const [favoriteTracks, setFavoriteTracks] = useState<MusicTrack[]>([]);
  const [loading, setLoading] = useState(true);
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase || !user) return;

    const loadFavorites = async () => {
      setLoading(true);

      const { data } = await supabase.
      from('music_favorites').
      select('track_id, created_at').
      eq('user_id', user.id).
      order('created_at', { ascending: false });

      if (data) {
        const favoriteList = data.
        map((fav) => tracks.find((t) => t.id === fav.track_id)).
        filter((t): t is MusicTrack => t !== undefined);

        setFavoriteTracks(favoriteList);
      }

      setLoading(false);
    };

    loadFavorites();
  }, [user, tracks]);

  // Update list when favorites change
  useEffect(() => {
    setFavoriteTracks((prev) => {
      const newFavorites = tracks.filter((t) => isFavorite(t.id));
      // Keep existing order for already favorited, add new ones at start
      const existingIds = new Set(prev.map((t) => t.id));
      const stillFavorited = prev.filter((t) => isFavorite(t.id));
      const newlyAdded = newFavorites.filter((t) => !existingIds.has(t.id));
      return [...newlyAdded, ...stillFavorited];
    });
  }, [tracks, isFavorite]);

  const handlePlayAll = () => {
    if (favoriteTracks.length > 0) {
      onPlayAll(favoriteTracks);
    }
  };

  const handlePlayShuffled = () => {
    if (favoriteTracks.length > 0) {
      if (!isShuffle) toggleShuffle();
      onPlayAll(favoriteTracks);
    }
  };

  return (
    <div data-ev-id="ev_bad0262653" className="p-4">
      {/* Header */}
      <div data-ev-id="ev_3737d8983b" className="flex items-center justify-between mb-6">
        <div data-ev-id="ev_6d886620d7" className="flex items-center gap-3">
          <div data-ev-id="ev_9687cfa951" className="p-3 bg-gradient-to-br from-red-500 to-pink-500 rounded-xl">
            <Heart className="w-6 h-6 text-white fill-current" />
          </div>
          <div data-ev-id="ev_c99540e830">
            <h2 data-ev-id="ev_3d3c5cb6fc" className="text-xl font-bold">Favoriten</h2>
            <p data-ev-id="ev_8dbfb9074d" className="text-sm text-text-muted">{favoriteTracks.length} Titel</p>
          </div>
        </div>
        
        {favoriteTracks.length > 0 &&
        <div data-ev-id="ev_4af09cfc82" className="flex items-center gap-2">
            <button data-ev-id="ev_60e95685df"
          onClick={handlePlayShuffled}
          className="p-3 rounded-full bg-muted hover:bg-muted-foreground/10 transition-colors">

              <Shuffle className="w-5 h-5" />
            </button>
            <button data-ev-id="ev_b41635be26"
          onClick={handlePlayAll}
          className="px-5 py-3 bg-primary text-primary-foreground rounded-full hover:bg-primary/90 transition-colors flex items-center gap-2 font-medium">

              <Play className="w-5 h-5" />
              Abspielen
            </button>
          </div>
        }
      </div>
      
      {/* Content */}
      {loading ?
      <div data-ev-id="ev_d1654b50ea" className="flex items-center justify-center py-12">
          <div data-ev-id="ev_3f938c69af" className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        </div> :
      favoriteTracks.length === 0 ?
      <div data-ev-id="ev_7e231c6793" className="text-center py-12 text-text-muted">
          <Heart className="w-12 h-12 mx-auto mb-3 opacity-50" />
          <p data-ev-id="ev_97b310a2bd">Noch keine Favoriten</p>
          <p data-ev-id="ev_d13c9bd266" className="text-sm mt-1">Tippe auf das Herz, um Titel zu speichern</p>
        </div> :

      <div data-ev-id="ev_4d598c2169" className="flex flex-col gap-1">
          {favoriteTracks.map((track, index) =>
        <div data-ev-id="ev_d27891a25b"
        key={track.id}
        className="flex items-center gap-3 p-3 rounded-lg hover:bg-muted transition-colors group">

              {/* Number */}
              <span data-ev-id="ev_1c62c1c2ea" className="w-6 text-center text-sm text-text-muted">
                {index + 1}
              </span>
              
              {/* Cover */}
              <div data-ev-id="ev_c97fb6e3c5"
          className="relative cursor-pointer"
          onClick={() => playTrack(track)}>

                {track.coverUrl ?
            <img data-ev-id="ev_674f2e4cf5"
            src={track.coverUrl}
            alt={track.title}
            className="w-12 h-12 rounded-lg object-cover" /> :


            <div data-ev-id="ev_4f45a93751" className="w-12 h-12 rounded-lg bg-muted flex items-center justify-center">
                    <Music className="w-4 h-4 text-text-muted" />
                  </div>
            }
                <div data-ev-id="ev_2321537c55" className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity rounded-lg flex items-center justify-center">
                  <Play className="w-5 h-5 text-white" />
                </div>
              </div>
              
              {/* Info */}
              <div data-ev-id="ev_b6e952b33e" className="flex-1 min-w-0">
                <p data-ev-id="ev_b7d16807a7" className="font-medium truncate">{track.title}</p>
                <p data-ev-id="ev_e85a044b9d" className="text-sm text-text-muted truncate">
                  {track.artist || 'Unbekannt'}
                </p>
              </div>
              
              {/* Actions */}
              <button data-ev-id="ev_ce89ef8537"
          onClick={() => toggleFavorite(track.id)}
          className="p-2 rounded-full text-red-500 hover:bg-red-500/10 transition-colors">

                <Heart className="w-4 h-4 fill-current" />
              </button>
              
              <div data-ev-id="ev_da5ce6bcb1" className="relative">
                <button data-ev-id="ev_1c93924ff0"
            onClick={() => setMenuOpenId(menuOpenId === track.id ? null : track.id)}
            className="p-2 rounded-full text-text-muted opacity-0 group-hover:opacity-100 hover:text-text hover:bg-muted transition-all">

                  <MoreVertical className="w-4 h-4" />
                </button>
                
                {menuOpenId === track.id &&
            <div data-ev-id="ev_227bbf0cf7" className="absolute right-0 top-10 w-48 bg-surface border border-border rounded-lg shadow-xl overflow-hidden z-10">
                    <button data-ev-id="ev_720ea94aad"
              onClick={() => {
                addToQueue(track);
                setMenuOpenId(null);
              }}
              className="w-full px-4 py-3 text-left text-sm hover:bg-muted transition-colors flex items-center gap-3">

                      <Plus className="w-4 h-4" />
                      Zur Warteschlange
                    </button>
                    <button data-ev-id="ev_c1d8343783"
              onClick={() => {
                onAddToPlaylist(track);
                setMenuOpenId(null);
              }}
              className="w-full px-4 py-3 text-left text-sm hover:bg-muted transition-colors flex items-center gap-3">

                      <Plus className="w-4 h-4" />
                      Zu Playlist
                    </button>
                  </div>
            }
              </div>
            </div>
        )}
        </div>
      }
      
      {/* Click outside to close menu */}
      {menuOpenId &&
      <div data-ev-id="ev_973e205012"
      className="fixed inset-0 z-[5]"
      onClick={() => setMenuOpenId(null)} />

      }
    </div>);

}