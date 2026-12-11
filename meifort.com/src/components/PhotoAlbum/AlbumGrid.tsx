import { Folder, Image, MoreVertical, Pencil, Trash2 } from 'lucide-react';
import { useSectionTracking } from '@/hooks/useSectionTracking';
import { useMemo, useState } from 'react';

interface Album {
  id: string;
  name: string;
  description: string | null;
  photo_count?: number;
  cover_url?: string | null;
  cover_photo_id?: string | null;
}

interface AlbumGridProps {
  albums: Album[];
  onSelectAlbum: (albumId: string) => void;
  /** Nur für Admins gesetzt */
  onEditAlbum?: (album: Album) => void;
  onDeleteAlbum?: (album: Album) => void;
}

export default function AlbumGrid({ albums, onSelectAlbum, onEditAlbum, onDeleteAlbum }: AlbumGridProps) {
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);
  const canManage = Boolean(onEditAlbum || onDeleteAlbum);

  // Track each album card as a section
  const trackedSections = useMemo(() => 
    albums.map((album) => ({
      id: `album-card-${album.id}`,
      name: `Album-Karte: ${album.name}`,
    })),
    [albums]
  );

  useSectionTracking(trackedSections);

  return (
    <div data-ev-id="ev_cc26d299be" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      {albums.map((album) =>
      <div key={album.id} className="relative group/card">
      <button
        id={`album-card-${album.id}`}
        data-ev-id="ev_bf0f984909"
        onClick={() => onSelectAlbum(album.id)}
        className="group w-full bg-surface border border-border rounded-lg overflow-hidden hover:border-primary/30 transition-colors text-left">

          <div data-ev-id="ev_377c0e7df2" className="aspect-[4/3] relative bg-muted overflow-hidden">
            {album.cover_url ?
          <img data-ev-id="ev_c0608badf4"
          src={album.cover_url}
          alt={album.name}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105" /> :


          <div data-ev-id="ev_9fddc17570" className="absolute inset-0 flex items-center justify-center">
                <Folder className="w-12 h-12 text-primary/30" />
              </div>
          }
            {/* Subtle gradient overlay for text readability */}
            <div data-ev-id="ev_addcf80b4f" className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/20 to-transparent" />
            
            {/* Album info */}
            <div data-ev-id="ev_7dc883eb31" className="absolute bottom-0 left-0 right-0 p-4">
              <h3 data-ev-id="ev_720c013824" className="font-semibold text-white text-lg truncate">{album.name}</h3>
              <p data-ev-id="ev_4ca8cf7f19" className="text-white/70 text-sm flex items-center gap-2 mt-1">
                <Image className="w-4 h-4" />
                {album.photo_count ?? 0} Fotos
              </p>
            </div>
          </div>
        </button>

        {canManage &&
        <div className="absolute top-2 right-2 z-10">
            <button
            onClick={() => setMenuOpenId(menuOpenId === album.id ? null : album.id)}
            title="Album-Aktionen"
            className={`p-2 rounded-full bg-black/50 text-white hover:bg-black/70 transition-opacity ${
            menuOpenId === album.id ? 'opacity-100' : 'opacity-100 sm:opacity-0 sm:group-hover/card:opacity-100'}`}>

              <MoreVertical className="w-4 h-4" />
            </button>
            {menuOpenId === album.id &&
          <div className="absolute right-0 top-10 w-44 bg-surface border border-border rounded-lg shadow-xl overflow-hidden z-20">
                {onEditAlbum &&
            <button
              onClick={() => {
                setMenuOpenId(null);
                onEditAlbum(album);
              }}
              className="w-full px-4 py-3 text-left text-sm text-text hover:bg-muted transition-colors flex items-center gap-2">

                    <Pencil className="w-4 h-4" />
                    Bearbeiten
                  </button>
            }
                {onDeleteAlbum &&
            <button
              onClick={() => {
                setMenuOpenId(null);
                onDeleteAlbum(album);
              }}
              className="w-full px-4 py-3 text-left text-sm text-red-500 hover:bg-muted transition-colors flex items-center gap-2">

                    <Trash2 className="w-4 h-4" />
                    Löschen
                  </button>
            }
              </div>
          }
          </div>
        }
      </div>
      )}
      {menuOpenId &&
      <div className="fixed inset-0 z-[5]" onClick={() => setMenuOpenId(null)} />
      }
    </div>);

}