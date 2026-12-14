import { Folder, Image, MoreVertical, Pencil, Trash2, MapPin, CalendarDays } from 'lucide-react';
import { coverPositionClass, photoCountLabel } from './photoActions';
import { useSectionTracking } from '@/hooks/useSectionTracking';
import { useMemo, useState } from 'react';

interface Album {
  id: string;
  name: string;
  description: string | null;
  photo_count?: number;
  cover_url?: string | null;
  cover_photo_id?: string | null;
  period?: string | null;
  location?: string | null;
  cover_position?: string | null;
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
    // Wenige Alben: größere Karten statt einer halb leeren Dreierreihe
    <div className={`grid grid-cols-1 gap-5 ${albums.length <= 2 ? 'sm:grid-cols-2' : 'sm:grid-cols-2 lg:grid-cols-3'}`}>
      {albums.map((album) =>
      <div key={album.id} className="relative group/card">
      <button
        id={`album-card-${album.id}`}
        onClick={() => onSelectAlbum(album.id)}
        className="group w-full bg-surface border border-border rounded-xl overflow-hidden hover:border-primary/40 hover:shadow-xl hover:shadow-black/30 transition-all text-left">

          <div className={`${albums.length <= 2 ? 'aspect-[4/3] sm:aspect-[16/11]' : 'aspect-[4/3]'} relative bg-muted overflow-hidden`}>
            {album.cover_url ?
          <img
          src={album.cover_url}
          alt={album.name}
          loading="lazy"
          className={`w-full h-full object-cover ${coverPositionClass(album.cover_position)} transition-transform duration-500 group-hover:scale-105`} /> :


          <div className="absolute inset-0 flex items-center justify-center">
                <Folder className="w-12 h-12 text-primary/30" />
              </div>
          }
            {/* Subtle gradient overlay for text readability */}
            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent" />
            
            {/* Album info */}
            <div className="absolute bottom-0 left-0 right-0 p-4 sm:p-5">
              <h3 className="font-semibold text-white text-lg sm:text-xl truncate drop-shadow">{album.name}</h3>
              <p className="text-white/80 text-sm flex flex-wrap items-center gap-x-3 gap-y-1 mt-1">
                {album.period &&
              <span className="flex items-center gap-1.5"><CalendarDays className="w-4 h-4" />{album.period}</span>
              }
                {album.location &&
              <span className="flex items-center gap-1.5"><MapPin className="w-4 h-4" />{album.location}</span>
              }
                <span className="flex items-center gap-1.5"><Image className="w-4 h-4" />{photoCountLabel(album.photo_count ?? 0)}</span>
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