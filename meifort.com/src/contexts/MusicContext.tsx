import { createContext, useContext, useState, useCallback, useRef, useEffect, type ReactNode } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import type { MusicTrack, QueueItem, MusicPlaylist } from '@/components/MusicBox/types';

interface MusicContextType {
  // Player state
  currentTrack: MusicTrack | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  isRepeat: boolean;
  isShuffle: boolean;
  audioRef: React.RefObject<HTMLAudioElement | null>;

  // Queue
  queue: QueueItem[];
  queueIndex: number;

  // Favorites
  favorites: Set<string>;

  // Playlists
  playlists: MusicPlaylist[];

  // Actions
  playTrack: (track: MusicTrack) => void;
  togglePlay: () => void;
  seekTo: (time: number) => void;
  setVolume: (volume: number) => void;
  toggleMute: () => void;
  toggleRepeat: () => void;
  toggleShuffle: () => void;
  playNext: () => void;
  playPrevious: () => void;

  // Queue actions
  addToQueue: (track: MusicTrack) => void;
  removeFromQueue: (queueId: string) => void;
  clearQueue: () => void;
  playFromQueue: (index: number) => void;
  reorderQueue: (fromIndex: number, toIndex: number) => void;

  // Favorites actions
  toggleFavorite: (trackId: string) => Promise<void>;
  isFavorite: (trackId: string) => boolean;

  // Playlist actions
  createPlaylist: (name: string, description?: string) => Promise<MusicPlaylist | null>;
  deletePlaylist: (playlistId: string) => Promise<void>;
  addToPlaylist: (playlistId: string, trackId: string) => Promise<void>;
  removeFromPlaylist: (playlistId: string, trackId: string) => Promise<void>;
  refreshPlaylists: () => Promise<void>;

  // Track list for navigation
  setTrackList: (tracks: MusicTrack[]) => void;
}

const MusicContext = createContext<MusicContextType | null>(null);

