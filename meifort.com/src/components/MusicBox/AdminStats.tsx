import { useState, useEffect } from 'react';
import { BarChart3, TrendingUp, Users, Music, Clock, Play, Calendar } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import type { MusicTrack } from './types';
import { fetchAllRows } from '@/lib/fetchAllRows';

interface AdminStatsProps {
  tracks: MusicTrack[];
}

interface UserStats {
  userId: string;
  email: string;
  playCount: number;
  lastPlayed: string | null;
}

interface TrackStats {
  trackId: string;
  title: string;
  artist: string | null;
  playCount: number;
  uniqueListeners: number;
}

interface DailyStats {
  date: string;
  playCount: number;
}

export default function AdminStats({ tracks }: AdminStatsProps) {
  const [loading, setLoading] = useState(true);
  const [totalPlays, setTotalPlays] = useState(0);
  const [totalUsers, setTotalUsers] = useState(0);
  const [playsToday, setPlaysToday] = useState(0);
  const [playsThisWeek, setPlaysThisWeek] = useState(0);
  const [topTracks, setTopTracks] = useState<TrackStats[]>([]);
  const [topUsers, setTopUsers] = useState<UserStats[]>([]);
  const [dailyStats, setDailyStats] = useState<DailyStats[]>([]);
  const [timeRange, setTimeRange] = useState<'7d' | '30d' | 'all'>('7d');

  useEffect(() => {
    if (!supabase) return;

    const loadStats = async () => {
      setLoading(true);

      // Get date ranges
      const now = new Date();
      const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
      const weekStart = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
      const monthStart = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();

      // Total plays
      const { count: totalCount } = await supabase.
      from('music_plays').
      select('*', { count: 'exact', head: true });
      setTotalPlays(totalCount || 0);

      // Plays today
      const { count: todayCount } = await supabase.
      from('music_plays').
      select('*', { count: 'exact', head: true }).
      gte('played_at', todayStart);
      setPlaysToday(todayCount || 0);

      // Plays this week
      const { count: weekCount } = await supabase.
      from('music_plays').
      select('*', { count: 'exact', head: true }).
      gte('played_at', weekStart);
      setPlaysThisWeek(weekCount || 0);

      // Total unique users
      const { data: usersData } = await fetchAllRows((from, to) =>
      supabase!.from('music_plays').select('user_id').order('id').range(from, to)
      );
      if (usersData) {
        const uniqueUsers = new Set(usersData.map((p) => p.user_id));
        setTotalUsers(uniqueUsers.size);
      }

      // Top tracks
      const dateFilter = timeRange === '7d' ? weekStart : timeRange === '30d' ? monthStart : undefined;
      const { data: playsData } = await fetchAllRows((from, to) => {
        let q = supabase!.from('music_plays').select('track_id, user_id').order('id').range(from, to);
        if (dateFilter) q = q.gte('played_at', dateFilter);
        return q;
      });

      if (playsData) {
        // Count per track
        const trackCounts = new Map<string, {count: number;users: Set<string>;}>();
        for (const play of playsData) {
          const existing = trackCounts.get(play.track_id) || { count: 0, users: new Set() };
          existing.count++;
          if (play.user_id) existing.users.add(play.user_id);
          trackCounts.set(play.track_id, existing);
        }

        const sortedTracks = Array.from(trackCounts.entries()).
        sort((a, b) => b[1].count - a[1].count).
        slice(0, 10).
        map(([trackId, stats]) => {
          const track = tracks.find((t) => t.id === trackId);
          return {
            trackId,
            title: track?.title || 'Unbekannt',
            artist: track?.artist || null,
            playCount: stats.count,
            uniqueListeners: stats.users.size
          };
        });

        setTopTracks(sortedTracks);

        // Count per user
        const userCounts = new Map<string, number>();
        for (const play of playsData) {
          if (play.user_id) userCounts.set(play.user_id, (userCounts.get(play.user_id) || 0) + 1);
        }

        // Get user emails
        const { data: profiles } = await supabase.
        from('profiles').
        select('id, email');

        const emailMap = new Map(profiles?.map((p) => [p.id, p.email]) || []);

        const sortedUsers = Array.from(userCounts.entries()).
        sort((a, b) => b[1] - a[1]).
        slice(0, 10).
        map(([userId, count]) => ({
          userId,
          email: emailMap.get(userId) || 'Unbekannt',
          playCount: count,
          lastPlayed: null
        }));

        setTopUsers(sortedUsers);
      }

      // Daily stats for chart
      const days = timeRange === '7d' ? 7 : timeRange === '30d' ? 30 : 90;
      const dailyMap = new Map<string, number>();

      for (let i = 0; i < days; i++) {
        const date = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
        const dateStr = date.toISOString().split('T')[0];
        dailyMap.set(dateStr, 0);
      }

      const { data: dailyPlays } = await supabase.
      from('music_plays').
      select('played_at').
      gte('played_at', new Date(now.getTime() - days * 24 * 60 * 60 * 1000).toISOString());

      if (dailyPlays) {
        for (const play of dailyPlays) {
          const dateStr = play.played_at.split('T')[0];
          dailyMap.set(dateStr, (dailyMap.get(dateStr) || 0) + 1);
        }
      }

      const dailyStatsArray = Array.from(dailyMap.entries()).
      map(([date, playCount]) => ({ date, playCount })).
      sort((a, b) => a.date.localeCompare(b.date));

      setDailyStats(dailyStatsArray);
      setLoading(false);
    };

    loadStats();
  }, [tracks, timeRange]);

  const maxDailyPlays = Math.max(...dailyStats.map((d) => d.playCount), 1);

  if (loading) {
    return (
      <div className="p-6 flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>);

  }

  return (
    <div className="p-6 flex flex-col gap-6">
      <h2 className="text-xl font-bold flex items-center gap-2">
        <BarChart3 className="w-6 h-6" />
        Statistiken
      </h2>
      
      {/* Overview cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-muted rounded-xl p-4">
          <div className="flex items-center gap-2 text-text-muted mb-2">
            <Play className="w-4 h-4" />
            <span className="text-sm">Gesamt</span>
          </div>
          <p className="text-2xl font-bold">{totalPlays.toLocaleString()}</p>
          <p className="text-xs text-text-muted">Wiedergaben</p>
        </div>
        
        <div className="bg-muted rounded-xl p-4">
          <div className="flex items-center gap-2 text-text-muted mb-2">
            <Clock className="w-4 h-4" />
            <span className="text-sm">Heute</span>
          </div>
          <p className="text-2xl font-bold">{playsToday.toLocaleString()}</p>
          <p className="text-xs text-text-muted">Wiedergaben</p>
        </div>
        
        <div className="bg-muted rounded-xl p-4">
          <div className="flex items-center gap-2 text-text-muted mb-2">
            <Calendar className="w-4 h-4" />
            <span className="text-sm">Diese Woche</span>
          </div>
          <p className="text-2xl font-bold">{playsThisWeek.toLocaleString()}</p>
          <p className="text-xs text-text-muted">Wiedergaben</p>
        </div>
        
        <div className="bg-muted rounded-xl p-4">
          <div className="flex items-center gap-2 text-text-muted mb-2">
            <Users className="w-4 h-4" />
            <span className="text-sm">Hörer</span>
          </div>
          <p className="text-2xl font-bold">{totalUsers.toLocaleString()}</p>
          <p className="text-xs text-text-muted">Einzigartig</p>
        </div>
      </div>
      
      {/* Time range selector */}
      <div className="flex gap-2">
        {(['7d', '30d', 'all'] as const).map((range) =>
        <button
        key={range}
        onClick={() => setTimeRange(range)}
        className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
        timeRange === range ?
        'bg-primary text-primary-foreground' :
        'bg-muted hover:bg-muted-foreground/10'}`
        }>

            {range === '7d' ? '7 Tage' : range === '30d' ? '30 Tage' : 'Alle Zeit'}
          </button>
        )}
      </div>
      
      {/* Chart */}
      <div className="bg-muted rounded-xl p-4">
        <h3 className="font-medium mb-4">Wiedergaben pro Tag</h3>
        <div className="h-40 flex items-end gap-1">
          {dailyStats.map((day, index) =>
          <div
          key={day.date}
          className="flex-1 min-w-0 group relative">

              <div
            className="bg-primary rounded-t transition-all hover:bg-primary/80"
            style={{ height: `${day.playCount / maxDailyPlays * 100}%`, minHeight: day.playCount > 0 ? 4 : 0 }} />

              <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2 py-1 bg-surface border border-border rounded text-xs whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-10">
                {new Date(day.date).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' })}: {day.playCount}
              </div>
            </div>
          )}
        </div>
        <div className="flex justify-between text-xs text-text-muted mt-2">
          <span>{dailyStats[0]?.date ? new Date(dailyStats[0].date).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' }) : ''}</span>
          <span>{dailyStats[dailyStats.length - 1]?.date ? new Date(dailyStats[dailyStats.length - 1].date).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' }) : ''}</span>
        </div>
      </div>
      
      {/* Top tracks and users */}
      <div className="grid md:grid-cols-2 gap-6">
        {/* Top tracks */}
        <div className="bg-muted rounded-xl p-4">
          <h3 className="font-medium mb-4 flex items-center gap-2">
            <TrendingUp className="w-4 h-4" />
            Top Titel
          </h3>
          {topTracks.length === 0 ?
          <p className="text-text-muted text-sm">Noch keine Daten</p> :

          <div className="flex flex-col gap-2">
              {topTracks.map((track, index) =>
            <div key={track.trackId} className="flex items-center gap-3">
                  <span className="w-6 text-center text-sm text-text-muted font-medium">
                    {index + 1}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{track.title}</p>
                    <p className="text-xs text-text-muted truncate">{track.artist || 'Unbekannt'}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-medium">{track.playCount}</p>
                    <p className="text-xs text-text-muted">{track.uniqueListeners} Hörer</p>
                  </div>
                </div>
            )}
            </div>
          }
        </div>
        
        {/* Top users */}
        <div className="bg-muted rounded-xl p-4">
          <h3 className="font-medium mb-4 flex items-center gap-2">
            <Users className="w-4 h-4" />
            Top Hörer
          </h3>
          {topUsers.length === 0 ?
          <p className="text-text-muted text-sm">Noch keine Daten</p> :

          <div className="flex flex-col gap-2">
              {topUsers.map((user, index) =>
            <div key={user.userId} className="flex items-center gap-3">
                  <span className="w-6 text-center text-sm text-text-muted font-medium">
                    {index + 1}
                  </span>
                  <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center">
                    <span className="text-sm font-medium text-primary">
                      {user.email.charAt(0).toUpperCase()}
                    </span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{user.email}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-medium">{user.playCount}</p>
                    <p className="text-xs text-text-muted">Plays</p>
                  </div>
                </div>
            )}
            </div>
          }
        </div>
      </div>
      
      {/* Library stats */}
      <div className="bg-muted rounded-xl p-4">
        <h3 className="font-medium mb-4 flex items-center gap-2">
          <Music className="w-4 h-4" />
          Bibliothek
        </h3>
        <div className="grid grid-cols-3 gap-4 text-center">
          <div>
            <p className="text-2xl font-bold">{tracks.length}</p>
            <p className="text-xs text-text-muted">Titel</p>
          </div>
          <div>
            <p className="text-2xl font-bold">
              {new Set(tracks.map((t) => t.album_id).filter(Boolean)).size}
            </p>
            <p className="text-xs text-text-muted">Alben</p>
          </div>
          <div>
            <p className="text-2xl font-bold">
              {new Set(tracks.map((t) => t.artist).filter(Boolean)).size}
            </p>
            <p className="text-xs text-text-muted">Künstler</p>
          </div>
        </div>
      </div>
    </div>);

}