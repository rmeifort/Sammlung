import { useState, useEffect } from 'react';
import { Clock, TrendingUp, Play, Heart, Plus, MoreVertical } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useMusic } from '@/contexts/MusicContext';
import type { MusicTrack } from './types';

interface PlayHistoryProps {
  tracks: MusicTrack[];
  onAddToPlaylist: (track: MusicTrack) => void;
}

type TabType = 'recent' | 'mostPlayed';

interface TrackWithCount extends MusicTrack {
  playCount: number;
}

export default function PlayHistory({ tracks, onAddToPlaylist }: PlayHistoryProps) {
  const { user } = useAuth();
  const { playTrack, toggleFavorite, isFavorite, addToQueue } = useMusic();

  const [activeTab, setActiveTab] = useState<TabType>('recent');
  const [recentTracks, setRecentTracks] = useState<MusicTrack[]>([]);
  const [mostPlayed, setMostPlayed] = useState<TrackWithCount[]>([]);
  const [loading, setLoading] = useState(true);
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase || !user) return;

    const loadHistory = async () => {
      setLoading(true);

      if (activeTab === 'recent') {
        // Get recently played (last 50, unique tracks)
        const { data } = await supabase.
        from('music_plays').
        select('track_id, played_at').
        eq('user_id', user.id).
        order('played_at', { ascending: false }).
        limit(100);

        if (data) {
          // Get unique track IDs in order
          const seen = new Set<string>();
          const uniqueTrackIds: string[] = [];
          for (const play of data) {
            if (!seen.has(play.track_id)) {
              seen.add(play.track_id);
              uniqueTrackIds.push(play.track_id);
            }
            if (uniqueTrackIds.length >= 20) break;
          }

          // Map to full track objects
          const recentList = uniqueTrackIds.
          map((id) => tracks.find((t) => t.id === id)).
          filter((t): t is MusicTrack => t !== undefined);

          setRecentTracks(recentList);
        }
      } else {
        // Get most played tracks
        const { data } = await supabase.
        from('music_plays').
        select('track_id').
        eq('user_id', user.id);

        if (data) {
          // Count plays per track
          const counts = new Map<string, number>();
          for (const play of data) {
            counts.set(play.track_id, (counts.get(play.track_id) || 0) + 1);
          }

          // Sort by count and map to tracks
          const sortedEntries = Array.from(counts.entries()).
          sort((a, b) => b[1] - a[1]).
          slice(0, 20);

          const mostPlayedList = sortedEntries.
          map(([id, count]) => {
            const track = tracks.find((t) => t.id === id);
            if (track) {
              return { ...track, playCount: count };
            }
            return null;
          }).
          filter((t): t is TrackWithCount => t !== null);

          setMostPlayed(mostPlayedList);
        }
      }

      setLoading(false);
    };

    loadHistory();
  }, [user, activeTab, tracks]);

  const displayTracks = activeTab === 'recent' ? recentTracks : mostPlayed;

  return (
    <div data-ev-id="ev_b8c5495057" className="p-4">
      {/* Tabs */}
      <div data-ev-id="ev_f978d0b4d9" className="flex gap-2 mb-4">
        <button data-ev-id="ev_95ae7a640c"
        onClick={() => setActiveTab('recent')}
        className={`flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium transition-colors ${
        activeTab === 'recent' ?
        'bg-primary text-primary-foreground' :
        'bg-muted hover:bg-muted-foreground/10'}`
        }>

          <Clock className="w-4 h-4" />
          Zuletzt gespielt
        </button>
        <button data-ev-id="ev_ec0dc8bd8c"
        onClick={() => setActiveTab('mostPlayed')}
        className={`flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium transition-colors ${
        activeTab === 'mostPlayed' ?
        'bg-primary text-primary-foreground' :
        'bg-muted hover:bg-muted-foreground/10'}`
        }>

          <TrendingUp className="w-4 h-4" />
          Meistgespielt
        </button>
      </div>
      
      {/* Content */}
      {loading ?
      <div data-ev-id="ev_a67c171a4f" className="flex items-center justify-center py-12">
          <div data-ev-id="ev_5261b0c9d4" className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        </div> :
      displayTracks.length === 0 ?
      <div data-ev-id="ev_11f7b2d4ef" className="text-center py-12 text-text-muted">
          <Clock className="w-12 h-12 mx-auto mb-3 opacity-50" />
          <p data-ev-id="ev_9a4e68e811">{activeTab === 'recent' ? 'Noch nichts gehört' : 'Noch keine Statistiken'}</p>
          <p data-ev-id="ev_0d536e1301" className="text-sm mt-1">Spiele Musik ab, um deinen Verlauf zu sehen</p>
        </div> :

      <div data-ev-id="ev_1ef25c0619" className="flex flex-col gap-1">
          {displayTracks.map((track, index) => {
          const favorite = isFavorite(track.id);
          const isTrackWithCount = 'playCount' in track;

          return (
            <div data-ev-id="ev_13fcdc71ea"
            key={track.id}
            className="flex items-center gap-3 p-3 rounded-lg hover:bg-muted transition-colors group">

                {/* Rank/Number */}
                <span data-ev-id="ev_0844dfaac2" className="w-6 text-center text-sm text-text-muted">
                  {activeTab === 'mostPlayed' ? `#${index + 1}` : index + 1}
                </span>
                
                {/* Cover */}
                <div data-ev-id="ev_4e430c8e46"
              className="relative cursor-pointer"
              onClick={() => playTrack(track)}>

                  {track.coverUrl ?
                <img data-ev-id="ev_3dc1f38288"
                src={track.coverUrl}
                alt={track.title}
                className="w-12 h-12 rounded-lg object-cover" /> :


                <div data-ev-id="ev_3799fba71d" className="w-12 h-12 rounded-lg bg-muted flex items-center justify-center">
                      <div data-ev-id="ev_e45fd738ec" className="w-4 h-4 rounded-full bg-text-muted" />
                    </div>
                }
                  <div data-ev-id="ev_0e3d01d480" className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity rounded-lg flex items-center justify-center">
                    <Play className="w-5 h-5 text-white" />
                  </div>
                </div>
                
                {/* Info */}
                <div data-ev-id="ev_b61aeb4ffa" className="flex-1 min-w-0">
                  <p data-ev-id="ev_e635e2b81d" className="font-medium truncate">{track.title}</p>
                  <p data-ev-id="ev_1a2ebe2833" className="text-sm text-text-muted truncate">
                    {track.artist || 'Unbekannt'}
                    {isTrackWithCount &&
                  <span data-ev-id="ev_ad9d0924d3" className="ml-2 text-primary">
                        • {(track as TrackWithCount).playCount} Wiedergaben
                      </span>
                  }
                  </p>
                </div>
                
                {/* Actions */}
                <button data-ev-id="ev_d3bc3cfb39"
              onClick={() => toggleFavorite(track.id)}
              className={`p-2 rounded-full transition-colors ${
              favorite ? 'text-red-500' : 'text-text-muted opacity-0 group-hover:opacity-100 hover:text-text'}`
              }>

                  <Heart className={`w-4 h-4 ${favorite ? 'fill-current' : ''}`} />
                </button>
                
                <div data-ev-id="ev_921387df8e" className="relative">
                  <button data-ev-id="ev_7a20712f83"
                onClick={() => setMenuOpenId(menuOpenId === track.id ? null : track.id)}
                className="p-2 rounded-full text-text-muted opacity-0 group-hover:opacity-100 hover:text-text hover:bg-muted transition-all">

                    <MoreVertical className="w-4 h-4" />
                  </button>
                  
                  {menuOpenId === track.id &&
                <div data-ev-id="ev_f6633bb84e" className="absolute right-0 top-10 w-48 bg-surface border border-border rounded-lg shadow-xl overflow-hidden z-10">
                      <button data-ev-id="ev_92d734a5a0"
                  onClick={() => {
                    addToQueue(track);
                    setMenuOpenId(null);
                  }}
                  className="w-full px-4 py-3 text-left text-sm hover:bg-muted transition-colors flex items-center gap-3">

                        <Plus className="w-4 h-4" />
                        Zur Warteschlange
                      </button>
                      <button data-ev-id="ev_f15e106de4"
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
      <div data-ev-id="ev_dbb92c7c83"
      className="fixed inset-0 z-[5]"
      onClick={() => setMenuOpenId(null)} />

      }
    </div>);

}