export function MusicProvider({ children }: {children: ReactNode;}) {
  const { user } = useAuth();
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Player state
  const [currentTrack, setCurrentTrack] = useState<MusicTrack | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [isRepeat, setIsRepeat] = useState(false);
  const [isShuffle, setIsShuffle] = useState(false);

  // Queue state
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [queueIndex, setQueueIndex] = useState(-1);

  // Track list for prev/next
  const [trackList, setTrackList] = useState<MusicTrack[]>([]);

  // Favorites
  const [favorites, setFavorites] = useState<Set<string>>(new Set());

  // Playlists
  const [playlists, setPlaylists] = useState<MusicPlaylist[]>([]);

  // Load favorites on mount
  useEffect(() => {
    if (!supabase || !user) return;

    const loadFavorites = async () => {
      const { data } = await supabase.
      from('music_favorites').
      select('track_id').
      eq('user_id', user.id);

      if (data) {
        setFavorites(new Set(data.map((f) => f.track_id)));
      }
    };

    loadFavorites();
  }, [user]);

  // Load playlists on mount
  const refreshPlaylists = useCallback(async () => {
    if (!supabase || !user) return;

    const { data } = await supabase.
    from('music_playlists').
    select('*').
    eq('user_id', user.id).
    order('sort_order');

    if (data) {
      // Get track counts for each playlist
      const playlistsWithCounts = await Promise.all(
        data.map(async (playlist) => {
          const { count } = await supabase.
          from('music_playlist_tracks').
          select('*', { count: 'exact', head: true }).
          eq('playlist_id', playlist.id);

          let coverUrl: string | undefined;
          if (playlist.cover_image_path) {
            const { data: urlData } = await supabase.storage.
            from('music').
            createSignedUrl(playlist.cover_image_path, 3600);
            coverUrl = urlData?.signedUrl;
          }

          return {
            ...playlist,
            trackCount: count ?? 0,
            coverUrl
          } as MusicPlaylist;
        })
      );

      setPlaylists(playlistsWithCounts);
    }
  }, [user]);

  useEffect(() => {
    refreshPlaylists();
  }, [refreshPlaylists]);

  // Media Session API for lock screen controls
  useEffect(() => {
    if (!currentTrack || !('mediaSession' in navigator)) return;

    navigator.mediaSession.metadata = new MediaMetadata({
      title: currentTrack.title,
      artist: currentTrack.artist || 'Unbekannter Künstler',
      album: '',
      artwork: currentTrack.coverUrl ? [
      { src: currentTrack.coverUrl, sizes: '512x512', type: 'image/jpeg' }] :
      []
    });

    navigator.mediaSession.setActionHandler('play', () => {
      audioRef.current?.play();
    });

    navigator.mediaSession.setActionHandler('pause', () => {
      audioRef.current?.pause();
    });

    navigator.mediaSession.setActionHandler('previoustrack', () => {
      playPrevious();
    });

    navigator.mediaSession.setActionHandler('nexttrack', () => {
      playNext();
    });

    navigator.mediaSession.setActionHandler('seekto', (details) => {
      if (audioRef.current && details.seekTime !== undefined) {
        audioRef.current.currentTime = details.seekTime;
      }
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentTrack]);

  // Track play in database
  const trackPlayInDb = useCallback(async (trackId: string) => {
    if (!supabase || !user) return;
    try {
      await supabase.from('music_plays').insert({
        track_id: trackId,
        user_id: user.id
      });
    } catch (err) {
      console.error('Error tracking play:', err);
    }
  }, [user]);

  // Play a track
  const playTrack = useCallback((track: MusicTrack) => {
    if (currentTrack?.id === track.id) {
      if (isPlaying) {
        audioRef.current?.pause();
      } else {
        audioRef.current?.play();
      }
    } else {
      setCurrentTrack(track);
      setIsPlaying(true);
      trackPlayInDb(track.id);
    }
  }, [currentTrack?.id, isPlaying, trackPlayInDb]);

  // Toggle play/pause
  const togglePlay = useCallback(() => {
    if (isPlaying) {
      audioRef.current?.pause();
    } else {
      audioRef.current?.play();
    }
  }, [isPlaying]);

  // Seek to time
  const seekTo = useCallback((time: number) => {
    if (audioRef.current) {
      audioRef.current.currentTime = time;
      setCurrentTime(time);
    }
  }, []);

  // Set volume
  const setVolume = useCallback((vol: number) => {
    setVolumeState(vol);
    if (audioRef.current) {
      audioRef.current.volume = vol;
    }
    if (vol > 0) {
      setIsMuted(false);
    }
  }, []);

  // Toggle mute
  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      if (audioRef.current) {
        audioRef.current.muted = !prev;
      }
      return !prev;
    });
  }, []);

  // Toggle repeat
  const toggleRepeat = useCallback(() => {
    setIsRepeat((prev) => !prev);
  }, []);

  // Toggle shuffle
  const toggleShuffle = useCallback(() => {
    setIsShuffle((prev) => !prev);
  }, []);

  // Play next track
  const playNext = useCallback(() => {
    // First check queue
    if (queue.length > 0 && queueIndex < queue.length - 1) {
      const nextIndex = queueIndex + 1;
      setQueueIndex(nextIndex);
      const nextTrack = queue[nextIndex].track;
      setCurrentTrack(nextTrack);
      setIsPlaying(true);
      trackPlayInDb(nextTrack.id);
      return;
    }

    // Fall back to track list
    const currentIndex = trackList.findIndex((t) => t.id === currentTrack?.id);
    let nextTrack: MusicTrack | null = null;

    if (isShuffle) {
      const randomIndex = Math.floor(Math.random() * trackList.length);
      nextTrack = trackList[randomIndex];
    } else if (currentIndex < trackList.length - 1) {
      nextTrack = trackList[currentIndex + 1];
    } else if (isRepeat && trackList.length > 0) {
      nextTrack = trackList[0];
    }

    if (nextTrack) {
      setCurrentTrack(nextTrack);
      setIsPlaying(true);
      trackPlayInDb(nextTrack.id);
    }
  }, [queue, queueIndex, trackList, currentTrack?.id, isShuffle, isRepeat, trackPlayInDb]);

  // Play previous track
  const playPrevious = useCallback(() => {
    // If more than 3 seconds into track, restart
    if (currentTime > 3) {
      seekTo(0);
      return;
    }

    // Check queue first
    if (queue.length > 0 && queueIndex > 0) {
      const prevIndex = queueIndex - 1;
      setQueueIndex(prevIndex);
      const prevTrack = queue[prevIndex].track;
      setCurrentTrack(prevTrack);
      setIsPlaying(true);
      trackPlayInDb(prevTrack.id);
      return;
    }

    // Fall back to track list
    const currentIndex = trackList.findIndex((t) => t.id === currentTrack?.id);
    if (currentIndex > 0) {
      const prevTrack = trackList[currentIndex - 1];
      setCurrentTrack(prevTrack);
      setIsPlaying(true);
      trackPlayInDb(prevTrack.id);
    }
  }, [currentTime, queue, queueIndex, trackList, currentTrack?.id, trackPlayInDb, seekTo]);

  // Queue actions
  const addToQueue = useCallback((track: MusicTrack) => {
    const queueItem: QueueItem = {
      track,
      queueId: `${track.id}-${Date.now()}`
    };
    setQueue((prev) => [...prev, queueItem]);
  }, []);

  const removeFromQueue = useCallback((queueId: string) => {
    setQueue((prev) => prev.filter((item) => item.queueId !== queueId));
  }, []);

  const clearQueue = useCallback(() => {
    setQueue([]);
    setQueueIndex(-1);
  }, []);

  const playFromQueue = useCallback((index: number) => {
    if (index >= 0 && index < queue.length) {
      setQueueIndex(index);
      const track = queue[index].track;
      setCurrentTrack(track);
      setIsPlaying(true);
      trackPlayInDb(track.id);
    }
  }, [queue, trackPlayInDb]);

  const reorderQueue = useCallback((fromIndex: number, toIndex: number) => {
    setQueue((prev) => {
      const newQueue = [...prev];
      const [removed] = newQueue.splice(fromIndex, 1);
      newQueue.splice(toIndex, 0, removed);
      return newQueue;
    });
  }, []);

  // Favorites actions
  const toggleFavorite = useCallback(async (trackId: string) => {
    if (!supabase || !user) return;

    const isFav = favorites.has(trackId);

    if (isFav) {
      await supabase.
      from('music_favorites').
      delete().
      eq('user_id', user.id).
      eq('track_id', trackId);

      setFavorites((prev) => {
        const next = new Set(prev);
        next.delete(trackId);
        return next;
      });
    } else {
      await supabase.
      from('music_favorites').
      insert({ user_id: user.id, track_id: trackId });

      setFavorites((prev) => new Set([...prev, trackId]));
    }
  }, [user, favorites]);

  const isFavorite = useCallback((trackId: string) => {
    return favorites.has(trackId);
  }, [favorites]);

  // Playlist actions
  const createPlaylist = useCallback(async (name: string, description?: string): Promise<MusicPlaylist | null> => {
    if (!supabase || !user) return null;

    const { data, error } = await supabase.
    from('music_playlists').
    insert({
      name,
      description: description || null,
      user_id: user.id,
      sort_order: playlists.length
    }).
    select().
    single();

    if (error || !data) return null;

    const newPlaylist: MusicPlaylist = {
      ...data,
      trackCount: 0
    };

    setPlaylists((prev) => [...prev, newPlaylist]);
    return newPlaylist;
  }, [user, playlists.length]);

  const deletePlaylist = useCallback(async (playlistId: string) => {
    if (!supabase) return;

    const coverPath = playlists.find((p) => p.id === playlistId)?.cover_image_path;

    await supabase.
    from('music_playlists').
    delete().
    eq('id', playlistId);

    if (coverPath) {
      await supabase.storage.from('music').remove([coverPath]);
    }

    setPlaylists((prev) => prev.filter((p) => p.id !== playlistId));
  }, [playlists]);

  const addToPlaylist = useCallback(async (playlistId: string, trackId: string) => {
    if (!supabase) return;

    const { count } = await supabase.
    from('music_playlist_tracks').
    select('*', { count: 'exact', head: true }).
    eq('playlist_id', playlistId);

    await supabase.
    from('music_playlist_tracks').
    insert({
      playlist_id: playlistId,
      track_id: trackId,
      sort_order: count ?? 0
    });

    // Update local count
    setPlaylists((prev) => prev.map((p) =>
    p.id === playlistId ?
    { ...p, trackCount: (p.trackCount ?? 0) + 1 } :
    p
    ));
  }, []);

  const removeFromPlaylist = useCallback(async (playlistId: string, trackId: string) => {
    if (!supabase) return;

    await supabase.
    from('music_playlist_tracks').
    delete().
    eq('playlist_id', playlistId).
    eq('track_id', trackId);

    // Update local count
    setPlaylists((prev) => prev.map((p) =>
    p.id === playlistId ?
    { ...p, trackCount: Math.max(0, (p.trackCount ?? 1) - 1) } :
    p
    ));
  }, []);

  // Audio event handlers - must be called from the audio element
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const handleTimeUpdate = () => setCurrentTime(audio.currentTime);
    const handleLoadedMetadata = () => setDuration(audio.duration);
    const handlePlay = () => setIsPlaying(true);
    const handlePause = () => setIsPlaying(false);
    const handleEnded = () => {
      if (isRepeat && !queue.length) {
        audio.currentTime = 0;
        audio.play();
      } else {
        playNext();
      }
    };

    audio.addEventListener('timeupdate', handleTimeUpdate);
    audio.addEventListener('loadedmetadata', handleLoadedMetadata);
    audio.addEventListener('play', handlePlay);
    audio.addEventListener('pause', handlePause);
    audio.addEventListener('ended', handleEnded);

    return () => {
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('loadedmetadata', handleLoadedMetadata);
      audio.removeEventListener('play', handlePlay);
      audio.removeEventListener('pause', handlePause);
      audio.removeEventListener('ended', handleEnded);
    };
  }, [isRepeat, queue.length, playNext]);

  // Auto-play when track changes
  useEffect(() => {
    if (currentTrack && isPlaying && audioRef.current) {
      audioRef.current.play().catch(() => {
        // Autoplay blocked
        setIsPlaying(false);
      });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentTrack?.url]);

  return (
    <MusicContext.Provider value={{
      currentTrack,
      isPlaying,
      currentTime,
      duration,
      volume,
      isMuted,
      isRepeat,
      isShuffle,
      audioRef,
      queue,
      queueIndex,
      favorites,
      playlists,
      playTrack,
      togglePlay,
      seekTo,
      setVolume,
      toggleMute,
      toggleRepeat,
      toggleShuffle,
      playNext,
      playPrevious,
      addToQueue,
      removeFromQueue,
      clearQueue,
      playFromQueue,
      reorderQueue,
      toggleFavorite,
      isFavorite,
      createPlaylist,
      deletePlaylist,
      addToPlaylist,
      removeFromPlaylist,
      refreshPlaylists,
      setTrackList
    }}>
      {children}
      {/* Hidden audio element */}
      <audio data-ev-id="ev_3ea87a11c3"
      ref={audioRef}
      src={currentTrack?.url}
      preload="metadata" />

    </MusicContext.Provider>);

}

// eslint-disable-next-line react-refresh/only-export-components
export function useMusic() {
  const context = useContext(MusicContext);
  if (!context) {
    throw new Error('useMusic must be used within a MusicProvider');
  }
  return context;
}