import { useState, useEffect, useRef, useCallback } from 'react';
import {
  X, ChevronLeft, ChevronRight, Trash2, Loader2, ImageIcon, Check,
  Download, ZoomIn, ZoomOut, RotateCw, CheckSquare, Square, FileArchive,
  Pencil, FolderInput } from
'lucide-react';
import { supabase } from '@/integrations/supabase/client';

interface Photo {
  id: string;
  title: string | null;
  description?: string | null;
  file_name: string;
  file_path: string;
  url: string;
  uploaded_by: string | null;
}

interface PhotoGridProps {
  photos: Photo[];
  currentUserId?: string;
  onDeletePhoto?: (photoId: string) => void;
  deletingId?: string | null;
  onSetCover?: (photoId: string) => void;
  currentCoverId?: string | null;
  settingCoverId?: string | null;
  /** Admin: darf alle Fotos löschen/bearbeiten */
  canManage?: boolean;
  onEditPhoto?: (photo: Photo) => void;
  /** Liefert true, wenn gelöscht wurde (dann wird die Auswahl beendet) */
  onBulkDelete?: (photoIds: string[]) => Promise<boolean>;
  onBulkMove?: (photoIds: string[]) => void;
}

// Get or create a visitor ID for anonymous users
function getVisitorId(): string {
  const key = 'photo_visitor_id';
  let id = localStorage.getItem(key);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(key, id);
  }
  return id;
}

