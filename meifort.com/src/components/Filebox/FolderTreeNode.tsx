import { ChevronDown, ChevronRight, Folder } from 'lucide-react';
import type { FileboxFolder } from './types';

/** Ein Eintrag im Ordnerbaum der Filebox-Seitenleiste (rekursiv für Unterordner) */
export default function FolderTreeNode({
  folder,
  level,
  currentFolder,
  expandedFolders,
  toggleExpanded,
  navigateToFolder,
  hasChildren,
  getChildFolders









}: {folder: FileboxFolder;level: number;currentFolder: string | null;expandedFolders: Set<string>;toggleExpanded: (id: string) => void;navigateToFolder: (id: string | null, name: string) => void;hasChildren: (id: string) => boolean;getChildFolders: (parentId: string | null) => FileboxFolder[];}) {
  const isExpanded = expandedFolders.has(folder.id);
  const isActive = currentFolder === folder.id;
  const hasSubs = hasChildren(folder.id);
  const children = getChildFolders(folder.id);

  return (
    <div style={{ marginLeft: level > 0 ? '12px' : '0' }}>
      <div className="flex items-center gap-1">
        {/* Expand/Collapse Button */}
        <button
        onClick={(e) => {
          e.stopPropagation();
          if (hasSubs) toggleExpanded(folder.id);
        }}
        className={`p-0.5 rounded transition-colors ${hasSubs ? 'hover:bg-muted' : 'invisible'}`}>

          {isExpanded ?
          <ChevronDown className="w-3.5 h-3.5 text-text-muted" /> :

          <ChevronRight className="w-3.5 h-3.5 text-text-muted" />
          }
        </button>
        
        {/* Folder Button */}
        <button
        onClick={() => navigateToFolder(folder.id, folder.name)}
        className={`flex-1 flex items-center gap-2 px-2 py-1 rounded-lg text-sm truncate transition-colors ${
        isActive ?
        'bg-primary/10 text-primary font-medium' :
        'text-text hover:bg-muted'}`
        }>

          <Folder className={`w-4 h-4 shrink-0 ${isActive ? 'text-primary' : 'text-primary/60'}`} />
          <span className="truncate">{folder.name}</span>
        </button>
      </div>
      
      {/* Children */}
      {isExpanded && hasSubs &&
      <div className="mt-0.5">
          {children.map((child) =>
        <FolderTreeNode
          key={child.id}
          folder={child}
          level={level + 1}
          currentFolder={currentFolder}
          expandedFolders={expandedFolders}
          toggleExpanded={toggleExpanded}
          navigateToFolder={navigateToFolder}
          hasChildren={hasChildren}
          getChildFolders={getChildFolders} />

        )}
        </div>
      }
    </div>);

}
