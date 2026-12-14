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
    <div className="p-4">
      {/* Tabs */}
      <div className="flex gap-2 mb-4">
        <button
        onClick={() => setActiveTab('recent')}
        className={`flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium transition-colors ${
        activeTab === 'recent' ?
        'bg-primary text-primary-foreground' :
        'bg-muted hover:bg-muted-foreground/10'}`
        }>

          <Clock className="w-4 h-4" />
          Zuletzt gespielt
        </button>
        <button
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
      <div className="flex items-center justify-center py-12">
          <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        </div> :
      displayTracks.length === 0 ?
      <div className="text-center py-12 text-text-muted">
          <Clock className="w-12 h-12 mx-auto mb-3 opacity-50" />
          <p>{activeTab === 'recent' ? 'Noch nichts gehört' : 'Noch keine Statistiken'}</p>
          <p className="text-sm mt-1">Spiele Musik ab, um deinen Verlauf zu sehen</p>
        </div> :

      <div className="flex flex-col gap-1">
          {displayTracks.map((track, index) => {
          const favorite = isFavorite(track.id);
          const isTrackWithCount = 'playCount' in track;

          return (
            <div
            key={track.id}
            className="flex items-center gap-3 p-3 rounded-lg hover:bg-muted transition-colors group">

                {/* Rank/Number */}
                <span className="w-6 text-center text-sm text-text-muted">
                  {activeTab === 'mostPlayed' ? `#${index + 1}` : index + 1}
                </span>
                
                {/* Cover */}
                <div
              className="relative cursor-pointer"
              onClick={() => playTrack(track)}>

                  {track.coverUrl ?
                <img
                src={track.coverUrl}
                alt={track.title}
                className="w-12 h-12 rounded-lg object-cover" /> :


                <div className="w-12 h-12 rounded-lg bg-muted flex items-center justify-center">
                      <div className="w-4 h-4 rounded-full bg-text-muted" />
                    </div>
                }
                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity rounded-lg flex items-center justify-center">
                    <Play className="w-5 h-5 text-white" />
                  </div>
                </div>
                
                {/* Info */}
                <div className="flex-1 min-w-0">
                  <p className="font-medium truncate">{track.title}</p>
                  <p className="text-sm text-text-muted truncate">
                    {track.artist || 'Unbekannt'}
                    {isTrackWithCount &&
                  <span className="ml-2 text-primary">
                        • {(track as TrackWithCount).playCount} Wiedergaben
                      </span>
                  }
                  </p>
                </div>
                
                {/* Actions */}
                <button
              onClick={() => toggleFavorite(track.id)}
              className={`p-2 rounded-full transition-colors ${
              favorite ? 'text-red-500' : 'text-text-muted opacity-0 group-hover:opacity-100 hover:text-text'}`
              }>

                  <Heart className={`w-4 h-4 ${favorite ? 'fill-current' : ''}`} />
                </button>
                
                <div className="relative">
                  <button
                onClick={() => setMenuOpenId(menuOpenId === track.id ? null : track.id)}
                className="p-2 rounded-full text-text-muted opacity-0 group-hover:opacity-100 hover:text-text hover:bg-muted transition-all">

                    <MoreVertical className="w-4 h-4" />
                  </button>
                  
                  {menuOpenId === track.id &&
                <div className="absolute right-0 top-10 w-48 bg-surface border border-border rounded-lg shadow-xl overflow-hidden z-10">
                      <button
                  onClick={() => {
                    addToQueue(track);
                    setMenuOpenId(null);
                  }}
                  className="w-full px-4 py-3 text-left text-sm hover:bg-muted transition-colors flex items-center gap-3">

                        <Plus className="w-4 h-4" />
                        Zur Warteschlange
                      </button>
                      <button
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
      <div
      className="fixed inset-0 z-[5]"
      onClick={() => setMenuOpenId(null)} />

      }
    </div>);

}