export default function PhotoGrid({
  photos,
  currentUserId,
  onDeletePhoto,
  deletingId,
  onSetCover,
  currentCoverId,
  settingCoverId,
  canManage = false,
  onEditPhoto,
  onBulkDelete,
  onBulkMove
}: PhotoGridProps) {
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [loadedImages, setLoadedImages] = useState<Set<string>>(new Set());

  // Spaltenzahl wie zuvor die Tailwind-Breakpoints sm/lg/xl
  const getColumnCount = () => {
    const w = typeof window === 'undefined' ? 1280 : window.innerWidth;
    return w >= 1280 ? 4 : w >= 1024 ? 3 : w >= 640 ? 2 : 1;
  };
  const [columnCount, setColumnCount] = useState(getColumnCount);
  useEffect(() => {
    const onResize = () => setColumnCount(getColumnCount());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const [zoomLevel, setZoomLevel] = useState(1);
  const [panPosition, setPanPosition] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [touchStart, setTouchStart] = useState<{x: number;y: number;} | null>(null);
  const [selectedPhotos, setSelectedPhotos] = useState<Set<string>>(new Set());
  const [selectionMode, setSelectionMode] = useState(false);
  const [zipDownloading, setZipDownloading] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const trackedPhotos = useRef<Set<string>>(new Set());
  const lightboxRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);

  const canDelete = (photo: Photo) =>
  Boolean(onDeletePhoto) && (canManage || Boolean(currentUserId) && photo.uploaded_by === currentUserId);

  // Auswahl und Großansicht an geänderte Fotoliste anpassen (Löschen/Verschieben)
  useEffect(() => {
    setSelectedPhotos((prev) => {
      const ids = new Set(photos.map((p) => p.id));
      const next = new Set([...prev].filter((id) => ids.has(id)));
      return next.size === prev.size ? prev : next;
    });
    setLightboxIndex((idx) => {
      if (idx === null) return idx;
      if (photos.length === 0) return null;
      return Math.min(idx, photos.length - 1);
    });
  }, [photos]);

  const handleBulkDelete = async () => {
    if (!onBulkDelete || selectedPhotos.size === 0) return;
    setBulkDeleting(true);
    const deleted = await onBulkDelete([...selectedPhotos]);
    setBulkDeleting(false);
    if (deleted) {
      setSelectedPhotos(new Set());
      setSelectionMode(false);
    }
  };

  // Track photo view when lightbox opens
  const trackPhotoView = async (photoId: string) => {
    if (!supabase || trackedPhotos.current.has(photoId)) return;

    trackedPhotos.current.add(photoId);

    try {
      await supabase.from('photo_views').insert({
        photo_id: photoId,
        user_id: currentUserId || null,
        visitor_id: getVisitorId()
      });
    } catch (err) {
      console.error('Failed to track photo view:', err);
    }
  };

  const openLightbox = (index: number) => {
    if (selectionMode) return;
    setLightboxIndex(index);
    setZoomLevel(1);
    setPanPosition({ x: 0, y: 0 });
    if (photos[index]) {
      trackPhotoView(photos[index].id);
    }
  };

  useEffect(() => {
    if (lightboxIndex !== null && photos[lightboxIndex]) {
      trackPhotoView(photos[lightboxIndex].id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lightboxIndex]);

  const closeLightbox = () => {
    setLightboxIndex(null);
    setZoomLevel(1);
    setPanPosition({ x: 0, y: 0 });
  };

  const goToPrev = useCallback(() => {
    if (lightboxIndex !== null && lightboxIndex > 0) {
      setLightboxIndex(lightboxIndex - 1);
      setZoomLevel(1);
      setPanPosition({ x: 0, y: 0 });
    }
  }, [lightboxIndex]);

  const goToNext = useCallback(() => {
    if (lightboxIndex !== null && lightboxIndex < photos.length - 1) {
      setLightboxIndex(lightboxIndex + 1);
      setZoomLevel(1);
      setPanPosition({ x: 0, y: 0 });
    }
  }, [lightboxIndex, photos.length]);

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (lightboxIndex === null) return;
      if (e.key === 'Escape') closeLightbox();
      if (e.key === 'ArrowLeft') goToPrev();
      if (e.key === 'ArrowRight') goToNext();
      if (e.key === '+' || e.key === '=') setZoomLevel((z) => Math.min(z + 0.5, 4));
      if (e.key === '-') setZoomLevel((z) => Math.max(z - 0.5, 1));
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [lightboxIndex, goToPrev, goToNext]);

  // Touch swipe handling
  const handleTouchStart = (e: React.TouchEvent) => {
    if (zoomLevel > 1) return;
    setTouchStart({ x: e.touches[0].clientX, y: e.touches[0].clientY });
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!touchStart || zoomLevel > 1) return;
    const deltaX = e.changedTouches[0].clientX - touchStart.x;
    const deltaY = e.changedTouches[0].clientY - touchStart.y;

    if (Math.abs(deltaX) > Math.abs(deltaY) && Math.abs(deltaX) > 50) {
      if (deltaX > 0) goToPrev();else
      goToNext();
    }
    setTouchStart(null);
  };

  // Mouse drag for panning when zoomed
  const handleMouseDown = (e: React.MouseEvent) => {
    if (zoomLevel <= 1) return;
    setIsDragging(true);
    setDragStart({ x: e.clientX - panPosition.x, y: e.clientY - panPosition.y });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging || zoomLevel <= 1) return;
    setPanPosition({
      x: e.clientX - dragStart.x,
      y: e.clientY - dragStart.y
    });
  };

  const handleMouseUp = () => setIsDragging(false);

  // Double tap/click to zoom
  const handleDoubleClick = () => {
    if (zoomLevel === 1) {
      setZoomLevel(2);
    } else {
      setZoomLevel(1);
      setPanPosition({ x: 0, y: 0 });
    }
  };

  // Download single photo
  const handleDownload = async (photo: Photo) => {
    try {
      const response = await fetch(photo.url);
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = photo.file_name;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Download failed:', err);
    }
  };

  // ZIP download for selected photos
  const handleZipDownload = async () => {
    if (selectedPhotos.size === 0) return;

    setZipDownloading(true);
    try {
      const JSZip = (await import('jszip')).default;
      const zip = new JSZip();

      const selectedPhotosList = photos.filter((p) => selectedPhotos.has(p.id));

      for (const photo of selectedPhotosList) {
        try {
          const response = await fetch(photo.url);
          const blob = await response.blob();
          zip.file(photo.file_name, blob);
        } catch (err) {
          console.error(`Failed to add ${photo.file_name} to ZIP:`, err);
        }
      }

      const content = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(content);
      const link = document.createElement('a');
      link.href = url;
      link.download = `fotos-${new Date().toISOString().slice(0, 10)}.zip`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      setSelectedPhotos(new Set());
      setSelectionMode(false);
    } catch (err) {
      console.error('ZIP download failed:', err);
    }
    setZipDownloading(false);
  };

  // Toggle photo selection
  const toggleSelection = (photoId: string) => {
    setSelectedPhotos((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(photoId)) {
        newSet.delete(photoId);
      } else {
        newSet.add(photoId);
      }
      return newSet;
    });
  };

  // Select all photos
  const selectAll = () => {
    setSelectedPhotos(new Set(photos.map((p) => p.id)));
  };

  // Clear selection
  const clearSelection = () => {
    setSelectedPhotos(new Set());
    setSelectionMode(false);
  };

  // Image load handler for skeleton
  const handleImageLoad = (photoId: string) => {
    setLoadedImages((prev) => new Set(prev).add(photoId));
  };

  if (photos.length === 0) {
    return (
      <div data-ev-id="ev_5b0d330b40" className="text-center py-16">
        <p data-ev-id="ev_c96b1aabf5" className="text-text-muted">Noch keine Fotos in diesem Album.</p>
      </div>);

  }

  return (
    <>
      {/* Selection Toolbar */}
      {selectionMode &&
      <div data-ev-id="ev_f1eacae37e" className="sticky top-20 z-30 flex flex-wrap items-center gap-3 mb-6 p-4 bg-primary/10 border border-primary/30 rounded-xl backdrop-blur-sm">
          <div data-ev-id="ev_f49ff5e140" className="flex items-center gap-2">
            <CheckSquare className="w-5 h-5 text-primary" />
            <span data-ev-id="ev_df5ffdeda5" className="font-medium text-text whitespace-nowrap">
              {selectedPhotos.size} ausgewählt
            </span>
          </div>
          <div data-ev-id="ev_4fb95452bd" className="flex-1" />
          <button data-ev-id="ev_2cfd5b32d3"
        onClick={selectAll}
        className="flex items-center gap-2 px-3 py-1.5 text-sm text-text hover:bg-muted rounded-lg transition-colors">

            <Square className="w-4 h-4" />
            Alle
          </button>
          <button data-ev-id="ev_bee87b0678"
        onClick={handleZipDownload}
        disabled={zipDownloading || selectedPhotos.size === 0}
        className="flex items-center gap-2 px-4 py-1.5 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors text-sm font-medium disabled:opacity-50">

            {zipDownloading ?
          <Loader2 className="w-4 h-4 animate-spin" /> :

          <FileArchive className="w-4 h-4" />
          }
            ZIP herunterladen
          </button>
          {onBulkMove &&
        <button
          onClick={() => onBulkMove([...selectedPhotos])}
          disabled={selectedPhotos.size === 0}
          className="flex items-center gap-2 px-3 py-1.5 text-sm text-text bg-surface border border-border rounded-lg hover:border-primary/30 transition-colors disabled:opacity-50">

              <FolderInput className="w-4 h-4" />
              Verschieben
            </button>
        }
          {onBulkDelete &&
        <button
          onClick={handleBulkDelete}
          disabled={bulkDeleting || selectedPhotos.size === 0}
          className="flex items-center gap-2 px-3 py-1.5 text-sm text-red-500 bg-surface border border-border rounded-lg hover:border-red-500/40 transition-colors disabled:opacity-50">

              {bulkDeleting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
              Löschen
            </button>
        }
          <button data-ev-id="ev_c2ebf68ee6"
        onClick={clearSelection}
        className="p-2 text-text-muted hover:text-text hover:bg-muted rounded-lg transition-colors">

            <X className="w-4 h-4" />
          </button>
        </div>
      }

      {/* Selection Mode Toggle */}
      {!selectionMode && photos.length > (canManage ? 0 : 1) &&
      <div data-ev-id="ev_4b57a6e829" className="flex justify-end mb-4">
          <button data-ev-id="ev_7f85dff8f4"
        onClick={() => setSelectionMode(true)}
        className="flex items-center gap-2 px-4 py-2 text-sm text-text-muted hover:text-text hover:bg-muted rounded-lg transition-colors">

            <CheckSquare className="w-4 h-4" />
            Fotos auswählen
          </button>
        </div>
      }

      {/* Masonry-Raster: feste Spalten, Fotos zeilenweise verteilt (1, 2, 3 … von links nach rechts).
          Anders als CSS-Spalten entstehen beim Löschen/Nachladen keine Lücken. */}
      <div data-ev-id="ev_2a1f9409ee" className="flex items-start gap-4">
        {Array.from({ length: columnCount }, (_, col) =>
        <div key={col} className="flex-1 min-w-0 flex flex-col gap-4">
        {photos.map((photo, index) => index % columnCount !== col ? null :
        <div data-ev-id="ev_61c17abbe1"
        key={photo.id}
        className="relative group">

            {/* Skeleton loader */}
            {!loadedImages.has(photo.id) &&
          <div data-ev-id="ev_bbdd87308d" className="absolute inset-0 min-h-40 bg-muted animate-pulse rounded-lg" />
          }
            
            {/* Selection checkbox */}
            {selectionMode &&
          <button data-ev-id="ev_40f753c08f"
          onClick={() => toggleSelection(photo.id)}
          className={`absolute top-3 left-3 z-10 p-2 rounded-lg transition-all ${
          selectedPhotos.has(photo.id) ?
          'bg-primary text-primary-foreground' :
          'bg-black/50 text-white hover:bg-black/70'}`
          }>

                {selectedPhotos.has(photo.id) ?
            <CheckSquare className="w-5 h-5" /> :

            <Square className="w-5 h-5" />
            }
              </button>
          }

            {/* Image */}
            <button data-ev-id="ev_894fd06ed6"
          onClick={() => selectionMode ? toggleSelection(photo.id) : openLightbox(index)}
          className={`w-full overflow-hidden rounded-lg border border-border hover:border-primary/30 transition-colors ${
          selectionMode && selectedPhotos.has(photo.id) ? 'ring-2 ring-primary' : ''}`
          }>

              <img data-ev-id="ev_191177cad2"
            src={photo.url}
            alt={photo.title || photo.file_name}
            className={`block w-full h-auto object-cover transition-transform duration-300 group-hover:scale-[1.02] ${
            loadedImages.has(photo.id) ? 'opacity-100' : 'opacity-0 min-h-40'}`
            }
            loading="lazy"
            onLoad={() => handleImageLoad(photo.id)} />

              
              {/* Hover overlay */}
              {!selectionMode &&
            <div data-ev-id="ev_737537fa63" className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
            }
            </button>

            {/* Cover badge */}
            {currentCoverId === photo.id &&
          <div data-ev-id="ev_3129a5d49c" className="absolute top-3 right-3 px-2 py-1 bg-primary text-primary-foreground text-xs font-medium rounded flex items-center gap-1">
                <Check className="w-3.5 h-3.5" />
                Cover
              </div>
          }

            {/* Action buttons on hover */}
            {!selectionMode &&
          <div data-ev-id="ev_8908185011" className="absolute bottom-3 left-3 right-3 flex items-center justify-between opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                {/* Title */}
                <p data-ev-id="ev_9eb16eb2aa" className="text-white font-medium text-sm truncate max-w-[60%] drop-shadow-lg">
                  {photo.title || photo.file_name}
                </p>
                
                <div data-ev-id="ev_8747cbc3d6" className="flex items-center gap-2">
                  {/* Edit button */}
                  {onEditPhoto &&
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onEditPhoto(photo);
                }}
                className="p-2 bg-black/50 backdrop-blur-sm hover:bg-primary text-white rounded-lg transition-all"
                title="Bearbeiten / Verschieben">

                      <Pencil className="w-4 h-4" />
                    </button>
              }

                  {/* Set as cover button */}
                  {onSetCover && currentCoverId !== photo.id &&
              <button data-ev-id="ev_b5f03565d8"
              onClick={(e) => {
                e.stopPropagation();
                onSetCover(photo.id);
              }}
              disabled={settingCoverId === photo.id}
              className="p-2 bg-black/50 backdrop-blur-sm hover:bg-primary text-white rounded-lg transition-all disabled:opacity-50"
              title="Als Cover setzen">

                      {settingCoverId === photo.id ?
                <Loader2 className="w-4 h-4 animate-spin" /> :

                <ImageIcon className="w-4 h-4" />
                }
                    </button>
              }
                  
                  {/* Delete button */}
                  {canDelete(photo) &&
              <button data-ev-id="ev_93dac8c2b8"
              onClick={(e) => {
                e.stopPropagation();
                onDeletePhoto?.(photo.id);
              }}
              disabled={deletingId === photo.id}
              className="p-2 bg-black/50 backdrop-blur-sm hover:bg-destructive text-white rounded-lg transition-all disabled:opacity-50"
              title="Löschen">

                      {deletingId === photo.id ?
                <Loader2 className="w-4 h-4 animate-spin" /> :

                <Trash2 className="w-4 h-4" />
                }
                    </button>
              }
                </div>
              </div>
          }
          </div>
        )}
        </div>
        )}
      </div>

      {/* Enhanced Lightbox */}
      {lightboxIndex !== null && photos[lightboxIndex] &&
      <div data-ev-id="ev_02d9aa8f4f"
      ref={lightboxRef}
      className="fixed inset-0 z-50 bg-black/95 flex items-center justify-center select-none"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      onClick={(e) => e.target === lightboxRef.current && closeLightbox()}>

          {/* Top toolbar */}
          <div data-ev-id="ev_d2610d1db0" className="absolute top-0 left-0 right-0 p-4 flex items-center justify-between bg-gradient-to-b from-black/50 to-transparent z-20">
            <div data-ev-id="ev_3c882d5db7" className="text-white">
              <p data-ev-id="ev_1928a8988d" className="font-medium truncate max-w-[200px] sm:max-w-none">
                {photos[lightboxIndex].title || photos[lightboxIndex].file_name}
              </p>
              {photos[lightboxIndex].description &&
            <p className="text-white/80 text-sm max-w-[200px] sm:max-w-xl line-clamp-2">
                  {photos[lightboxIndex].description}
                </p>
            }
              <p data-ev-id="ev_fcaec942f8" className="text-white/60 text-sm">
                {lightboxIndex + 1} / {photos.length}
              </p>
            </div>
            
            <div data-ev-id="ev_33b4203013" className="flex items-center gap-2">
              {/* Zoom controls */}
              <button data-ev-id="ev_f405c96ab1"
            onClick={() => setZoomLevel((z) => Math.max(z - 0.5, 1))}
            disabled={zoomLevel <= 1}
            className="p-3 bg-white/10 hover:bg-white/20 text-white rounded-full transition-colors disabled:opacity-30">

                <ZoomOut className="w-5 h-5" />
              </button>
              <span data-ev-id="ev_7c1779ea7a" className="text-white text-sm min-w-[3rem] text-center">
                {Math.round(zoomLevel * 100)}%
              </span>
              <button data-ev-id="ev_7573a54ac7"
            onClick={() => setZoomLevel((z) => Math.min(z + 0.5, 4))}
            disabled={zoomLevel >= 4}
            className="p-3 bg-white/10 hover:bg-white/20 text-white rounded-full transition-colors disabled:opacity-30">

                <ZoomIn className="w-5 h-5" />
              </button>
              
              {/* Reset zoom */}
              <button data-ev-id="ev_cba54df3ee"
            onClick={() => {setZoomLevel(1);setPanPosition({ x: 0, y: 0 });}}
            className="p-3 bg-white/10 hover:bg-white/20 text-white rounded-full transition-colors"
            title="Zurücksetzen">

                <RotateCw className="w-5 h-5" />
              </button>
              
              {/* Edit */}
              {onEditPhoto &&
            <button
              onClick={() => {
                const photo = photos[lightboxIndex];
                closeLightbox();
                onEditPhoto(photo);
              }}
              className="p-3 bg-white/10 hover:bg-white/20 text-white rounded-full transition-colors"
              title="Bearbeiten">

                  <Pencil className="w-5 h-5" />
                </button>
            }

              {/* Download */}
              <button data-ev-id="ev_9eb327b293"
            onClick={() => handleDownload(photos[lightboxIndex])}
            className="p-3 bg-white/10 hover:bg-white/20 text-white rounded-full transition-colors"
            title="Herunterladen">

                <Download className="w-5 h-5" />
              </button>
              
              {/* Close */}
              <button data-ev-id="ev_7f34e58793"
            onClick={closeLightbox}
            className="p-3 bg-white/10 hover:bg-white/20 text-white rounded-full transition-colors">

                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Navigation arrows - larger touch targets */}
          {lightboxIndex > 0 &&
        <button data-ev-id="ev_7e4e5bd5e7"
        onClick={goToPrev}
        className="absolute left-2 sm:left-4 top-1/2 -translate-y-1/2 p-4 bg-white/10 hover:bg-white/20 text-white rounded-full transition-colors z-10">

              <ChevronLeft className="w-8 h-8" />
            </button>
        }
          {lightboxIndex < photos.length - 1 &&
        <button data-ev-id="ev_cd1947f54a"
        onClick={goToNext}
        className="absolute right-2 sm:right-4 top-1/2 -translate-y-1/2 p-4 bg-white/10 hover:bg-white/20 text-white rounded-full transition-colors z-10">

              <ChevronRight className="w-8 h-8" />
            </button>
        }

          {/* Image container with zoom and pan */}
          <div data-ev-id="ev_9c484a9628"
        className="w-full h-full flex items-center justify-center overflow-hidden"
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onDoubleClick={handleDoubleClick}
        style={{ cursor: zoomLevel > 1 ? isDragging ? 'grabbing' : 'grab' : 'zoom-in' }}>

            <img data-ev-id="ev_5a1bf94896"
          ref={imageRef}
          src={photos[lightboxIndex].url}
          alt={photos[lightboxIndex].title || photos[lightboxIndex].file_name}
          className="max-w-[90vw] max-h-[85vh] object-contain transition-transform duration-200"
          style={{
            transform: `scale(${zoomLevel}) translate(${panPosition.x / zoomLevel}px, ${panPosition.y / zoomLevel}px)`
          }}
          draggable={false} />

          </div>

          {/* Touch hint on mobile */}
          <div data-ev-id="ev_ff299dcf81" className="absolute bottom-4 left-1/2 -translate-x-1/2 text-white/50 text-xs sm:hidden">
            Wischen zum Navigieren • Doppeltippen zum Zoomen
          </div>
        </div>
      }
    </>);

}