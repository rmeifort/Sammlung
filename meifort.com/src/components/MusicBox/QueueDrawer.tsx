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
      <div data-ev-id="ev_08e75ded7f"
      className="fixed inset-0 bg-black/50 z-40 md:hidden"
      onClick={onClose} />

      }
      
      {/* Drawer */}
      <div data-ev-id="ev_69ab63b5eb"
      className={`fixed top-0 right-0 h-full w-full max-w-md bg-surface border-l border-border z-50 transform transition-transform duration-300 ${
      isOpen ? 'translate-x-0' : 'translate-x-full'}`
      }>

        {/* Header */}
        <div data-ev-id="ev_08c2369576" className="flex items-center justify-between p-4 border-b border-border">
          <h2 data-ev-id="ev_30b4ac267f" className="text-lg font-bold">Warteschlange</h2>
          <div data-ev-id="ev_f036e7f446" className="flex items-center gap-2">
            {queue.length > 0 &&
            <button data-ev-id="ev_99944a8a64"
            onClick={clearQueue}
            className="px-3 py-1.5 text-sm text-text-muted hover:text-text hover:bg-muted rounded-lg transition-colors">

                Leeren
              </button>
            }
            <button data-ev-id="ev_e0477342fd"
            onClick={onClose}
            className="p-2 rounded-full hover:bg-muted transition-colors">

              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
        
        {/* Current track */}
        {currentTrack &&
        <div data-ev-id="ev_e2d9c81d10" className="p-4 border-b border-border">
            <p data-ev-id="ev_01a7781276" className="text-xs text-text-muted uppercase tracking-wider mb-2">Aktueller Titel</p>
            <div data-ev-id="ev_74c2283fac" className="flex items-center gap-3">
              {currentTrack.coverUrl ?
            <img data-ev-id="ev_6b037ef5be"
            src={currentTrack.coverUrl}
            alt={currentTrack.title}
            className="w-12 h-12 rounded-lg object-cover" /> :


            <div data-ev-id="ev_43cf7f72b6" className="w-12 h-12 rounded-lg bg-muted flex items-center justify-center">
                  <div data-ev-id="ev_e942df91ba" className="w-4 h-4 rounded-full bg-primary animate-pulse" />
                </div>
            }
              <div data-ev-id="ev_61681f2f84" className="flex-1 min-w-0">
                <p data-ev-id="ev_b0d69f1d50" className="font-medium truncate">{currentTrack.title}</p>
                <p data-ev-id="ev_d5c906c897" className="text-sm text-text-muted truncate">
                  {currentTrack.artist || 'Unbekannter Künstler'}
                </p>
              </div>
            </div>
          </div>
        }
        
        {/* Queue list */}
        <div data-ev-id="ev_bfc4fde680" className="flex-1 overflow-y-auto p-4" style={{ maxHeight: 'calc(100vh - 200px)' }}>
          {queue.length === 0 ?
          <div data-ev-id="ev_237e384459" className="text-center py-12 text-text-muted">
              <p data-ev-id="ev_9a5fce5454" className="text-lg mb-2">Warteschlange leer</p>
              <p data-ev-id="ev_741e91de24" className="text-sm">Füge Titel hinzu, um sie als nächstes abzuspielen</p>
            </div> :

          <>
              <p data-ev-id="ev_a5263c7848" className="text-xs text-text-muted uppercase tracking-wider mb-3">
                Nächste Titel ({queue.length})
              </p>
              <div data-ev-id="ev_619e996faa" className="flex flex-col gap-1">
                {queue.map((item, index) =>
              <div data-ev-id="ev_e1987a8091"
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

                    <div data-ev-id="ev_9cc120a4bb" className="cursor-grab text-text-muted hover:text-text">
                      <GripVertical className="w-4 h-4" />
                    </div>
                    
                    {item.track.coverUrl ?
                <img data-ev-id="ev_9d156370b9"
                src={item.track.coverUrl}
                alt={item.track.title}
                className="w-10 h-10 rounded object-cover" /> :


                <div data-ev-id="ev_a19ff3cba8" className="w-10 h-10 rounded bg-muted flex items-center justify-center">
                        <div data-ev-id="ev_727d757340" className="w-3 h-3 rounded-full bg-text-muted" />
                      </div>
                }
                    
                    <div data-ev-id="ev_3bc9f276ef" className="flex-1 min-w-0">
                      <p data-ev-id="ev_36b0437f21" className="text-sm font-medium truncate">{item.track.title}</p>
                      <p data-ev-id="ev_d3a5cd203f" className="text-xs text-text-muted truncate">
                        {item.track.artist || 'Unbekannt'}
                      </p>
                    </div>
                    
                    <button data-ev-id="ev_36079eecc5"
                onClick={() => playFromQueue(index)}
                className="p-2 rounded-full hover:bg-muted-foreground/10 transition-colors">

                      <Play className="w-4 h-4" />
                    </button>
                    
                    <button data-ev-id="ev_2e5ad08fe8"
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