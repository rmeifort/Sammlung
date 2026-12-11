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
    <div data-ev-id="ev_01cedd5386"
    className="fixed top-16 right-4 z-40 bg-surface/95 backdrop-blur-md border border-border rounded-xl shadow-xl overflow-hidden w-72 cursor-pointer transition-all duration-300 hover:shadow-2xl"
    onClick={onExpand}>

      {/* Progress bar */}
      <div data-ev-id="ev_12b9faef97" className="h-1 bg-muted">
        <div data-ev-id="ev_6e96ded5d3"
        className="h-full bg-primary transition-all"
        style={{ width: `${progressPercent}%` }} />

      </div>
      
      <div data-ev-id="ev_4048240f32" className="flex items-center gap-3 p-3">
        {/* Cover */}
        {currentTrack.coverUrl ?
        <img data-ev-id="ev_07fe351338"
        src={currentTrack.coverUrl}
        alt={currentTrack.title}
        className="w-10 h-10 rounded-lg object-cover" /> :


        <div data-ev-id="ev_53e2184b74" className="w-10 h-10 rounded-lg bg-muted flex items-center justify-center">
            <div data-ev-id="ev_b2bba5ce34" className="w-4 h-4 rounded-full bg-primary/50" />
          </div>
        }
        
        {/* Track info */}
        <div data-ev-id="ev_b010c53471" className="flex-1 min-w-0">
          <p data-ev-id="ev_40de729565" className="text-sm font-medium text-text truncate">
            {currentTrack.title}
          </p>
          <p data-ev-id="ev_8411fd11f4" className="text-xs text-text-muted truncate">
            {currentTrack.artist || 'Unbekannt'}
          </p>
        </div>
        
        {/* Controls */}
        <div data-ev-id="ev_7766c8b883" className="flex items-center gap-1">
          <button data-ev-id="ev_ef2b760d95"
          onClick={(e) => {
            e.stopPropagation();
            togglePlay();
          }}
          className="p-2 rounded-full bg-primary text-primary-foreground hover:bg-primary/90 transition-colors">

            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
          </button>
          <button data-ev-id="ev_8e5ad4fb91"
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