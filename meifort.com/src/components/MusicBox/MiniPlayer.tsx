import { Play, Pause, SkipForward, X } from 'lucide-react';
import { useMusic } from '@/contexts/MusicContext';

interface MiniPlayerProps {
  visible: boolean;
  onExpand: () => void;
}

export default function MiniPlayer({ visible, onExpand }: MiniPlayerProps) {
  const {
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    togglePlay,
    playNext
  } = useMusic();

  if (!currentTrack || !visible) return null;

  const progressPercent = duration > 0 ? currentTime / duration * 100 : 0;

  return (
    <div
    className="fixed top-16 right-4 z-40 bg-surface/95 backdrop-blur-md border border-border rounded-xl shadow-xl overflow-hidden w-72 cursor-pointer transition-all duration-300 hover:shadow-2xl"
    onClick={onExpand}>

      {/* Progress bar */}
      <div className="h-1 bg-muted">
        <div
        className="h-full bg-primary transition-all"
        style={{ width: `${progressPercent}%` }} />

      </div>
      
      <div className="flex items-center gap-3 p-3">
        {/* Cover */}
        {currentTrack.coverUrl ?
        <img
        src={currentTrack.coverUrl}
        alt={currentTrack.title}
        className="w-10 h-10 rounded-lg object-cover" /> :


        <div className="w-10 h-10 rounded-lg bg-muted flex items-center justify-center">
            <div className="w-4 h-4 rounded-full bg-primary/50" />
          </div>
        }
        
        {/* Track info */}
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-text truncate">
            {currentTrack.title}
          </p>
          <p className="text-xs text-text-muted truncate">
            {currentTrack.artist || 'Unbekannt'}
          </p>
        </div>
        
        {/* Controls */}
        <div className="flex items-center gap-1">
          <button
          onClick={(e) => {
            e.stopPropagation();
            togglePlay();
          }}
          className="p-2 rounded-full bg-primary text-primary-foreground hover:bg-primary/90 transition-colors">

            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
          </button>
          <button
          onClick={(e) => {
            e.stopPropagation();
            playNext();
          }}
          className="p-2 rounded-full text-text-muted hover:text-text hover:bg-muted transition-colors">

            <SkipForward className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>);

}