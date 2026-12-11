import { useState, useMemo } from 'react';
import { Search, SlidersHorizontal, X, ChevronDown, Play, Heart, Plus, MoreVertical, Music } from 'lucide-react';
import { useMusic } from '@/contexts/MusicContext';
import type { MusicTrack, MusicAlbum } from './types';

interface AdvancedSearchProps {
  tracks: MusicTrack[];
  albums: MusicAlbum[];
  onAddToPlaylist: (track: MusicTrack) => void;
  onSelectAlbum: (album: MusicAlbum) => void;
}

type SortOption = 'title' | 'artist' | 'recent' | 'album';
type FilterOption = 'all' | 'favorites' | 'album';

export default function AdvancedSearch({ tracks, albums, onAddToPlaylist, onSelectAlbum }: AdvancedSearchProps) {
  const { playTrack, toggleFavorite, isFavorite, addToQueue } = useMusic();

  const [query, setQuery] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('title');
  const [filterBy, setFilterBy] = useState<FilterOption>('all');
  const [selectedAlbumId, setSelectedAlbumId] = useState<string | null>(null);
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);

  // Filtered and sorted tracks
  const filteredTracks = useMemo(() => {
    let result = [...tracks];

    // Apply search query
    if (query.trim()) {
      const lowerQuery = query.toLowerCase();
      result = result.filter(
        (t) =>
        t.title.toLowerCase().includes(lowerQuery) ||
        t.artist && t.artist.toLowerCase().includes(lowerQuery)
      );
    }

    // Apply filter
    if (filterBy === 'favorites') {
      result = result.filter((t) => isFavorite(t.id));
    } else if (filterBy === 'album' && selectedAlbumId) {
      result = result.filter((t) => t.album_id === selectedAlbumId);
    }

    // Apply sort
    result.sort((a, b) => {
      switch (sortBy) {
        case 'title':
          return a.title.localeCompare(b.title);
        case 'artist':
          return (a.artist || '').localeCompare(b.artist || '');
        case 'recent':
          return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
        case 'album':
          return (a.album_id || '').localeCompare(b.album_id || '');
        default:
          return 0;
      }
    });

    return result;
  }, [tracks, query, filterBy, selectedAlbumId, sortBy, isFavorite]);

  // Matched albums
  const matchedAlbums = useMemo(() => {
    if (!query.trim()) return [];
    const lowerQuery = query.toLowerCase();
    return albums.filter(
      (a) =>
      a.title.toLowerCase().includes(lowerQuery) ||
      a.artist && a.artist.toLowerCase().includes(lowerQuery)
    );
  }, [albums, query]);

  const clearSearch = () => {
    setQuery('');
    setFilterBy('all');
    setSelectedAlbumId(null);
  };

  return (
    <div data-ev-id="ev_e84941f1d3" className="p-4">
      {/* Search bar */}
      <div data-ev-id="ev_c7c4c38298" className="relative mb-4">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-text-muted" />
        <input data-ev-id="ev_dc68763a9f"
        type="text"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Suche nach Titel oder Künstler..."
        className="w-full pl-12 pr-20 py-3 bg-muted rounded-xl border border-border focus:border-primary focus:outline-none" />

        <div data-ev-id="ev_25492fc1b7" className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
          {query &&
          <button data-ev-id="ev_84c804cdd0"
          onClick={clearSearch}
          className="p-2 rounded-full hover:bg-muted-foreground/10 transition-colors">

              <X className="w-4 h-4" />
            </button>
          }
          <button data-ev-id="ev_3cf71663d8"
          onClick={() => setShowFilters(!showFilters)}
          className={`p-2 rounded-full transition-colors ${
          showFilters ? 'bg-primary text-primary-foreground' : 'hover:bg-muted-foreground/10'}`
          }>

            <SlidersHorizontal className="w-4 h-4" />
          </button>
        </div>
      </div>
      
      {/* Filters */}
      {showFilters &&
      <div data-ev-id="ev_ad7c5934ea" className="mb-4 p-4 bg-muted rounded-xl flex flex-wrap gap-4">
          {/* Sort */}
          <div data-ev-id="ev_73606988bd">
            <label data-ev-id="ev_4d910245da" className="block text-xs text-text-muted mb-1">Sortieren nach</label>
            <div data-ev-id="ev_ccdbbbfe2f" className="relative">
              <select data-ev-id="ev_50257d47bf"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            className="appearance-none bg-surface border border-border rounded-lg px-4 py-2 pr-10 focus:outline-none focus:border-primary">

                <option data-ev-id="ev_b7842f6ce7" value="title">Titel</option>
                <option data-ev-id="ev_07070ead54" value="artist">Künstler</option>
                <option data-ev-id="ev_9fa1d5f58f" value="recent">Zuletzt hinzugefügt</option>
                <option data-ev-id="ev_38e4568b8b" value="album">Album</option>
              </select>
              <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted pointer-events-none" />
            </div>
          </div>
          
          {/* Filter */}
          <div data-ev-id="ev_2e7f121c19">
            <label data-ev-id="ev_4e4a44a92e" className="block text-xs text-text-muted mb-1">Filtern</label>
            <div data-ev-id="ev_dde9ee58d9" className="relative">
              <select data-ev-id="ev_d61b81f478"
            value={filterBy}
            onChange={(e) => {
              setFilterBy(e.target.value as FilterOption);
              if (e.target.value !== 'album') setSelectedAlbumId(null);
            }}
            className="appearance-none bg-surface border border-border rounded-lg px-4 py-2 pr-10 focus:outline-none focus:border-primary">

                <option data-ev-id="ev_96219f0054" value="all">Alle</option>
                <option data-ev-id="ev_1afe5de492" value="favorites">Nur Favoriten</option>
                <option data-ev-id="ev_bd4f1f7bb8" value="album">Nach Album</option>
              </select>
              <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted pointer-events-none" />
            </div>
          </div>
          
          {/* Album selector */}
          {filterBy === 'album' &&
        <div data-ev-id="ev_1bb46b2d1d">
              <label data-ev-id="ev_0fc75ed25d" className="block text-xs text-text-muted mb-1">Album</label>
              <div data-ev-id="ev_1682e43003" className="relative">
                <select data-ev-id="ev_7e0bf4a53e"
            value={selectedAlbumId || ''}
            onChange={(e) => setSelectedAlbumId(e.target.value || null)}
            className="appearance-none bg-surface border border-border rounded-lg px-4 py-2 pr-10 focus:outline-none focus:border-primary">

                  <option data-ev-id="ev_b88f0294de" value="">Alle Alben</option>
                  {albums.map((album) =>
              <option data-ev-id="ev_f952dcf7db" key={album.id} value={album.id}>{album.title}</option>
              )}
                </select>
                <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted pointer-events-none" />
              </div>
            </div>
        }
        </div>
      }
      
      {/* Results count */}
      <p data-ev-id="ev_0e5db96ee5" className="text-sm text-text-muted mb-4">
        {filteredTracks.length} Titel gefunden
        {filterBy === 'favorites' && ' (Favoriten)'}
        {filterBy === 'album' && selectedAlbumId && ` im Album`}
      </p>
      
      {/* Album results */}
      {matchedAlbums.length > 0 &&
      <div data-ev-id="ev_fe31b94cb0" className="mb-6">
          <h3 data-ev-id="ev_270f890724" className="text-sm font-medium text-text-muted mb-3">Alben</h3>
          <div data-ev-id="ev_8a0f0dc7da" className="flex gap-4 overflow-x-auto pb-2 -mx-4 px-4">
            {matchedAlbums.map((album) =>
          <div data-ev-id="ev_6bd7f4e2e8"
          key={album.id}
          onClick={() => onSelectAlbum(album)}
          className="flex-shrink-0 w-32 cursor-pointer group">

                {album.coverUrl ?
            <img data-ev-id="ev_362b0e8397"
            src={album.coverUrl}
            alt={album.title}
            className="w-32 h-32 rounded-lg object-cover mb-2 group-hover:opacity-80 transition-opacity" /> :


            <div data-ev-id="ev_bebf692bbe" className="w-32 h-32 rounded-lg bg-muted flex items-center justify-center mb-2">
                    <Music className="w-8 h-8 text-text-muted" />
                  </div>
            }
                <p data-ev-id="ev_b35d8ad0aa" className="font-medium text-sm truncate">{album.title}</p>
                <p data-ev-id="ev_f9fe3c56ea" className="text-xs text-text-muted truncate">{album.artist || 'Unbekannt'}</p>
              </div>
          )}
          </div>
        </div>
      }
      
      {/* Track results */}
      {filteredTracks.length === 0 ?
      <div data-ev-id="ev_ddca06c8f5" className="text-center py-12 text-text-muted">
          <Search className="w-12 h-12 mx-auto mb-3 opacity-50" />
          <p data-ev-id="ev_ff5f52ffc0">Keine Titel gefunden</p>
          <p data-ev-id="ev_87624deeb3" className="text-sm mt-1">Versuche andere Suchbegriffe</p>
        </div> :

      <div data-ev-id="ev_6910841374" className="flex flex-col gap-1">
          {filteredTracks.map((track, index) => {
          const favorite = isFavorite(track.id);

          return (
            <div data-ev-id="ev_bd07178666"
            key={track.id}
            className="flex items-center gap-3 p-3 rounded-lg hover:bg-muted transition-colors group">

                {/* Number */}
                <span data-ev-id="ev_f3737db10a" className="w-6 text-center text-sm text-text-muted">
                  {index + 1}
                </span>
                
                {/* Cover */}
                <div data-ev-id="ev_2e2f1788fc"
              className="relative cursor-pointer"
              onClick={() => playTrack(track)}>

                  {track.coverUrl ?
                <img data-ev-id="ev_9e9e660f69"
                src={track.coverUrl}
                alt={track.title}
                className="w-12 h-12 rounded-lg object-cover" /> :


                <div data-ev-id="ev_c200d8d3de" className="w-12 h-12 rounded-lg bg-muted flex items-center justify-center">
                      <Music className="w-4 h-4 text-text-muted" />
                    </div>
                }
                  <div data-ev-id="ev_0d8b17acd4" className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity rounded-lg flex items-center justify-center">
                    <Play className="w-5 h-5 text-white" />
                  </div>
                </div>
                
                {/* Info */}
                <div data-ev-id="ev_16c6c8c8b0" className="flex-1 min-w-0">
                  <p data-ev-id="ev_66620d939f" className="font-medium truncate">{track.title}</p>
                  <p data-ev-id="ev_8bb6623c9b" className="text-sm text-text-muted truncate">
                    {track.artist || 'Unbekannt'}
                  </p>
                </div>
                
                {/* Actions */}
                <button data-ev-id="ev_9acee1ff86"
              onClick={() => toggleFavorite(track.id)}
              className={`p-2 rounded-full transition-colors ${
              favorite ? 'text-red-500' : 'text-text-muted opacity-0 group-hover:opacity-100 hover:text-text'}`
              }>

                  <Heart className={`w-4 h-4 ${favorite ? 'fill-current' : ''}`} />
                </button>
                
                <div data-ev-id="ev_dc0a655d2b" className="relative">
                  <button data-ev-id="ev_233a55dd83"
                onClick={() => setMenuOpenId(menuOpenId === track.id ? null : track.id)}
                className="p-2 rounded-full text-text-muted opacity-0 group-hover:opacity-100 hover:text-text hover:bg-muted transition-all">

                    <MoreVertical className="w-4 h-4" />
                  </button>
                  
                  {menuOpenId === track.id &&
                <div data-ev-id="ev_10f994985a" className="absolute right-0 top-10 w-48 bg-surface border border-border rounded-lg shadow-xl overflow-hidden z-10">
                      <button data-ev-id="ev_3fce60ad2a"
                  onClick={() => {
                    addToQueue(track);
                    setMenuOpenId(null);
                  }}
                  className="w-full px-4 py-3 text-left text-sm hover:bg-muted transition-colors flex items-center gap-3">

                        <Plus className="w-4 h-4" />
                        Zur Warteschlange
                      </button>
                      <button data-ev-id="ev_5844cc7286"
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
              </div>);

        })}
        </div>
      }
      
      {/* Click outside to close menu */}
      {menuOpenId &&
      <div data-ev-id="ev_63cf60d1b5"
      className="fixed inset-0 z-[5]"
      onClick={() => setMenuOpenId(null)} />

      }
    </div>);

}