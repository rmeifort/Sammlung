export interface MusicAlbum {
  id: string;
  title: string;
  artist: string | null;
  cover_image_path: string | null;
  description: string | null;
  release_year: number | null;
  sort_order: number;
  created_by: string;
  created_at: string;
  coverUrl?: string;
  trackCount?: number;
}

export interface MusicTrack {
  id: string;
  title: string;
  artist: string | null;
  file_path: string;
  cover_image_path: string | null;
  duration: number | null;
  sort_order: number;
  uploaded_by: string;
  created_at: string;
  album_id: string | null;
  track_number: number | null;
  url?: string;
  coverUrl?: string;
}

export interface MusicPlaylist {
  id: string;
  name: string;
  description: string | null;
  cover_image_path: string | null;
  user_id: string;
  is_public: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
  coverUrl?: string;
  trackCount?: number;
}

export interface PlaylistTrack {
  id: string;
  playlist_id: string;
  track_id: string;
  sort_order: number;
  added_at: string;
}

export interface MusicFavorite {
  id: string;
  user_id: string;
  track_id: string;
  created_at: string;
}

export interface QueueItem {
  track: MusicTrack;
  queueId: string; // Unique ID for queue position (same track can appear multiple times)
}

export interface PlayHistory {
  id: string;
  track_id: string;
  user_id: string;
  played_at: string;
  track?: MusicTrack;
}

// Special marker for unassigned tracks filter
export const UNASSIGNED_ALBUM: MusicAlbum = {
  id: '__unassigned__',
  title: 'Ohne Album',
  artist: null,
  cover_image_path: null,
  description: null,
  release_year: null,
  sort_order: -1,
  created_by: '',
  created_at: '',
  trackCount: 0
};

// Player state interface
export interface PlayerState {
  currentTrack: MusicTrack | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  isRepeat: boolean;
  isShuffle: boolean;
  queue: QueueItem[];
  queueIndex: number;
}
