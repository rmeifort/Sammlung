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
    <div className={`fixed bottom-0 left-0 right-0 z-50 transition-all duration-300 ${
    isExpanded ? 'h-[280px]' : 'h-auto'}`
    }>
      {/* Expanded view with waveform */}
      {isExpanded &&
      <div className="bg-gradient-to-t from-background via-surface to-transparent p-4 pb-0">
          {/* Track info large */}
          <div className="flex items-center gap-4 mb-4">
            {currentTrack.coverUrl ?
          <img
          src={currentTrack.coverUrl}
          alt={currentTrack.title}
          className="w-20 h-20 rounded-lg object-cover shadow-lg" /> :


          <div className="w-20 h-20 rounded-lg bg-muted flex items-center justify-center">
                <ListMusic className="w-8 h-8 text-text-muted" />
              </div>
          }
            <div className="flex-1 min-w-0">
              <h3 className="text-xl font-bold text-text truncate">{currentTrack.title}</h3>
              <p className="text-text-muted truncate">{currentTrack.artist || 'Unbekannter Künstler'}</p>
            </div>
          </div>
          
          {/* Waveform */}
          <div className="mb-4">
            <WaveformVisualizer
            audioUrl={currentTrack.url}
            currentTime={currentTime}
            duration={duration}
            onSeek={seekTo}
            height={60} />

          </div>
          
          {/* Time display */}
          <div className="flex justify-between text-sm text-text-muted mb-4">
            <span>{formatTime(currentTime)}</span>
            <span>{formatTime(duration)}</span>
          </div>
        </div>
      }
      
      {/* Compact bar */}
      <div className="bg-gradient-to-t from-background via-surface to-surface border-t border-border">
        {/* Progress bar */}
        {!isExpanded &&
        <div
        className="h-1 bg-muted cursor-pointer group"
        onClick={handleProgressClick}>

            <div
          className="h-full bg-primary relative transition-all"
          style={{ width: `${progressPercent}%` }}>

              <div className="absolute right-0 top-1/2 -translate-y-1/2 w-3 h-3 bg-primary rounded-full opacity-0 group-hover:opacity-100 transition-opacity shadow-lg" />
            </div>
          </div>
        }
        
        <div
        className="flex items-center gap-4 p-3 md:p-4"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}>

          {/* Track info */}
          <div className="flex items-center gap-3 flex-1 min-w-0">
            {currentTrack.coverUrl ?
            <img
            src={currentTrack.coverUrl}
            alt={currentTrack.title}
            className="w-12 h-12 md:w-14 md:h-14 rounded-lg object-cover shadow-md" /> :


            <div className="w-12 h-12 md:w-14 md:h-14 rounded-lg bg-muted flex items-center justify-center">
                <ListMusic className="w-6 h-6 text-text-muted" />
              </div>
            }
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-text truncate text-sm md:text-base">
                {currentTrack.title}
              </p>
              <p className="text-xs md:text-sm text-text-muted truncate">
                {currentTrack.artist || 'Unbekannter Künstler'}
              </p>
              {!isExpanded &&
              <p className="text-xs text-text-muted md:hidden">
                  {formatTime(currentTime)} / {formatTime(duration)}
                </p>
              }
            </div>
          </div>
          
          {/* Center controls */}
          <div className="flex items-center gap-2 md:gap-3">
            <button
            onClick={toggleShuffle}
            className={`p-2 rounded-full transition-colors hidden md:block ${
            isShuffle ? 'text-primary' : 'text-text-muted hover:text-text'}`
            }>

              <Shuffle className="w-4 h-4" />
            </button>
            
            <button
            onClick={playPrevious}
            className="p-2 rounded-full text-text hover:bg-muted transition-colors">

              <SkipBack className="w-5 h-5" />
            </button>
            
            <button
            onClick={togglePlay}
            className="p-3 md:p-4 rounded-full bg-primary text-primary-foreground hover:bg-primary/90 transition-colors shadow-lg">

              {isPlaying ? <Pause className="w-6 h-6" /> : <Play className="w-6 h-6 ml-0.5" />}
            </button>
            
            <button
            onClick={playNext}
            className="p-2 rounded-full text-text hover:bg-muted transition-colors">

              <SkipForward className="w-5 h-5" />
            </button>
            
            <button
            onClick={toggleRepeat}
            className={`p-2 rounded-full transition-colors hidden md:block ${
            isRepeat ? 'text-primary' : 'text-text-muted hover:text-text'}`
            }>

              <Repeat className="w-4 h-4" />
            </button>
          </div>
          
          {/* Right controls */}
          <div className="flex items-center gap-2 md:gap-3 flex-1 justify-end">
            {/* Time display - desktop */}
            {!isExpanded &&
            <div className="hidden md:flex items-center gap-2 text-xs text-text-muted">
                <span className="tabular-nums">{formatTime(currentTime)}</span>
                <span>/</span>
                <span className="tabular-nums">{formatTime(duration)}</span>
              </div>
            }
            
            {/* Favorite button */}
            <button
            onClick={() => toggleFavorite(currentTrack.id)}
            className={`p-2 rounded-full transition-colors ${
            favorite ? 'text-red-500' : 'text-text-muted hover:text-text'}`
            }>

              <Heart className={`w-5 h-5 ${favorite ? 'fill-current' : ''}`} />
            </button>
            
            {/* Volume - desktop */}
            <div
            className="relative hidden md:block"
            onMouseEnter={() => setShowVolumeSlider(true)}
            onMouseLeave={() => setShowVolumeSlider(false)}>

              <button
              onClick={toggleMute}
              className="p-2 rounded-full text-text-muted hover:text-text transition-colors">

                {isMuted || volume === 0 ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
              </button>
              
              {showVolumeSlider &&
              <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 p-3 bg-surface border border-border rounded-lg shadow-xl">
                  <input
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
            <button
            onClick={onToggleQueue}
            className={`p-2 rounded-full transition-colors ${
            queueOpen ? 'text-primary' : 'text-text-muted hover:text-text'}`
            }>

              <ListMusic className="w-5 h-5" />
            </button>
            
            {/* More menu */}
            <div className="relative">
              <button
              onClick={() => setShowMoreMenu(!showMoreMenu)}
              className="p-2 rounded-full text-text-muted hover:text-text transition-colors">

                <MoreHorizontal className="w-5 h-5" />
              </button>
              
              {showMoreMenu &&
              <div className="absolute bottom-full right-0 mb-2 w-48 bg-surface border border-border rounded-lg shadow-xl overflow-hidden">
                  <button
                onClick={() => {
                  addToQueue(currentTrack);
                  setShowMoreMenu(false);
                }}
                className="w-full px-4 py-3 text-left text-sm hover:bg-muted transition-colors flex items-center gap-3">

                    <Plus className="w-4 h-4" />
                    Zur Warteschlange
                  </button>
                  <button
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
            <button
            onClick={() => setIsExpanded(!isExpanded)}
            className="p-2 rounded-full text-text-muted hover:text-text transition-colors">

              {isExpanded ? <ChevronDown className="w-5 h-5" /> : <ChevronUp className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>
      
      {/* Click outside to close menu */}
      {showMoreMenu &&
      <div
      className="fixed inset-0 z-[-1]"
      onClick={() => setShowMoreMenu(false)} />

      }
    </div>);

}