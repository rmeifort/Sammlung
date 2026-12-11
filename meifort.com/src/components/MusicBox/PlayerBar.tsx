import { useState, useRef } from 'react';
import {
  Play, Pause, SkipBack, SkipForward, Repeat, Shuffle,
  Volume2, VolumeX, ListMusic, Heart, MoreHorizontal,
  Plus, ChevronUp, ChevronDown } from
'lucide-react';
import { useMusic } from '@/contexts/MusicContext';
import WaveformVisualizer from './WaveformVisualizer';
import type { MusicTrack } from './types';

interface PlayerBarProps {
  onToggleQueue: () => void;
  queueOpen: boolean;
  onAddToPlaylist: (track: MusicTrack) => void;
}

export default function PlayerBar({ onToggleQueue, queueOpen, onAddToPlaylist }: PlayerBarProps) {
  const {
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    volume,
    isMuted,
    isRepeat,
    isShuffle,
    togglePlay,
    seekTo,
    setVolume,
    toggleMute,
    toggleRepeat,
    toggleShuffle,
    playNext,
    playPrevious,
    toggleFavorite,
    isFavorite,
    addToQueue
  } = useMusic();

  const [showVolumeSlider, setShowVolumeSlider] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);

  // Touch swipe handling
  const touchStartX = useRef<number | null>(null);
  const swipeThreshold = 80;

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null) return;

    const touchEndX = e.changedTouches[0].clientX;
    const diff = touchEndX - touchStartX.current;

    if (Math.abs(diff) > swipeThreshold) {
      if (diff > 0) {
        // Swipe right - previous track
        playPrevious();
      } else {
        // Swipe left - next track
        playNext();
      }
    }

    touchStartX.current = null;
  };

  // Format time
  const formatTime = (seconds: number) => {
    if (!isFinite(seconds)) return '0:00';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const progressPercent = duration > 0 ? currentTime / duration * 100 : 0;

  // Simple progress bar seek
  const handleProgressClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const percent = (e.clientX - rect.left) / rect.width;
    seekTo(percent * duration);
  };

  if (!currentTrack) return null;

  const favorite = isFavorite(currentTrack.id);

  return (
    <div data-ev-id="ev_7486e69f2b" className={`fixed bottom-0 left-0 right-0 z-50 transition-all duration-300 ${
    isExpanded ? 'h-[280px]' : 'h-auto'}`
    }>
      {/* Expanded view with waveform */}
      {isExpanded &&
      <div data-ev-id="ev_13c9195f3d" className="bg-gradient-to-t from-background via-surface to-transparent p-4 pb-0">
          {/* Track info large */}
          <div data-ev-id="ev_0303645f94" className="flex items-center gap-4 mb-4">
            {currentTrack.coverUrl ?
          <img data-ev-id="ev_f67e00c8f8"
          src={currentTrack.coverUrl}
          alt={currentTrack.title}
          className="w-20 h-20 rounded-lg object-cover shadow-lg" /> :


          <div data-ev-id="ev_cf4eb7a90d" className="w-20 h-20 rounded-lg bg-muted flex items-center justify-center">
                <ListMusic className="w-8 h-8 text-text-muted" />
              </div>
          }
            <div data-ev-id="ev_ff12d42fc9" className="flex-1 min-w-0">
              <h3 data-ev-id="ev_f985a94f72" className="text-xl font-bold text-text truncate">{currentTrack.title}</h3>
              <p data-ev-id="ev_655288fe56" className="text-text-muted truncate">{currentTrack.artist || 'Unbekannter Künstler'}</p>
            </div>
          </div>
          
          {/* Waveform */}
          <div data-ev-id="ev_0b07cf8217" className="mb-4">
            <WaveformVisualizer
            audioUrl={currentTrack.url}
            currentTime={currentTime}
            duration={duration}
            onSeek={seekTo}
            height={60} />

          </div>
          
          {/* Time display */}
          <div data-ev-id="ev_b6f32d4957" className="flex justify-between text-sm text-text-muted mb-4">
            <span data-ev-id="ev_9de1799464">{formatTime(currentTime)}</span>
            <span data-ev-id="ev_2982021c55">{formatTime(duration)}</span>
          </div>
        </div>
      }
      
      {/* Compact bar */}
      <div data-ev-id="ev_8b48a1758a" className="bg-gradient-to-t from-background via-surface to-surface border-t border-border">
        {/* Progress bar */}
        {!isExpanded &&
        <div data-ev-id="ev_f3153cf051"
        className="h-1 bg-muted cursor-pointer group"
        onClick={handleProgressClick}>

            <div data-ev-id="ev_58cf168b45"
          className="h-full bg-primary relative transition-all"
          style={{ width: `${progressPercent}%` }}>

              <div data-ev-id="ev_e038483faa" className="absolute right-0 top-1/2 -translate-y-1/2 w-3 h-3 bg-primary rounded-full opacity-0 group-hover:opacity-100 transition-opacity shadow-lg" />
            </div>
          </div>
        }
        
        <div data-ev-id="ev_859602fe85"
        className="flex items-center gap-4 p-3 md:p-4"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}>

          {/* Track info */}
          <div data-ev-id="ev_804e8392cf" className="flex items-center gap-3 flex-1 min-w-0">
            {currentTrack.coverUrl ?
            <img data-ev-id="ev_0a1a0c14cf"
            src={currentTrack.coverUrl}
            alt={currentTrack.title}
            className="w-12 h-12 md:w-14 md:h-14 rounded-lg object-cover shadow-md" /> :


            <div data-ev-id="ev_ea0b27bff8" className="w-12 h-12 md:w-14 md:h-14 rounded-lg bg-muted flex items-center justify-center">
                <ListMusic className="w-6 h-6 text-text-muted" />
              </div>
            }
            <div data-ev-id="ev_bd41cd65a4" className="min-w-0 flex-1">
              <p data-ev-id="ev_eefc79aee6" className="font-semibold text-text truncate text-sm md:text-base">
                {currentTrack.title}
              </p>
              <p data-ev-id="ev_9436581dc1" className="text-xs md:text-sm text-text-muted truncate">
                {currentTrack.artist || 'Unbekannter Künstler'}
              </p>
              {!isExpanded &&
              <p data-ev-id="ev_a805eaa5d7" className="text-xs text-text-muted md:hidden">
                  {formatTime(currentTime)} / {formatTime(duration)}
                </p>
              }
            </div>
          </div>
          
          {/* Center controls */}
          <div data-ev-id="ev_4534ba63cf" className="flex items-center gap-2 md:gap-3">
            <button data-ev-id="ev_7eebfbd7d4"
            onClick={toggleShuffle}
            className={`p-2 rounded-full transition-colors hidden md:block ${
            isShuffle ? 'text-primary' : 'text-text-muted hover:text-text'}`
            }>

              <Shuffle className="w-4 h-4" />
            </button>
            
            <button data-ev-id="ev_556cf94c71"
            onClick={playPrevious}
            className="p-2 rounded-full text-text hover:bg-muted transition-colors">

              <SkipBack className="w-5 h-5" />
            </button>
            
            <button data-ev-id="ev_c609151d5d"
            onClick={togglePlay}
            className="p-3 md:p-4 rounded-full bg-primary text-primary-foreground hover:bg-primary/90 transition-colors shadow-lg">

              {isPlaying ? <Pause className="w-6 h-6" /> : <Play className="w-6 h-6 ml-0.5" />}
            </button>
            
            <button data-ev-id="ev_934897909f"
            onClick={playNext}
            className="p-2 rounded-full text-text hover:bg-muted transition-colors">

              <SkipForward className="w-5 h-5" />
            </button>
            
            <button data-ev-id="ev_bc43fd657d"
            onClick={toggleRepeat}
            className={`p-2 rounded-full transition-colors hidden md:block ${
            isRepeat ? 'text-primary' : 'text-text-muted hover:text-text'}`
            }>

              <Repeat className="w-4 h-4" />
            </button>
          </div>
          
          {/* Right controls */}
          <div data-ev-id="ev_7f52f2a166" className="flex items-center gap-2 md:gap-3 flex-1 justify-end">
            {/* Time display - desktop */}
            {!isExpanded &&
            <div data-ev-id="ev_5c796110b0" className="hidden md:flex items-center gap-2 text-xs text-text-muted">
                <span data-ev-id="ev_f2d9526035" className="tabular-nums">{formatTime(currentTime)}</span>
                <span data-ev-id="ev_42f2e4afaf">/</span>
                <span data-ev-id="ev_1abab42787" className="tabular-nums">{formatTime(duration)}</span>
              </div>
            }
            
            {/* Favorite button */}
            <button data-ev-id="ev_837813e017"
            onClick={() => toggleFavorite(currentTrack.id)}
            className={`p-2 rounded-full transition-colors ${
            favorite ? 'text-red-500' : 'text-text-muted hover:text-text'}`
            }>

              <Heart className={`w-5 h-5 ${favorite ? 'fill-current' : ''}`} />
            </button>
            
            {/* Volume - desktop */}
            <div data-ev-id="ev_238c4fd039"
            className="relative hidden md:block"
            onMouseEnter={() => setShowVolumeSlider(true)}
            onMouseLeave={() => setShowVolumeSlider(false)}>

              <button data-ev-id="ev_31f69bf608"
              onClick={toggleMute}
              className="p-2 rounded-full text-text-muted hover:text-text transition-colors">

                {isMuted || volume === 0 ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
              </button>
              
              {showVolumeSlider &&
              <div data-ev-id="ev_3f913184d2" className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 p-3 bg-surface border border-border rounded-lg shadow-xl">
                  <input data-ev-id="ev_12e5ecd00c"
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={isMuted ? 0 : volume}
                onChange={(e) => setVolume(parseFloat(e.target.value))}
                className="w-24 h-1 bg-muted rounded-full appearance-none cursor-pointer"
                style={{
                  background: `linear-gradient(to right, var(--color-primary) 0%, var(--color-primary) ${volume * 100}%, var(--color-muted) ${volume * 100}%, var(--color-muted) 100%)`
                }} />

                </div>
              }
            </div>
            
            {/* Queue button */}
            <button data-ev-id="ev_2126495ed5"
            onClick={onToggleQueue}
            className={`p-2 rounded-full transition-colors ${
            queueOpen ? 'text-primary' : 'text-text-muted hover:text-text'}`
            }>

              <ListMusic className="w-5 h-5" />
            </button>
            
            {/* More menu */}
            <div data-ev-id="ev_d9cf25c5ee" className="relative">
              <button data-ev-id="ev_cdccfd17e7"
              onClick={() => setShowMoreMenu(!showMoreMenu)}
              className="p-2 rounded-full text-text-muted hover:text-text transition-colors">

                <MoreHorizontal className="w-5 h-5" />
              </button>
              
              {showMoreMenu &&
              <div data-ev-id="ev_bc74de524b" className="absolute bottom-full right-0 mb-2 w-48 bg-surface border border-border rounded-lg shadow-xl overflow-hidden">
                  <button data-ev-id="ev_0ab5f058b5"
                onClick={() => {
                  addToQueue(currentTrack);
                  setShowMoreMenu(false);
                }}
                className="w-full px-4 py-3 text-left text-sm hover:bg-muted transition-colors flex items-center gap-3">

                    <Plus className="w-4 h-4" />
                    Zur Warteschlange
                  </button>
                  <button data-ev-id="ev_47fac00a6d"
                onClick={() => {
                  onAddToPlaylist(currentTrack);
                  setShowMoreMenu(false);
                }}
                className="w-full px-4 py-3 text-left text-sm hover:bg-muted transition-colors flex items-center gap-3">

                    <ListMusic className="w-4 h-4" />
                    Zu Playlist hinzufügen
                  </button>
                </div>
              }
            </div>
            
            {/* Expand/collapse button */}
            <button data-ev-id="ev_020f298373"
            onClick={() => setIsExpanded(!isExpanded)}
            className="p-2 rounded-full text-text-muted hover:text-text transition-colors">

              {isExpanded ? <ChevronDown className="w-5 h-5" /> : <ChevronUp className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>
      
      {/* Click outside to close menu */}
      {showMoreMenu &&
      <div data-ev-id="ev_b375785b8a"
      className="fixed inset-0 z-[-1]"
      onClick={() => setShowMoreMenu(false)} />

      }
    </div>);

}