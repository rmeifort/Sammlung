import { X, GripVertical, Play, Trash2 } from 'lucide-react';
import { useMusic } from '@/contexts/MusicContext';
import { useState } from 'react';

interface QueueDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function QueueDrawer({ isOpen, onClose }: QueueDrawerProps) {
  const {
    queue,
    queueIndex,
    currentTrack,
    playFromQueue,
    removeFromQueue,
    clearQueue,
    reorderQueue
  } = useMusic();

  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);

  const handleDragStart = (index: number) => {
    setDraggedIndex(index);
  };

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    if (draggedIndex !== null && draggedIndex !== index) {
      reorderQueue(draggedIndex, index);
      setDraggedIndex(index);
    }
  };

  const handleDragEnd = () => {
    setDraggedIndex(null);
  };

  return (
    <>
      {/* Backdrop */}
      {isOpen &&
      <div
      className="fixed inset-0 bg-black/50 z-40 md:hidden"
      onClick={onClose} />

      }
      
      {/* Drawer */}
      <div
      className={`fixed top-0 right-0 h-full w-full max-w-md bg-surface border-l border-border z-50 transform transition-transform duration-300 ${
      isOpen ? 'translate-x-0' : 'translate-x-full'}`
      }>

        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-border">
          <h2 className="text-lg font-bold">Warteschlange</h2>
          <div className="flex items-center gap-2">
            {queue.length > 0 &&
            <button
            onClick={clearQueue}
            className="px-3 py-1.5 text-sm text-text-muted hover:text-text hover:bg-muted rounded-lg transition-colors">

                Leeren
              </button>
            }
            <button
            onClick={onClose}
            className="p-2 rounded-full hover:bg-muted transition-colors">

              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
        
        {/* Current track */}
        {currentTrack &&
        <div className="p-4 border-b border-border">
            <p className="text-xs text-text-muted uppercase tracking-wider mb-2">Aktueller Titel</p>
            <div className="flex items-center gap-3">
              {currentTrack.coverUrl ?
            <img
            src={currentTrack.coverUrl}
            alt={currentTrack.title}
            className="w-12 h-12 rounded-lg object-cover" /> :


            <div className="w-12 h-12 rounded-lg bg-muted flex items-center justify-center">
                  <div className="w-4 h-4 rounded-full bg-primary animate-pulse" />
                </div>
            }
              <div className="flex-1 min-w-0">
                <p className="font-medium truncate">{currentTrack.title}</p>
                <p className="text-sm text-text-muted truncate">
                  {currentTrack.artist || 'Unbekannter Künstler'}
                </p>
              </div>
            </div>
          </div>
        }
        
        {/* Queue list */}
        <div className="flex-1 overflow-y-auto p-4" style={{ maxHeight: 'calc(100vh - 200px)' }}>
          {queue.length === 0 ?
          <div className="text-center py-12 text-text-muted">
              <p className="text-lg mb-2">Warteschlange leer</p>
              <p className="text-sm">Füge Titel hinzu, um sie als nächstes abzuspielen</p>
            </div> :

          <>
              <p className="text-xs text-text-muted uppercase tracking-wider mb-3">
                Nächste Titel ({queue.length})
              </p>
              <div className="flex flex-col gap-1">
                {queue.map((item, index) =>
              <div
              key={item.queueId}
              draggable
              onDragStart={() => handleDragStart(index)}
              onDragOver={(e) => handleDragOver(e, index)}
              onDragEnd={handleDragEnd}
              className={`flex items-center gap-3 p-3 rounded-lg transition-colors ${
              index === queueIndex ?
              'bg-primary/10 border border-primary/20' :
              'hover:bg-muted'} ${
              draggedIndex === index ? 'opacity-50' : ''}`}>

                    <div className="cursor-grab text-text-muted hover:text-text">
                      <GripVertical className="w-4 h-4" />
                    </div>
                    
                    {item.track.coverUrl ?
                <img
                src={item.track.coverUrl}
                alt={item.track.title}
                className="w-10 h-10 rounded object-cover" /> :


                <div className="w-10 h-10 rounded bg-muted flex items-center justify-center">
                        <div className="w-3 h-3 rounded-full bg-text-muted" />
                      </div>
                }
                    
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{item.track.title}</p>
                      <p className="text-xs text-text-muted truncate">
                        {item.track.artist || 'Unbekannt'}
                      </p>
                    </div>
                    
                    <button
                onClick={() => playFromQueue(index)}
                className="p-2 rounded-full hover:bg-muted-foreground/10 transition-colors">

                      <Play className="w-4 h-4" />
                    </button>
                    
                    <button
                onClick={() => removeFromQueue(item.queueId)}
                className="p-2 rounded-full hover:bg-red-500/10 text-text-muted hover:text-red-500 transition-colors">

                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
              )}
              </div>
            </>
          }
        </div>
      </div>
    </>);

}