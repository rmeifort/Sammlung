import { useState, useEffect, useRef } from 'react';
import {
  Folder,
  File,
  Upload,
  FolderPlus,
  Trash2,
  Download,
  Share2,
  MoreVertical,
  ChevronRight,
  ChevronDown,
  Home,
  Grid,
  List,
  Loader2,
  X,
  Search,
  ArrowLeft,
  Users,
  Lock,
  Eye,
  Pencil,
  Shield,
  Check,
  AlertCircle,
  AlertTriangle,
  ExternalLink,
  Filter,
  Clock,
  ArrowUpDown,
  FileIcon,
  FolderIcon,
  Play,
  Pause,
  Image,
  Music,
  Video,
  FileText,
  Sparkles,
  Volume2,
  Maximize2,
  PanelLeftClose,
  PanelLeft,
  HardDrive,
  Star,
  Calendar,
  History,
  FileArchive,
  CheckSquare,
  Square,
  Settings,
  Link as LinkIcon,
  Copy,
  RefreshCw,
  FolderUp,
  FolderInput,
  FolderOpen } from
'lucide-react';
import { Link } from 'react-router';
import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';
import { useAuth } from '@/contexts/AuthContext';
import Navbar from '@/components/Navbar';
import WebDavHelp from '@/components/Filebox/WebDavHelp';
import WebDavActivity from '@/components/Filebox/WebDavActivity';
import RenameDialog from '@/components/Filebox/RenameDialog';
import FolderPickerDialog from '@/components/Filebox/FolderPickerDialog';
import {
  buildStoragePath,
  collectDroppedEntries,
  collectZipEntries,
  copyItems,
  deletePermanently,
  emptyTrash,
  ensureFolderPath,
  moveItems,
  namesInFolder,
  renameItem,
  restoreItems,
  trashItems,
  uniqueName,
  validateName,
  type BatchResult,
  type ItemRef,
  type UploadEntry } from
'@/components/Filebox/fileboxOps';

// WebDAV-Endpunkt der Filebox:
//  - Webserver (nginx, Port 8080): <Website>/webdav – nginx leitet an die Edge Function weiter
//  - Vite-Entwicklungsserver: direkt die Edge Function der Supabase-Instanz
//  - VITE_WEBDAV_URL überschreibt beides (z. B. für eine eigene Domain)
const WEBDAV_URL: string =
import.meta.env.VITE_WEBDAV_URL || (
import.meta.env.DEV ?
`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/webdav` :
`${window.location.origin}/webdav`);

interface FileboxFolder {
  id: string;
  name: string;
  parent_id: string | null;
  owner_id: string;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

interface FileboxFile {
  id: string;
  name: string;
  file_path: string;
  file_size: number;
  mime_type: string | null;
  folder_id: string | null;
  owner_id: string;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
  last_accessed_at?: string | null;
  url?: string;
}

interface FileboxShare {
  id: string;
  item_type: 'file' | 'folder';
  item_id: string;
  owner_id: string;
  shared_with_id: string;
  permission: 'read' | 'write' | 'admin';
  can_reshare: boolean;
  created_at: string;
  shared_with_email?: string;
}

interface UserProfile {
  id: string;
  email: string;
  full_name: string | null;
}

// Recursive Folder Tree Node Component
function FolderTreeNode({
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
    <div data-ev-id="ev_56cb1dd8ec" style={{ marginLeft: level > 0 ? '12px' : '0' }}>
      <div data-ev-id="ev_fabe12b483" className="flex items-center gap-1">
        {/* Expand/Collapse Button */}
        <button data-ev-id="ev_45dd7f87dc"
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
        <button data-ev-id="ev_66f37b115f"
        onClick={() => navigateToFolder(folder.id, folder.name)}
        className={`flex-1 flex items-center gap-2 px-2 py-1 rounded-lg text-sm truncate transition-colors ${
        isActive ?
        'bg-primary/10 text-primary font-medium' :
        'text-text hover:bg-muted'}`
        }>

          <Folder className={`w-4 h-4 shrink-0 ${isActive ? 'text-primary' : 'text-primary/60'}`} />
          <span data-ev-id="ev_9548c453bb" className="truncate">{folder.name}</span>
        </button>
      </div>
      
      {/* Children */}
      {isExpanded && hasSubs &&
      <div data-ev-id="ev_244720c6eb" className="mt-0.5">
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

export default function Filebox() {
  const { user, isAdmin } = useAuth();
  const [hasAccess, setHasAccess] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [folders, setFolders] = useState<FileboxFolder[]>([]);
  const [files, setFiles] = useState<FileboxFile[]>([]);
  const [currentFolder, setCurrentFolder] = useState<string | null>(null);
  const [breadcrumbs, setBreadcrumbs] = useState<{id: string | null;name: string;}[]>([{ id: null, name: 'Meine Dateien' }]);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [searchQuery, setSearchQuery] = useState('');
  const [uploading, setUploading] = useState(false);
  const [showNewFolderDialog, setShowNewFolderDialog] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [showShareDialog, setShowShareDialog] = useState(false);
  const [shareItem, setShareItem] = useState<{type: 'file' | 'folder';id: string;name: string;} | null>(null);
  const [shareEmail, setShareEmail] = useState('');
  const [sharePermission, setSharePermission] = useState<'read' | 'write' | 'admin'>('read');
  const [shareCanReshare, setShareCanReshare] = useState(false);
  const [existingShares, setExistingShares] = useState<FileboxShare[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [contextMenu, setContextMenu] = useState<{x: number;y: number;item: {type: 'file' | 'folder';id: string;name: string;};} | null>(null);
  const [message, setMessage] = useState<{type: 'success' | 'error';text: string;} | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [showSharedWithMe, setShowSharedWithMe] = useState(false);
  const [contentFilter, setContentFilter] = useState<'all' | 'folders' | 'files'>('all');
  const [sortBy, setSortBy] = useState<'name' | 'updated' | 'size'>('name');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [previewFile, setPreviewFile] = useState<FileboxFile | null>(null);
  const [inlinePlayingId, setInlinePlayingId] = useState<string | null>(null);
  const [allFolders, setAllFolders] = useState<FileboxFolder[]>([]);
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set());
  const [showSidebar, setShowSidebar] = useState(true);
  const [totalStorageUsed, setTotalStorageUsed] = useState<number>(0);
  const [totalFileCount, setTotalFileCount] = useState<number>(0);
  // Speicherlimit aus filebox_permissions (vom Admin gesetzt); Admins ohne Eintrag: 5 TB
  const [storageLimitMb, setStorageLimitMb] = useState<number | null>(null);
  const STORAGE_LIMIT = storageLimitMb !== null ?
  storageLimitMb * 1024 * 1024 :
  5 * 1024 * 1024 * 1024 * 1024;
  const MAX_FILE_SIZE = 1 * 1024 * 1024 * 1024; // 1 GB max per file
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  // Dialoge für Umbenennen / Verschieben / Kopieren
  const [renameTarget, setRenameTarget] = useState<ItemRef | null>(null);
  const [pickerState, setPickerState] = useState<{mode: 'move' | 'copy';items: ItemRef[];} | null>(null);
  const [uploadProgress, setUploadProgress] = useState<{done: number;total: number;} | null>(null);

  // Drag & Drop state
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [draggedItem, setDraggedItem] = useState<{type: 'file' | 'folder';id: string;name: string;} | null>(null);
  const [dropTargetFolder, setDropTargetFolder] = useState<string | null>(null);

  // Trash state
  const [showTrash, setShowTrash] = useState(false);
  const [trashedFiles, setTrashedFiles] = useState<FileboxFile[]>([]);
  const [trashedFolders, setTrashedFolders] = useState<FileboxFolder[]>([]);

  // Favorites state
  const [favorites, setFavorites] = useState<{item_type: string;item_id: string;}[]>([]);
  const [showFavorites, setShowFavorites] = useState(false);
  const [showRecent, setShowRecent] = useState(false);
  const [recentFiles, setRecentFiles] = useState<FileboxFile[]>([]);

  // Share expiry state
  const [shareExpiresAt, setShareExpiresAt] = useState<string>('');



  // Multi-selection state
  const [selectedItems, setSelectedItems] = useState<Set<string>>(new Set());
  const [selectionMode, setSelectionMode] = useState(false);
  const [zipDownloading, setZipDownloading] = useState(false);

  // WebDAV state
  const [showWebDavModal, setShowWebDavModal] = useState(false);
  const [webdavToken, setWebdavToken] = useState<string | null>(null);
  const [webdavTokenLoading, setWebdavTokenLoading] = useState(false);
  const [showWebDavInstructions, setShowWebDavInstructions] = useState(false);
  const [webdavCopied, setWebdavCopied] = useState<string | null>(null);
  const [showWebDavHelp, setShowWebDavHelp] = useState(false);

  useEffect(() => {
    const doCheckAccess = async () => {
      if (!supabase || !user) {
        setHasAccess(false);
        setLoading(false);
        return;
      }

      const { data } = await supabase.
      from('filebox_permissions').
      select('*').
      eq('user_id', user.id).
      maybeSingle();

      setStorageLimitMb(data?.storage_limit_mb ?? null);
      setHasAccess(!!data || isAdmin);
      setLoading(false);
    };
    doCheckAccess();
  }, [user, isAdmin]);

  useEffect(() => {
    if (!hasAccess || !user) return;
    if (showSharedWithMe) fetchSharedWithMe();else
    fetchContents();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasAccess, currentFolder, showSharedWithMe, user]);

  useEffect(() => {
    if (message) {
      const timer = setTimeout(() => setMessage(null), 3000);
      return () => clearTimeout(timer);
    }
  }, [message]);

  // Fetch all folders for the tree view
  useEffect(() => {
    const fetchAllFolders = async () => {
      if (!supabase || !user || !hasAccess) return;

      const { data } = await supabase.
      from('filebox_folders').
      select('*').
      eq('owner_id', user.id).
      is('deleted_at', null).
      order('name');

      setAllFolders(data || []);
    };
    fetchAllFolders();
  }, [hasAccess, user]);

  // Fetch storage statistics
  useEffect(() => {
    const fetchStorageStats = async () => {
      if (!supabase || !user || !hasAccess) return;

      const { data } = await supabase.
      from('filebox_files').
      select('file_size').
      eq('owner_id', user.id).
      is('deleted_at', null);

      if (data) {
        const total = data.reduce((sum, file) => sum + (file.file_size || 0), 0);
        setTotalStorageUsed(total);
        setTotalFileCount(data.length);
      }
    };
    fetchStorageStats();
  }, [hasAccess, user, files]); // Re-fetch when files change

  // Refresh preview file URL when preview is opened (ensures fresh signed URL)
  useEffect(() => {
    const refreshPreviewUrl = async () => {
      if (!supabase || !previewFile) return;
      if (previewFile.url) return; // Already has URL

      const { data } = await supabase.storage.
      from('filebox').
      createSignedUrl(previewFile.file_path, 3600);

      if (data?.signedUrl) {
        setPreviewFile((prev) => prev ? { ...prev, url: data.signedUrl } : null);
      }
    };
    refreshPreviewUrl();
  }, [previewFile]);

  const toggleFolderExpanded = (folderId: string) => {
    setExpandedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(folderId)) {
        next.delete(folderId);
      } else {
        next.add(folderId);
      }
      return next;
    });
  };

  const navigateToFolderFromTree = (folderId: string | null, folderName: string) => {
    if (folderId === null) {
      setBreadcrumbs([{ id: null, name: 'Meine Dateien' }]);
    } else {
      // Build breadcrumbs by traversing up the tree
      const buildBreadcrumbs = (id: string): {id: string | null;name: string;}[] => {
        const folder = allFolders.find((f) => f.id === id);
        if (!folder) return [{ id: null, name: 'Meine Dateien' }];

        if (folder.parent_id === null) {
          return [{ id: null, name: 'Meine Dateien' }, { id: folder.id, name: folder.name }];
        }

        return [...buildBreadcrumbs(folder.parent_id), { id: folder.id, name: folder.name }];
      };

      setBreadcrumbs(buildBreadcrumbs(folderId));
    }
    setCurrentFolder(folderId);
    setSelectedItems(new Set());
  };

  // Get child folders for a given parent
  const getChildFolders = (parentId: string | null): FileboxFolder[] => {
    return allFolders.filter((f) => f.parent_id === parentId);
  };

  // Check if folder has children
  const hasChildren = (folderId: string): boolean => {
    return allFolders.some((f) => f.parent_id === folderId);
  };

  const fetchContents = async () => {
    if (!supabase || !user) return;
    setLoading(true);

    try {
      // Fetch folders - use .is() for null, .eq() for non-null, exclude deleted
      let foldersQuery = supabase
        .from('filebox_folders')
        .select('*')
        .eq('owner_id', user.id)
        .is('deleted_at', null);

      if (currentFolder === null) {
        foldersQuery = foldersQuery.is('parent_id', null);
      } else {
        foldersQuery = foldersQuery.eq('parent_id', currentFolder);
      }

      const { data: foldersData, error: foldersError } = await foldersQuery.order('name');
      if (foldersError) {
        console.error('Error fetching folders:', foldersError);
      }
      setFolders(foldersData || []);

      // Fetch files - use .is() for null, .eq() for non-null, exclude deleted
      let filesQuery = supabase
        .from('filebox_files')
        .select('*')
        .eq('owner_id', user.id)
        .is('deleted_at', null);

      if (currentFolder === null) {
        filesQuery = filesQuery.is('folder_id', null);
      } else {
        filesQuery = filesQuery.eq('folder_id', currentFolder);
      }

      const { data: filesData, error: filesError } = await filesQuery.order('name');
      if (filesError) {
        console.error('Error fetching files:', filesError);
      }

      setFiles(await withSignedUrls(filesData || []));
    } catch (err) {
      console.error('Error in fetchContents:', err);
      setMessage({ type: 'error', text: 'Fehler beim Laden der Inhalte' });
    } finally {
      setLoading(false);
    }
  };

  /** Signierte URLs für Vorschau/Download in einem Aufruf erzeugen */
  const withSignedUrls = async (rows: FileboxFile[]): Promise<FileboxFile[]> => {
    if (!supabase || rows.length === 0) return rows;
    const { data } = await supabase.storage.
    from('filebox').
    createSignedUrls(rows.map((f) => f.file_path), 3600);
    return rows.map((f, i) => ({ ...f, url: data?.[i]?.signedUrl ?? undefined }));
  };

  const fetchSharedWithMe = async () => {
    if (!supabase || !user) return;
    setLoading(true);

    try {
      // In einem freigegebenen Ordner: dessen Inhalt anzeigen (RLS lässt nur Freigegebenes durch)
      if (currentFolder) {
        const [{ data: subFolders }, { data: folderFiles }] = await Promise.all([
        supabase.from('filebox_folders').select('*').eq('parent_id', currentFolder).is('deleted_at', null).order('name'),
        supabase.from('filebox_files').select('*').eq('folder_id', currentFolder).is('deleted_at', null).order('name')]
        );
        setFolders(subFolders || []);
        setFiles(await withSignedUrls(folderFiles || []));
        return;
      }

      const now = new Date().toISOString();
      const { data: sharesData, error: sharesError } = await supabase.
      from('filebox_shares').
      select('*').
      eq('shared_with_id', user.id).
      or(`expires_at.is.null,expires_at.gt.${now}`);

      if (sharesError) {
        console.error('Error fetching shares:', sharesError);
        setFolders([]);
        setFiles([]);
        return;
      }

      const folderIds = (sharesData || []).filter((s) => s.item_type === 'folder').map((s) => s.item_id);
      const fileIds = (sharesData || []).filter((s) => s.item_type === 'file').map((s) => s.item_id);

      const [{ data: sharedFolders }, { data: sharedFiles }] = await Promise.all([
      folderIds.length > 0 ?
      supabase.from('filebox_folders').select('*').in('id', folderIds).is('deleted_at', null).order('name') :
      Promise.resolve({ data: [] as FileboxFolder[] }),
      fileIds.length > 0 ?
      supabase.from('filebox_files').select('*').in('id', fileIds).is('deleted_at', null).order('name') :
      Promise.resolve({ data: [] as FileboxFile[] })]
      );

      setFolders(sharedFolders || []);
      setFiles(await withSignedUrls(sharedFiles || []));
    } catch (err) {
      console.error('Error in fetchSharedWithMe:', err);
      setMessage({ type: 'error', text: 'Fehler beim Laden der geteilten Inhalte' });
      setFolders([]);
      setFiles([]);
    } finally {
      setLoading(false);
    }
  };

  const navigateToFolder = async (folderId: string | null, folderName?: string) => {
    if (folderId === null) {
      setBreadcrumbs([{ id: null, name: showSharedWithMe ? 'Geteilt mit mir' : 'Meine Dateien' }]);
    } else if (folderName) {
      setBreadcrumbs((prev) => [...prev, { id: folderId, name: folderName }]);
    }
    setCurrentFolder(folderId);
    setSelectedItems(new Set());
  };

  const navigateToBreadcrumb = (index: number) => {
    const crumb = breadcrumbs[index];
    setBreadcrumbs(breadcrumbs.slice(0, index + 1));
    setCurrentFolder(crumb.id);
    setSelectedItems(new Set());
  };

  const refreshAllFolders = async () => {
    if (!supabase || !user) return;
    try {
      const { data, error } = await supabase
        .from('filebox_folders')
        .select('*')
        .eq('owner_id', user.id)
        .is('deleted_at', null)
        .order('name');
      
      if (error) {
        console.error('Error refreshing folders:', error);
      }
      setAllFolders(data || []);
    } catch (err) {
      console.error('Error in refreshAllFolders:', err);
    }
  };

  /** Nach Änderungen: aktuelle Ansicht, Ordnerbaum und ggf. Papierkorb neu laden */
  const refreshView = () => {
    if (showSharedWithMe) fetchSharedWithMe();else
    fetchContents();
    refreshAllFolders();
    if (showTrash) fetchTrash();
  };

  const describeBatch = (verb: string, result: BatchResult): {type: 'success' | 'error';text: string;} => {
    const n = result.done.length;
    if (result.skipped.length === 0) {
      return { type: 'success', text: n === 1 ? `"${result.done[0].name}" ${verb}` : `${n} Elemente ${verb}` };
    }
    const reasons = Array.from(new Set(result.skipped.map((s) => s.reason))).join('; ');
    return { type: 'error', text: `${n} ${verb}, ${result.skipped.length} übersprungen: ${reasons}` };
  };

  const handleCreateFolder = async () => {
    if (!supabase || !user) return;
    const name = newFolderName.trim();
    const invalid = validateName(name);
    if (invalid) {
      setMessage({ type: 'error', text: invalid });
      return;
    }

    setActionLoading('create-folder');
    try {
      const taken = await namesInFolder(user.id, currentFolder);
      if (Array.from(taken).some((n) => n.toLowerCase() === name.toLowerCase())) {
        setMessage({ type: 'error', text: `In diesem Ordner gibt es bereits "${name}"` });
        return;
      }

      const { data: newFolder, error } = await supabase.
      from('filebox_folders').
      insert({ name, parent_id: currentFolder, owner_id: user.id }).
      select('id').
      single();
      if (error) throw error;

      await logActivity('create_folder', 'folder', newFolder.id, name);
      setMessage({ type: 'success', text: 'Ordner erstellt' });
      setNewFolderName('');
      setShowNewFolderDialog(false);
      fetchContents();
      refreshAllFolders();
    } catch (err) {
      console.error('Create folder error:', err);
      setMessage({ type: 'error', text: 'Fehler beim Erstellen des Ordners' });
    } finally {
      setActionLoading(null);
    }
  };

  /**
   * Lädt Dateien (optional mit Ordnerstruktur) in den aktuellen Ordner.
   * Gleichnamige Dateien werden nicht überschrieben, sondern als "Name (1).ext" abgelegt.
   */
  const uploadEntries = async (entries: UploadEntry[]) => {
    if (!supabase || !user || entries.length === 0) return;
    if (showSharedWithMe || showTrash || showFavorites || showRecent) {
      setMessage({ type: 'error', text: 'Hochladen ist nur unter "Meine Dateien" möglich' });
      return;
    }

    const oversized = entries.filter((e) => e.file.size > MAX_FILE_SIZE);
    const valid = entries.filter((e) => e.file.size <= MAX_FILE_SIZE);
    const totalNew = valid.reduce((sum, e) => sum + e.file.size, 0);
    if (totalStorageUsed + totalNew > STORAGE_LIMIT) {
      setMessage({ type: 'error', text: `Nicht genug Speicherplatz (frei: ${formatFileSize(Math.max(0, STORAGE_LIMIT - totalStorageUsed))})` });
      return;
    }

    setUploading(true);
    setUploadProgress({ done: 0, total: valid.length });
    const failed: string[] = [];
    let uploaded = 0;
    const folderCache = new Map<string, string | null>();
    const namesCache = new Map<string, Set<string>>();

    for (const { file, dir } of valid) {
      try {
        const folderId = await ensureFolderPath(user.id, currentFolder, dir, folderCache);
        const key = folderId ?? 'root';
        if (!namesCache.has(key)) namesCache.set(key, await namesInFolder(user.id, folderId));
        const taken = namesCache.get(key)!;
        const name = uniqueName(file.name, taken);
        const filePath = buildStoragePath(user.id, folderId, name);

        const { error: uploadError } = await supabase.storage.
        from('filebox').
        upload(filePath, file, { contentType: file.type || undefined });
        if (uploadError) throw uploadError;

        const { data: inserted, error: dbError } = await supabase.
        from('filebox_files').
        insert({
          name,
          file_path: filePath,
          file_size: file.size,
          mime_type: file.type || null,
          folder_id: folderId,
          owner_id: user.id
        }).
        select('id').
        single();

        if (dbError) {
          await supabase.storage.from('filebox').remove([filePath]);
          throw dbError;
        }

        taken.add(name);
        uploaded++;
        await logActivity('upload', 'file', inserted.id, name, { size: file.size });
      } catch (err) {
        console.error('Upload error for', file.name, err);
        failed.push(file.name);
      }
      setUploadProgress((prev) => prev ? { ...prev, done: prev.done + 1 } : prev);
    }

    const problems: string[] = [];
    if (oversized.length > 0) problems.push(`${oversized.length} zu groß (max. 1 GB)`);
    if (failed.length > 0) problems.push(`${failed.length} fehlgeschlagen: ${failed.slice(0, 3).join(', ')}${failed.length > 3 ? ' …' : ''}`);

    if (problems.length > 0) {
      setMessage({ type: 'error', text: `${uploaded} hochgeladen, ${problems.join(', ')}` });
    } else {
      setMessage({ type: 'success', text: `${uploaded} Datei(en) hochgeladen` });
    }

    setUploading(false);
    setUploadProgress(null);
    if (uploaded > 0 || folderCache.size > 0) {
      fetchContents();
      refreshAllFolders();
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const list = Array.from(input.files ?? []);
    // Bei Ordner-Upload liefert der Browser "Ordner/Unterordner/datei.txt"
    const entries = list.map((file) => {
      const rel = (file as File & {webkitRelativePath?: string;}).webkitRelativePath || '';
      return { file, dir: rel.split('/').slice(0, -1).join('/') };
    });
    input.value = '';
    await uploadEntries(entries);
  };

  // Drag & Drop file upload handler
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer.types.includes('Files')) {
      setIsDraggingOver(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    // Only set to false if leaving the drop zone entirely
    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
      setIsDraggingOver(false);
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingOver(false);

    // Dateien und Ordner vom Desktop
    if (e.dataTransfer.types.includes('Files')) {
      const entries = await collectDroppedEntries(e.dataTransfer);
      await uploadEntries(entries);
    }
  };

  // Drag & Drop zum Verschieben (bei Mehrfachauswahl werden alle markierten Elemente verschoben)
  const handleItemDragStart = (e: React.DragEvent, type: 'file' | 'folder', id: string, name: string) => {
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('application/json', JSON.stringify({ type, id, name }));
    setDraggedItem({ type, id, name });
  };

  const handleItemDragEnd = () => {
    setDraggedItem(null);
    setDropTargetFolder(null);
  };

  const ROOT_DROP_ID = '__root__';

  const handleFolderDragOver = (e: React.DragEvent, folderId: string | null) => {
    if (!draggedItem) return;
    e.preventDefault();
    e.stopPropagation();
    if (draggedItem.id !== folderId) {
      e.dataTransfer.dropEffect = 'move';
      setDropTargetFolder(folderId ?? ROOT_DROP_ID);
    }
  };

  const handleFolderDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDropTargetFolder(null);
  };

  /** Elemente, auf die sich eine Aktion bezieht: die Auswahl, falls das Element dazugehört */
  const itemsFor = (item: ItemRef): ItemRef[] =>
  selectedItems.has(`${item.type}-${item.id}`) && selectedItems.size > 1 ? getSelectedRefs() : [item];

  const handleFolderDrop = async (e: React.DragEvent, targetFolderId: string | null) => {
    e.preventDefault();
    e.stopPropagation();
    setDropTargetFolder(null);

    if (!user || !draggedItem) return;
    const items = itemsFor(draggedItem);
    setDraggedItem(null);
    if (items.length === 1 && items[0].id === targetFolderId) return;
    await performMove(items, targetFolderId);
  };

  const performMove = async (items: ItemRef[], targetFolderId: string | null) => {
    if (!user) return;
    try {
      const result = await moveItems(user.id, items, targetFolderId);
      const targetName = targetFolderId ?
      allFolders.find((f) => f.id === targetFolderId)?.name || 'Unbekannt' :
      'Meine Dateien';
      for (const item of result.done) {
        await logActivity('move', item.type, item.id, item.name, { to_folder: targetName });
      }
      setMessage(describeBatch(`nach "${targetName}" verschoben`, result));
      clearSelection();
      refreshView();
    } catch (err) {
      console.error('Move error:', err);
      setMessage({ type: 'error', text: 'Fehler beim Verschieben' });
    }
  };

  const performCopy = async (items: ItemRef[], targetFolderId: string | null) => {
    if (!user) return;
    try {
      const result = await copyItems(user.id, items, targetFolderId);
      for (const item of result.done) {
        await logActivity('copy', item.type, item.id, item.name, { to_folder: targetFolderId });
      }
      setMessage(describeBatch('kopiert', result));
      clearSelection();
      refreshView();
    } catch (err) {
      console.error('Copy error:', err);
      setMessage({ type: 'error', text: 'Fehler beim Kopieren' });
    }
  };

  const handleRename = async (item: ItemRef, newName: string) => {
    if (!user) return;
    const parentId = item.type === 'folder' ?
    allFolders.find((f) => f.id === item.id)?.parent_id ?? null :
    files.find((f) => f.id === item.id)?.folder_id ?? currentFolder;
    await renameItem(user.id, item, newName, parentId);
    await logActivity('rename', item.type, item.id, newName, { old_name: item.name });
    setRenameTarget(null);
    setMessage({ type: 'success', text: `Umbenannt in "${newName}"` });
    // Breadcrumbs aktualisieren, falls ein Ordner im Pfad umbenannt wurde
    if (item.type === 'folder') {
      setBreadcrumbs((prev) => prev.map((c) => c.id === item.id ? { ...c, name: newName } : c));
    }
    refreshView();
  };

  /** Ausgewählte Elemente als Referenzen (für Stapelaktionen) */
  const getSelectedRefs = (): ItemRef[] => {
    const refs: ItemRef[] = [];
    selectedItems.forEach((key) => {
      const [type, ...rest] = key.split('-');
      const id = rest.join('-');
      if (type === 'folder') {
        const f = folders.find((x) => x.id === id);
        if (f) refs.push({ type: 'folder', id, name: f.name });
      } else {
        const f = files.find((x) => x.id === id);
        if (f) refs.push({ type: 'file', id, name: f.name });
      }
    });
    return refs;
  };

  const handleBulkDelete = async () => {
    const items = getSelectedRefs();
    if (!user || items.length === 0) return;
    setActionLoading('bulk-delete');
    try {
      const result = await trashItems(user.id, items);
      for (const item of result.done) await logActivity('delete', item.type, item.id, item.name);
      setMessage(describeBatch('in den Papierkorb verschoben', result));
      clearSelection();
      refreshView();
    } catch (err) {
      console.error('Bulk delete error:', err);
      setMessage({ type: 'error', text: 'Fehler beim Löschen' });
    } finally {
      setActionLoading(null);
    }
  };

  const handleDelete = async (type: 'file' | 'folder', id: string) => {
    if (!user) return;
    setActionLoading(`delete-${id}`);
    const itemName = type === 'folder' ?
    folders.find((f) => f.id === id)?.name || allFolders.find((f) => f.id === id)?.name || 'Unbekannt' :
    files.find((f) => f.id === id)?.name || 'Unbekannt';

    try {
      const result = await trashItems(user.id, [{ type, id, name: itemName }]);
      if (result.skipped.length > 0) throw new Error(result.skipped[0].reason);
      await logActivity('delete', type, id, itemName);
      setMessage({ type: 'success', text: `${type === 'folder' ? 'Ordner' : 'Datei'} in Papierkorb verschoben` });
      setSelectedItems((prev) => {
        const next = new Set(prev);
        next.delete(`${type}-${id}`);
        return next;
      });
      refreshView();
    } catch (err) {
      console.error('Delete error:', err);
      setMessage({ type: 'error', text: `Fehler beim Löschen: ${err instanceof Error ? err.message : ''}` });
    }

    setActionLoading(null);
    setContextMenu(null);
  };

  // Aus dem Papierkorb wiederherstellen (ist der Ordner weg, landet es in "Meine Dateien")
  const handleRestore = async (type: 'file' | 'folder', id: string) => {
    if (!user) return;
    setActionLoading(`restore-${id}`);
    const itemName = type === 'folder' ?
    trashedFolders.find((f) => f.id === id)?.name || 'Unbekannt' :
    trashedFiles.find((f) => f.id === id)?.name || 'Unbekannt';
    try {
      await restoreItems(user.id, [{ type, id, name: itemName }]);
      await logActivity('restore', type, id, itemName);
      setMessage({ type: 'success', text: 'Wiederhergestellt' });
      fetchTrash();
      refreshAllFolders();
    } catch (err) {
      console.error('Restore error:', err);
      setMessage({ type: 'error', text: 'Fehler beim Wiederherstellen' });
    }
    setActionLoading(null);
  };

  // Endgültig löschen (Ordner inkl. aller enthaltenen Dateien im Speicher)
  const handlePermanentDelete = async (type: 'file' | 'folder', id: string) => {
    if (!user) return;
    const itemName = type === 'folder' ?
    trashedFolders.find((f) => f.id === id)?.name :
    trashedFiles.find((f) => f.id === id)?.name;
    if (!confirm(`"${itemName ?? 'Element'}" endgültig löschen? Dies kann nicht rückgängig gemacht werden.`)) return;

    setActionLoading(`perm-delete-${id}`);
    try {
      await deletePermanently(user.id, [{ type, id, name: itemName ?? '' }]);
      setMessage({ type: 'success', text: `${type === 'folder' ? 'Ordner' : 'Datei'} endgültig gelöscht` });
      fetchTrash();
      if (type === 'folder') refreshAllFolders();
    } catch (err) {
      console.error('Permanent delete error:', err);
      setMessage({ type: 'error', text: 'Fehler beim endgültigen Löschen' });
    }
    setActionLoading(null);
  };

  // Papierkorb vollständig leeren
  const handleEmptyTrash = async () => {
    if (!user) return;
    if (!confirm('Papierkorb endgültig leeren? Diese Aktion kann nicht rückgängig gemacht werden.')) return;

    setActionLoading('empty-trash');
    try {
      await emptyTrash(user.id);
      setMessage({ type: 'success', text: 'Papierkorb geleert' });
    } catch (err) {
      console.error('Error emptying trash:', err);
      setMessage({ type: 'error', text: 'Fehler beim Leeren des Papierkorbs' });
    } finally {
      fetchTrash();
      refreshAllFolders();
      setActionLoading(null);
    }
  };

  // Fetch trashed items
  const fetchTrash = async () => {
    if (!supabase || !user) return;

    try {
      const { data: foldersData, error: foldersError } = await supabase
        .from('filebox_folders')
        .select('*')
        .eq('owner_id', user.id)
        .not('deleted_at', 'is', null)
        .order('deleted_at', { ascending: false });

      if (foldersError) {
        console.error('Error fetching trashed folders:', foldersError);
      }

      const { data: filesData, error: filesError } = await supabase
        .from('filebox_files')
        .select('*')
        .eq('owner_id', user.id)
        .not('deleted_at', 'is', null)
        .order('deleted_at', { ascending: false });

      if (filesError) {
        console.error('Error fetching trashed files:', filesError);
      }

      setTrashedFolders(foldersData || []);

      if (filesData) {
        const filesWithUrls = await Promise.all(
          filesData.map(async (file) => {
            const { data } = await supabase.storage
              .from('filebox')
              .createSignedUrl(file.file_path, 3600);
            return { ...file, url: data?.signedUrl };
          })
        );
        setTrashedFiles(filesWithUrls);
      } else {
        setTrashedFiles([]);
      }
    } catch (err) {
      console.error('Error in fetchTrash:', err);
    }
  };

  // Fetch favorites
  const fetchFavorites = async () => {
    if (!supabase || !user) return;

    const { data } = await supabase.
    from('filebox_favorites').
    select('item_type, item_id').
    eq('user_id', user.id);

    setFavorites(data || []);
  };

  // Toggle favorite
  const toggleFavorite = async (type: 'file' | 'folder', id: string) => {
    if (!supabase || !user) return;

    const isFav = favorites.some((f) => f.item_type === type && f.item_id === id);

    if (isFav) {
      const { error } = await supabase
        .from('filebox_favorites')
        .delete()
        .eq('user_id', user.id)
        .eq('item_type', type)
        .eq('item_id', id);
      
      if (error) {
        setMessage({ type: 'error', text: 'Fehler beim Entfernen aus Favoriten' });
        return;
      }
      setMessage({ type: 'success', text: 'Aus Favoriten entfernt' });
    } else {
      const { error } = await supabase
        .from('filebox_favorites')
        .insert({ user_id: user.id, item_type: type, item_id: id });
      
      if (error) {
        setMessage({ type: 'error', text: 'Fehler beim Hinzufügen zu Favoriten' });
        return;
      }
      setMessage({ type: 'success', text: 'Zu Favoriten hinzugefügt' });
    }

    fetchFavorites();
  };

  // Check if item is favorite
  const isFavorite = (type: 'file' | 'folder', id: string): boolean => {
    return favorites.some((f) => f.item_type === type && f.item_id === id);
  };

  // Fetch recent files
  const fetchRecentFiles = async () => {
    if (!supabase || !user) return;

    const { data } = await supabase.
    from('filebox_files').
    select('*').
    eq('owner_id', user.id).
    is('deleted_at', null).
    not('last_accessed_at', 'is', null).
    order('last_accessed_at', { ascending: false }).
    limit(20);

    if (data) {
      const filesWithUrls = await Promise.all(
        data.map(async (file) => {
          const { data: urlData } = await supabase.storage.
          from('filebox').
          createSignedUrl(file.file_path, 3600);
          return { ...file, url: urlData?.signedUrl };
        })
      );
      setRecentFiles(filesWithUrls);
    }
  };

  // Update last accessed
  const updateLastAccessed = async (fileId: string) => {
    if (!supabase || !user) return;

    await supabase.
    from('filebox_files').
    update({ last_accessed_at: new Date().toISOString() }).
    eq('id', fileId).
    eq('owner_id', user.id);
  };

  // Log activity
  const logActivity = async (
  action: 'upload' | 'download' | 'delete' | 'restore' | 'move' | 'rename' | 'copy' | 'share' | 'unshare' | 'create_folder' | 'view',
  itemType: 'file' | 'folder',
  itemId: string,
  itemName: string,
  details?: Record<string, unknown>) =>
  {
    if (!supabase || !user) return;

    await supabase.
    from('filebox_activity_log').
    insert({
      user_id: user.id,
      action,
      item_type: itemType,
      item_id: itemId,
      item_name: itemName,
      details: (details || {}) as Json
    });
  };

  // WebDAV Token Management
  const fetchWebDavToken = async () => {
    if (!supabase || !user) return;

    const { data } = await supabase.
    from('webdav_tokens').
    select('token, is_active').
    eq('user_id', user.id).
    single();

    if (data && data.is_active) {
      setWebdavToken(data.token);
    } else {
      setWebdavToken(null);
    }
  };

  const generateWebDavToken = async () => {
    if (!supabase || !user) return;
    setWebdavTokenLoading(true);

    // Generate a secure random token
    const tokenArray = new Uint8Array(32);
    crypto.getRandomValues(tokenArray);
    const newToken = Array.from(tokenArray).
    map((b) => b.toString(16).padStart(2, '0')).
    join('');

    // Check if token exists
    const { data: existing } = await supabase.
    from('webdav_tokens').
    select('id').
    eq('user_id', user.id).
    single();

    if (existing) {
      await supabase.
      from('webdav_tokens').
      update({ token: newToken, is_active: true, created_at: new Date().toISOString() }).
      eq('user_id', user.id);
    } else {
      await supabase.
      from('webdav_tokens').
      insert({ user_id: user.id, token: newToken });
    }

    setWebdavToken(newToken);
    setWebdavTokenLoading(false);
  };

  const revokeWebDavToken = async () => {
    if (!supabase || !user) return;
    setWebdavTokenLoading(true);

    await supabase.
    from('webdav_tokens').
    update({ is_active: false }).
    eq('user_id', user.id);

    setWebdavToken(null);
    setWebdavTokenLoading(false);
  };

  const copyToClipboard = (text: string, field: string) => {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand('copy');
    document.body.removeChild(textarea);
    setWebdavCopied(field);
    setTimeout(() => setWebdavCopied(null), 2000);
  };

  // Multi-selection handlers
  const toggleItemSelection = (id: string) => {
    setSelectedItems((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(id)) {
        newSet.delete(id);
      } else {
        newSet.add(id);
      }
      return newSet;
    });
  };

  const selectAllVisible = () => {
    const allIds = new Set<string>();
    filteredFiles.forEach((f) => allIds.add(`file-${f.id}`));
    filteredFolders.forEach((f) => allIds.add(`folder-${f.id}`));
    setSelectedItems(allIds);
  };

  const clearSelection = () => {
    setSelectedItems(new Set());
    setSelectionMode(false);
  };

  // ZIP-Download: Dateien und (unter "Meine Dateien") ganze Ordner mit Unterordnern
  const downloadZip = async (items: ItemRef[], zipName: string) => {
    if (!supabase || !user || items.length === 0) return;

    setZipDownloading(true);
    try {
      const usable = showSharedWithMe ? items.filter((i) => i.type === 'file') : items;
      const entries = await collectZipEntries(user.id, usable);
      if (entries.length === 0) {
        setMessage({ type: 'error', text: 'Keine Dateien zum Herunterladen' });
        return;
      }

      const JSZip = (await import('jszip')).default;
      const zip = new JSZip();
      const usedPaths = new Set<string>();
      for (const { path, file } of entries) {
        const { data } = await supabase.storage.from('filebox').download(file.file_path);
        if (!data) continue;
        // Doppelte Namen im ZIP vermeiden
        let zipPath = path;
        if (usedPaths.has(zipPath.toLowerCase())) {
          const dir = zipPath.includes('/') ? zipPath.slice(0, zipPath.lastIndexOf('/') + 1) : '';
          const taken = Array.from(usedPaths).filter((p) => p.startsWith(dir.toLowerCase())).map((p) => p.slice(dir.length));
          zipPath = dir + uniqueName(zipPath.slice(dir.length), taken);
        }
        usedPaths.add(zipPath.toLowerCase());
        zip.file(zipPath, data);
      }
      for (const item of usable) await logActivity('download', item.type, item.id, item.name, { via: 'zip' });

      const content = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(content);
      const link = document.createElement('a');
      link.href = url;
      link.download = zipName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      setMessage({ type: 'success', text: `${entries.length} Datei(en) als ZIP heruntergeladen` });
    } catch (err) {
      console.error('ZIP download error:', err);
      setMessage({ type: 'error', text: 'ZIP-Download fehlgeschlagen' });
    } finally {
      setZipDownloading(false);
    }
  };

  const handleZipDownload = async () => {
    await downloadZip(getSelectedRefs(), `filebox-download-${new Date().toISOString().slice(0, 10)}.zip`);
    clearSelection();
  };

  // Tastaturkürzel: Entf = Papierkorb, F2 = Umbenennen, Esc = Auswahl aufheben
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest('input, textarea, select, [contenteditable="true"]')) return;
      if (renameTarget || pickerState || showNewFolderDialog || showShareDialog || previewFile) return;
      if (showSharedWithMe || showTrash || showFavorites || showRecent) return;

      if (e.key === 'Escape' && selectedItems.size > 0) {
        clearSelection();
      } else if (e.key === 'Delete' && selectedItems.size > 0) {
        e.preventDefault();
        handleBulkDelete();
      } else if (e.key === 'F2' && selectedItems.size === 1) {
        e.preventDefault();
        const [ref] = getSelectedRefs();
        if (ref) setRenameTarget(ref);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // Load favorites on mount
  useEffect(() => {
    const loadFavorites = async () => {
      if (!supabase || !user || !hasAccess) return;

      const { data } = await supabase.
      from('filebox_favorites').
      select('item_type, item_id').
      eq('user_id', user.id);

      setFavorites(data || []);
    };
    loadFavorites();
  }, [hasAccess, user]);

  const handleDownload = async (file: FileboxFile) => {
    if (!supabase || !user) return;

    try {
      // Get a fresh signed URL for download
      const { data, error } = await supabase.storage.
      from('filebox').
      createSignedUrl(file.file_path, 300, { download: file.name });

      if (error || !data?.signedUrl) {
        setMessage({ type: 'error', text: 'Download fehlgeschlagen: URL konnte nicht erstellt werden' });
        return;
      }

      // Open the signed URL directly - the download header will trigger download
      const link = document.createElement('a');
      link.href = data.signedUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      await logActivity('download', 'file', file.id, file.name);
      setMessage({ type: 'success', text: 'Download gestartet' });
    } catch (err) {
      console.error('Download error:', err);
      setMessage({ type: 'error', text: 'Download fehlgeschlagen' });
    }
  };

  const openShareDialog = async (type: 'file' | 'folder', id: string, name: string) => {
    if (!supabase) return;

    setShareItem({ type, id, name });
    setShareEmail('');
    setSharePermission('read');
    setShareCanReshare(false);
    setShareExpiresAt('');

    // Fetch existing shares
    const { data: shares } = await supabase.
    from('filebox_shares').
    select('*').
    eq('item_type', type).
    eq('item_id', id);

    // Fetch users for email lookup
    const { data: profiles } = await supabase.
    from('profiles').
    select('id, email, full_name');

    setUsers(profiles || []);

    if (shares && profiles) {
      const sharesWithEmail = shares.map((share) => ({
        ...share,
        shared_with_email: profiles.find((p) => p.id === share.shared_with_id)?.email || 'Unbekannt'
      }));
      setExistingShares(sharesWithEmail as FileboxShare[]);
    } else {
      setExistingShares([]);
    }

    setShowShareDialog(true);
    setContextMenu(null);
  };

  const handleShare = async () => {
    if (!supabase || !user || !shareItem || !shareEmail.trim()) return;

    const targetUser = users.find((u) => u.email.toLowerCase() === shareEmail.toLowerCase().trim());
    if (!targetUser) {
      setMessage({ type: 'error', text: 'Benutzer nicht gefunden' });
      return;
    }

    if (targetUser.id === user.id) {
      setMessage({ type: 'error', text: 'Sie können nicht mit sich selbst teilen' });
      return;
    }

    setActionLoading('share');

    const { error } = await supabase.
    from('filebox_shares').
    insert({
      item_type: shareItem.type,
      item_id: shareItem.id,
      owner_id: user.id,
      shared_with_id: targetUser.id,
      permission: sharePermission,
      can_reshare: shareCanReshare,
      expires_at: shareExpiresAt || null
    });

    if (error) {
      if (error.code === '23505') {
        setMessage({ type: 'error', text: 'Bereits mit diesem Benutzer geteilt' });
      } else {
        setMessage({ type: 'error', text: 'Fehler beim Teilen' });
      }
    } else {
      await logActivity('share', shareItem.type, shareItem.id, shareItem.name, { shared_with: targetUser.email });
      setMessage({ type: 'success', text: 'Erfolgreich geteilt' });
      openShareDialog(shareItem.type, shareItem.id, shareItem.name);
    }

    setActionLoading(null);
  };

  const handleRemoveShare = async (shareId: string) => {
    if (!supabase || !user || !shareItem) return;

    setActionLoading(`remove-share-${shareId}`);

    const shareToRemove = existingShares.find((s) => s.id === shareId);
    const { error } = await supabase
      .from('filebox_shares')
      .delete()
      .eq('id', shareId)
      .eq('owner_id', user.id);

    if (error) {
      setMessage({ type: 'error', text: 'Fehler beim Entfernen der Freigabe' });
    } else {
      if (shareToRemove) {
        await logActivity('unshare', shareItem.type, shareItem.id, shareItem.name, { removed_user: shareToRemove.shared_with_email });
      }
      setExistingShares((prev) => prev.filter((s) => s.id !== shareId));
    }

    setActionLoading(null);
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  const formatDate = (dateString: string): string => {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

    if (diffDays === 0) {
      return 'Heute, ' + date.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
    } else if (diffDays === 1) {
      return 'Gestern, ' + date.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
    } else if (diffDays < 7) {
      return date.toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' });
    } else {
      return date.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
    }
  };

  const getFileIcon = (mimeType: string | null, fileName?: string): string => {
    const ext = fileName?.split('.').pop()?.toLowerCase();

    // Check by extension first for more specific icons
    if (ext === 'pdf') return '📕';
    if (ext === 'doc' || ext === 'docx') return '📘';
    if (ext === 'xls' || ext === 'xlsx') return '📗';
    if (ext === 'ppt' || ext === 'pptx') return '📙';
    if (ext === 'zip' || ext === 'rar' || ext === '7z') return '📦';
    if (ext === 'txt') return '📄';
    if (ext === 'mp3' || ext === 'wav' || ext === 'ogg' || ext === 'flac') return '🎵';
    if (ext === 'mp4' || ext === 'mov' || ext === 'avi' || ext === 'mkv' || ext === 'webm') return '🎬';
    if (ext === 'jpg' || ext === 'jpeg' || ext === 'png' || ext === 'gif' || ext === 'webp' || ext === 'svg') return '🖼️';

    // Fallback to mime type
    if (!mimeType) return '📄';
    if (mimeType.startsWith('image/')) return '🖼️';
    if (mimeType.startsWith('video/')) return '🎬';
    if (mimeType.startsWith('audio/')) return '🎵';
    if (mimeType.includes('pdf')) return '📕';
    if (mimeType.includes('word') || mimeType.includes('document')) return '📘';
    if (mimeType.includes('sheet') || mimeType.includes('excel')) return '📗';
    if (mimeType.includes('presentation') || mimeType.includes('powerpoint')) return '📙';
    if (mimeType.includes('zip') || mimeType.includes('rar') || mimeType.includes('compressed')) return '📦';
    return '📄';
  };

  const isRecentlyModified = (dateString: string): 'today' | 'week' | 'none' => {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffHours = diffMs / (1000 * 60 * 60);
    const diffDays = diffMs / (1000 * 60 * 60 * 24);

    if (diffHours < 24) return 'today';
    if (diffDays < 7) return 'week';
    return 'none';
  };

  const canPreview = (file: FileboxFile): boolean => {
    const ext = file.name.split('.').pop()?.toLowerCase();
    const previewableExts = [
    'jpg', 'jpeg', 'png', 'gif', 'webp', 'svg',
    'mp3', 'wav', 'ogg',
    'mp4', 'webm', 'mov',
    'pdf',
    'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx'];

    return previewableExts.includes(ext || '');
  };

  const getPreviewType = (file: FileboxFile): 'image' | 'audio' | 'video' | 'pdf' | 'office' | null => {
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg'].includes(ext || '')) return 'image';
    if (['mp3', 'wav', 'ogg', 'flac'].includes(ext || '')) return 'audio';
    if (['mp4', 'webm', 'mov', 'avi', 'mkv'].includes(ext || '')) return 'video';
    if (ext === 'pdf') return 'pdf';
    if (['doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx'].includes(ext || '')) return 'office';
    return null;
  };

  const getOfficeViewerUrl = (fileUrl: string): string => {
    // Use Microsoft Office Online viewer for Office documents
    return `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(fileUrl)}`;
  };

  const getGoogleDocsViewerUrl = (fileUrl: string): string => {
    // Use Google Docs viewer as fallback for PDFs
    return `https://docs.google.com/viewer?url=${encodeURIComponent(fileUrl)}&embedded=true`;
  };

  // Apply content filter
  const visibleFolders = contentFilter === 'files' ? [] : folders;
  const visibleFiles = contentFilter === 'folders' ? [] : files;

  // Apply search filter
  const searchedFolders = visibleFolders.filter((f) =>
  f.name.toLowerCase().includes(searchQuery.toLowerCase())
  );
  const searchedFiles = visibleFiles.filter((f) =>
  f.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Apply sorting
  const sortedFolders = [...searchedFolders].sort((a, b) => {
    let comparison = 0;
    if (sortBy === 'name') {
      comparison = a.name.localeCompare(b.name);
    } else if (sortBy === 'updated') {
      comparison = new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
    }
    return sortOrder === 'asc' ? comparison : -comparison;
  });

  const sortedFiles = [...searchedFiles].sort((a, b) => {
    let comparison = 0;
    if (sortBy === 'name') {
      comparison = a.name.localeCompare(b.name);
    } else if (sortBy === 'updated') {
      comparison = new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
    } else if (sortBy === 'size') {
      comparison = a.file_size - b.file_size;
    }
    return sortOrder === 'asc' ? comparison : -comparison;
  });

  const filteredFolders = sortedFolders;
  const filteredFiles = sortedFiles;

  if (loading && hasAccess === null) {
    return (
      <div data-ev-id="ev_8b8633a462" className="min-h-screen bg-background">
        <Navbar />
        <div data-ev-id="ev_40f0f136a8" className="pt-24 flex items-center justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
      </div>);

  }

  if (!user) {
    return (
      <div data-ev-id="ev_631ce7908d" className="min-h-screen bg-background">
        <Navbar />
        <div data-ev-id="ev_c0d2701518" className="pt-24 px-6 max-w-4xl mx-auto text-center">
          <Lock className="w-16 h-16 text-text-muted mx-auto mb-4" />
          <h1 data-ev-id="ev_f056dd3b33" className="text-2xl font-semibold text-text mb-2">Anmeldung erforderlich</h1>
          <p data-ev-id="ev_31d60b4c52" className="text-text-muted">Bitte melden Sie sich an, um auf die Filebox zuzugreifen.</p>
        </div>
      </div>);

  }

  if (!hasAccess) {
    return (
      <div data-ev-id="ev_de43cc9e16" className="min-h-screen bg-background">
        <Navbar />
        <div data-ev-id="ev_517dbda98b" className="pt-24 px-6 max-w-4xl mx-auto text-center">
          <Shield className="w-16 h-16 text-text-muted mx-auto mb-4" />
          <h1 data-ev-id="ev_ea2bc254b7" className="text-2xl font-semibold text-text mb-2">Kein Zugang</h1>
          <p data-ev-id="ev_c773f29dfb" className="text-text-muted">Sie haben keinen Zugang zur Filebox. Bitte kontaktieren Sie den Administrator.</p>
        </div>
      </div>);

  }

  return (
    <div data-ev-id="ev_1a03a30584" className="min-h-screen bg-background">
      <Navbar />
      
      <main data-ev-id="ev_7d4a0d6909" className="pt-24 pb-20 px-6 max-w-7xl mx-auto">
        {/* Back Link */}
        <Link data-ev-id="ev_bb50bcd2f0" to="/" className="inline-flex items-center gap-2 text-text-muted hover:text-text mb-6 transition-colors">
          <ArrowLeft className="w-4 h-4" />
          Zurück zur Startseite
        </Link>

        {/* Header */}
        <div data-ev-id="ev_5f70cf853a" className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div data-ev-id="ev_cbdb64047d" className="flex items-center gap-3">
            <div data-ev-id="ev_3990413d06" className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
              <Folder className="w-5 h-5 text-primary" />
            </div>
            <h1 data-ev-id="ev_138d4db63c" className="text-2xl font-semibold text-text">Filebox</h1>
            <p data-ev-id="ev_ce972ca887" className="text-text-muted text-sm mt-1">Ihre persönliche Dateiablage</p>
          </div>

          <div data-ev-id="ev_cac518a9a9" className="flex items-center gap-2 flex-wrap">
            <button data-ev-id="ev_da7aa90a52"
            onClick={() => {
              setShowSharedWithMe(false);
              setShowTrash(false);
              setShowFavorites(false);
              setShowRecent(false);

              setCurrentFolder(null);
              setSelectedItems(new Set());
              setBreadcrumbs([{ id: null, name: 'Meine Dateien' }]);
            }}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
            !showSharedWithMe && !showTrash && !showFavorites && !showRecent ? 'bg-primary text-primary-foreground' : 'bg-muted text-text hover:bg-muted/80'}`
            }>
              Meine Dateien
            </button>
            <button data-ev-id="ev_342c57a7bd"
            onClick={() => {
              setShowSharedWithMe(true);
              setShowTrash(false);
              setShowFavorites(false);
              setShowRecent(false);
              setCurrentFolder(null);
              setSelectedItems(new Set());
              setBreadcrumbs([{ id: null, name: 'Geteilt mit mir' }]);
            }}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-2 ${
            showSharedWithMe && !showTrash ? 'bg-primary text-primary-foreground' : 'bg-muted text-text hover:bg-muted/80'}`
            }>
              <Users className="w-4 h-4" />
              Geteilt mit mir
            </button>
          </div>
        </div>

        {/* Message */}
        {message &&
        <div data-ev-id="ev_866c65f902" className={`mb-4 p-3 rounded-lg flex items-center gap-2 ${
        message.type === 'success' ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20' : 'bg-destructive/10 text-destructive border border-destructive/20'}`
        }>
            {message.type === 'success' ? <Check className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
            {message.text}
          </div>
        }

        {/* Main Layout with Sidebar */}
        <div data-ev-id="ev_b860c10f2e" className="flex gap-6">
          {/* Folder Tree Sidebar */}
          {!showSharedWithMe &&
          <div data-ev-id="ev_c4de69404c" className={`${showSidebar ? 'w-64' : 'w-0'} shrink-0 transition-all duration-300 overflow-hidden hidden lg:block`}>
              <div data-ev-id="ev_dbd836e66a" className="bg-surface border border-border rounded-xl p-3 sticky top-24">
                <div data-ev-id="ev_48c578c562" className="flex items-center justify-between mb-3">
                  <h3 data-ev-id="ev_1546d4663d" className="text-sm font-medium text-text flex items-center gap-2">
                    <FolderIcon className="w-4 h-4 text-primary" />
                    Ordnerstruktur
                  </h3>
                  <button data-ev-id="ev_dfd081ce6f"
                onClick={() => setShowSidebar(false)}
                className="p-1 hover:bg-muted rounded transition-colors"
                title="Seitenleiste ausblenden">

                    <PanelLeftClose className="w-4 h-4 text-text-muted" />
                  </button>
                </div>
                
                <div data-ev-id="ev_4ef8ca8c86" className="max-h-[60vh] overflow-y-auto">
                  {/* Root folder */}
                  <button data-ev-id="ev_71b34dd4cd"
                onClick={() => {setShowFavorites(false);setShowRecent(false);setShowTrash(false);setShowSharedWithMe(false);navigateToFolderFromTree(null, 'Meine Dateien');}}
                className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-sm transition-colors ${
                currentFolder === null && !showFavorites && !showRecent && !showTrash && !showSharedWithMe ? 'bg-primary/10 text-primary font-medium' : 'text-text hover:bg-muted'}`
                }>

                    <Home className="w-4 h-4" />
                    Meine Dateien
                  </button>
                  
                  {/* Folder Tree */}
                  <div data-ev-id="ev_aff8806055" className="mt-1">
                    {getChildFolders(null).map((folder) =>
                  <FolderTreeNode
                    key={folder.id}
                    folder={folder}
                    level={0}
                    currentFolder={currentFolder}
                    expandedFolders={expandedFolders}
                    toggleExpanded={toggleFolderExpanded}
                    navigateToFolder={navigateToFolderFromTree}
                    hasChildren={hasChildren}
                    getChildFolders={getChildFolders} />

                  )}
                  </div>
                  
                  {/* Divider */}
                  <div data-ev-id="ev_sidebar_divider" className="my-3 border-t border-border" />
                  
                  {/* Favorites */}
                  <button
                  data-ev-id="ev_sidebar_favorites"
                  onClick={() => {setShowFavorites(true);setShowRecent(false);setShowTrash(false);setShowSharedWithMe(false);}}
                  className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-sm transition-colors ${
                  showFavorites ? 'bg-primary/10 text-primary font-medium' : 'text-text hover:bg-muted'}`
                  }>

                    <Star className={`w-4 h-4 ${showFavorites ? 'text-primary fill-primary' : 'text-yellow-500'}`} />
                    Favoriten
                    {favorites.length > 0 &&
                  <span data-ev-id="ev_9a7ee9449e" className="ml-auto text-xs text-text-muted">{favorites.length}</span>
                  }
                  </button>
                  
                  {/* Recent Files */}
                  <button
                  data-ev-id="ev_sidebar_recent"
                  onClick={() => {setShowRecent(true);setShowFavorites(false);setShowTrash(false);setShowSharedWithMe(false);fetchRecentFiles();}}
                  className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-sm transition-colors ${
                  showRecent ? 'bg-primary/10 text-primary font-medium' : 'text-text hover:bg-muted'}`
                  }>

                    <History className="w-4 h-4 text-text-muted" />
                    Zuletzt verwendet
                  </button>
                  
                  {/* Trash */}
                  <button
                  data-ev-id="ev_sidebar_trash"
                  onClick={() => {setShowTrash(true);setShowFavorites(false);setShowRecent(false);setShowSharedWithMe(false);fetchTrash();}}
                  className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-sm transition-colors ${
                  showTrash ? 'bg-destructive/10 text-destructive font-medium' : 'text-text hover:bg-muted'}`
                  }>

                    <Trash2 className={`w-4 h-4 ${showTrash ? 'text-destructive' : 'text-text-muted'}`} />
                    Papierkorb
                    {(trashedFiles.length > 0 || trashedFolders.length > 0) &&
                  <span data-ev-id="ev_31fa206645" className="ml-auto px-1.5 py-0.5 text-xs bg-destructive/20 text-destructive rounded-full">
                        {trashedFiles.length + trashedFolders.length}
                      </span>
                  }
                  </button>
                  

                </div>
              </div>
            </div>
          }

          {/* Show sidebar toggle when hidden */}
          {!showSharedWithMe && !showSidebar &&
          <button data-ev-id="ev_88188e0ff9"
          onClick={() => setShowSidebar(true)}
          className="hidden lg:flex fixed left-4 top-1/2 -translate-y-1/2 z-30 p-2 bg-surface border border-border rounded-lg shadow-lg hover:bg-muted transition-colors"
          title="Seitenleiste einblenden">

              <PanelLeft className="w-5 h-5 text-text" />
            </button>
          }

          {/* Main Content Area */}
          <div data-ev-id="ev_4f362e4a7b" className="flex-1 min-w-0">
            {/* Toolbar */}
        {!showSharedWithMe && !showTrash && !showFavorites && !showRecent &&
            <div data-ev-id="ev_29b3a7df54" className="flex flex-col sm:flex-row items-start sm:items-center gap-4 mb-6 p-4 bg-surface border border-border rounded-xl">
            <div data-ev-id="ev_e075cff86e" className="flex items-center gap-2">
              <button data-ev-id="ev_200de9536d"
                onClick={() => setShowNewFolderDialog(true)}
                className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary-muted transition-colors text-sm font-medium">

                <FolderPlus className="w-4 h-4" />
                Neuer Ordner
              </button>
              <button data-ev-id="ev_0cf93ad6d9"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                className="flex items-center gap-2 px-4 py-2 bg-muted text-text rounded-lg hover:bg-muted/80 transition-colors text-sm font-medium disabled:opacity-50">

                {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                {uploadProgress ? `${uploadProgress.done}/${uploadProgress.total}` : 'Hochladen'}
              </button>
              <button
                onClick={() => folderInputRef.current?.click()}
                disabled={uploading}
                title="Ganzen Ordner mit Unterordnern hochladen"
                className="flex items-center gap-2 px-3 py-2 bg-muted text-text rounded-lg hover:bg-muted/80 transition-colors text-sm font-medium disabled:opacity-50">

                <FolderUp className="w-4 h-4" />
                <span className="hidden xl:inline">Ordner hochladen</span>
              </button>
              <input data-ev-id="ev_f5b384c732"
                ref={fileInputRef}
                type="file"
                multiple
                onChange={handleFileUpload}
                className="hidden" />
              <input
                ref={(el) => {
                  folderInputRef.current = el;
                  // webkitdirectory ist kein React-Attribut – direkt setzen
                  if (el) {el.setAttribute('webkitdirectory', '');el.setAttribute('directory', '');}
                }}
                type="file"
                multiple
                onChange={handleFileUpload}
                className="hidden" />

            </div>

            <div data-ev-id="ev_456b2a18cc" className="flex-1 w-full sm:w-auto">
              <div data-ev-id="ev_b043fe8d2d" className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
                <input data-ev-id="ev_214b4bbe5a"
                  type="text"
                  placeholder="Suchen..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 bg-input border border-border rounded-lg text-text text-sm focus:outline-none focus:ring-2 focus:ring-primary/50" />

              </div>
            </div>

            {/* Content Filter */}
            <div data-ev-id="ev_content_filter" className="flex items-center gap-1 bg-muted rounded-lg p-1">
              <button data-ev-id="ev_39911b4ed8"
                onClick={() => setContentFilter('all')}
                title="Alle anzeigen"
                className={`p-2 rounded-md transition-colors ${contentFilter === 'all' ? 'bg-surface shadow-sm' : 'hover:bg-surface/50'}`}>
                <Filter className="w-4 h-4 text-text" />
              </button>
              <button data-ev-id="ev_d050788151"
                onClick={() => setContentFilter('folders')}
                title="Nur Ordner"
                className={`p-2 rounded-md transition-colors ${contentFilter === 'folders' ? 'bg-surface shadow-sm' : 'hover:bg-surface/50'}`}>
                <FolderIcon className="w-4 h-4 text-text" />
              </button>
              <button data-ev-id="ev_c28b2eeae3"
                onClick={() => setContentFilter('files')}
                title="Nur Dateien"
                className={`p-2 rounded-md transition-colors ${contentFilter === 'files' ? 'bg-surface shadow-sm' : 'hover:bg-surface/50'}`}>
                <FileIcon className="w-4 h-4 text-text" />
              </button>
            </div>

            {/* Sort Options */}
            <div data-ev-id="ev_sort_options" className="flex items-center gap-1 bg-muted rounded-lg p-1">
              <button data-ev-id="ev_8f8bc9c5c3"
                onClick={() => {setSortBy('name');setSortOrder(sortBy === 'name' && sortOrder === 'asc' ? 'desc' : 'asc');}}
                title="Nach Name sortieren"
                className={`p-2 rounded-md transition-colors ${sortBy === 'name' ? 'bg-surface shadow-sm' : 'hover:bg-surface/50'}`}>
                <ArrowUpDown className="w-4 h-4 text-text" />
              </button>
              <button data-ev-id="ev_f5867cbdad"
                onClick={() => {setSortBy('updated');setSortOrder(sortBy === 'updated' && sortOrder === 'desc' ? 'asc' : 'desc');}}
                title="Nach Änderungsdatum sortieren"
                className={`p-2 rounded-md transition-colors ${sortBy === 'updated' ? 'bg-surface shadow-sm' : 'hover:bg-surface/50'}`}>
                <Clock className="w-4 h-4 text-text" />
              </button>
            </div>

            {/* View Mode */}
            <div data-ev-id="ev_dfc87213f3" className="flex items-center gap-1 bg-muted rounded-lg p-1">
              <button data-ev-id="ev_706b125594"
                onClick={() => setViewMode('grid')}
                title="Rasteransicht"
                className={`p-2 rounded-md transition-colors ${viewMode === 'grid' ? 'bg-surface shadow-sm' : 'hover:bg-surface/50'}`}>
                <Grid className="w-4 h-4 text-text" />
              </button>
              <button data-ev-id="ev_721ff3aa87"
                onClick={() => setViewMode('list')}
                title="Listenansicht"
                className={`p-2 rounded-md transition-colors ${viewMode === 'list' ? 'bg-surface shadow-sm' : 'hover:bg-surface/50'}`}>
                <List className="w-4 h-4 text-text" />
              </button>
            </div>

            {/* WebDAV Settings */}
            <button data-ev-id="ev_e35fdf38a2"
              onClick={() => {setShowWebDavModal(true);fetchWebDavToken();}}
              title="WebDAV-Verbindung"
              className="p-2 rounded-lg bg-muted hover:bg-muted/80 transition-colors">
              <LinkIcon className="w-4 h-4 text-text" />
            </button>
          </div>
            }

        {/* Breadcrumbs */}
        {!showTrash && !showFavorites && !showRecent &&
            <div data-ev-id="ev_1f620fc718" className="flex items-center gap-2 mb-4 text-sm overflow-x-auto pb-2">
            {breadcrumbs.map((crumb, index) =>
              <div data-ev-id="ev_2b9e54be00" key={index} className="flex items-center gap-2 shrink-0">
                {index > 0 && <ChevronRight className="w-4 h-4 text-text-muted" />}
                <button data-ev-id="ev_87f1105f01"
                onClick={() => navigateToBreadcrumb(index)}
                onDragOver={!showSharedWithMe && index < breadcrumbs.length - 1 ? (e) => handleFolderDragOver(e, crumb.id) : undefined}
                onDragLeave={!showSharedWithMe ? handleFolderDragLeave : undefined}
                onDrop={!showSharedWithMe && index < breadcrumbs.length - 1 ? (e) => handleFolderDrop(e, crumb.id) : undefined}
                className={`flex items-center gap-1 px-2 py-1 rounded hover:bg-muted transition-colors ${
                dropTargetFolder === (crumb.id ?? ROOT_DROP_ID) ? 'bg-primary/15 ring-2 ring-primary/40' : ''} ${
                index === breadcrumbs.length - 1 ? 'text-text font-medium' : 'text-text-muted'}`
                }>

                  {index === 0 && (showSharedWithMe ? <Users className="w-4 h-4" /> : <Home className="w-4 h-4" />)}
                  {crumb.name}
                </button>
              </div>
              )}
          </div>
            }

        {/* Multi-Selection Toolbar */}
        {selectedItems.size > 0 &&
            <div data-ev-id="ev_selection_toolbar" className="flex items-center gap-3 mb-4 p-3 bg-primary/10 border border-primary/30 rounded-lg">
            <div data-ev-id="ev_d86b5d9a94" className="flex items-center gap-2">
              <CheckSquare className="w-5 h-5 text-primary" />
              <span data-ev-id="ev_77d1926dde" className="font-medium text-text">
                {selectedItems.size} ausgewählt
              </span>
            </div>
            <div data-ev-id="ev_13c47bbdce" className="flex-1" />
            <button
                data-ev-id="ev_select_all_btn"
                onClick={selectAllVisible}
                className="flex items-center gap-2 px-3 py-1.5 text-sm text-text hover:bg-muted rounded-lg transition-colors">

              <Square className="w-4 h-4" />
              Alle auswählen
            </button>
            <button
                data-ev-id="ev_zip_download_btn"
                onClick={handleZipDownload}
                disabled={zipDownloading || showSharedWithMe && Array.from(selectedItems).filter((id) => id.startsWith('file-')).length === 0}
                className="flex items-center gap-2 px-4 py-1.5 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors text-sm font-medium disabled:opacity-50">

              {zipDownloading ?
                <Loader2 className="w-4 h-4 animate-spin" /> :

                <FileArchive className="w-4 h-4" />
                }
              ZIP herunterladen
            </button>
            {!showSharedWithMe &&
              <>
                <button
                  onClick={() => setPickerState({ mode: 'move', items: getSelectedRefs() })}
                  className="flex items-center gap-2 px-3 py-1.5 text-sm text-text bg-surface border border-border hover:border-primary/40 rounded-lg transition-colors">

                  <FolderInput className="w-4 h-4" />
                  <span className="hidden sm:inline">Verschieben</span>
                </button>
                <button
                  onClick={() => setPickerState({ mode: 'copy', items: getSelectedRefs() })}
                  className="flex items-center gap-2 px-3 py-1.5 text-sm text-text bg-surface border border-border hover:border-primary/40 rounded-lg transition-colors">

                  <Copy className="w-4 h-4" />
                  <span className="hidden sm:inline">Kopieren</span>
                </button>
                {selectedItems.size === 1 &&
                <button
                  onClick={() => {const [ref] = getSelectedRefs();if (ref) setRenameTarget(ref);}}
                  className="flex items-center gap-2 px-3 py-1.5 text-sm text-text bg-surface border border-border hover:border-primary/40 rounded-lg transition-colors">

                    <Pencil className="w-4 h-4" />
                    <span className="hidden sm:inline">Umbenennen</span>
                  </button>
                }
                <button
                  onClick={handleBulkDelete}
                  disabled={actionLoading === 'bulk-delete'}
                  className="flex items-center gap-2 px-3 py-1.5 text-sm text-destructive bg-destructive/10 hover:bg-destructive/20 rounded-lg transition-colors disabled:opacity-50">

                  {actionLoading === 'bulk-delete' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                  <span className="hidden sm:inline">Löschen</span>
                </button>
              </>
              }
            <button
                data-ev-id="ev_clear_selection_btn"
                onClick={clearSelection}
                className="p-2 text-text-muted hover:text-text hover:bg-muted rounded-lg transition-colors"
                title="Auswahl aufheben">

              <X className="w-4 h-4" />
            </button>
          </div>
            }

        {/* Content with Drop Zone */}
        <div
              data-ev-id="ev_dropzone_wrapper"
              className="relative"
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}>

          {/* Drop Zone Overlay */}
          {isDraggingOver &&
              <div
                data-ev-id="ev_dropzone_overlay"
                className="absolute inset-0 z-50 bg-primary/10 border-2 border-dashed border-primary rounded-xl flex flex-col items-center justify-center pointer-events-none">

              <Upload className="w-16 h-16 text-primary mb-4 animate-bounce" />
              <p data-ev-id="ev_d51a20fab7" className="text-primary font-semibold text-lg">Dateien hier ablegen</p>
              <p data-ev-id="ev_43e9828293" className="text-primary/70 text-sm mt-1">zum Hochladen in diesen Ordner</p>
            </div>
              }

        {/* Favorites View */}
        {showFavorites ?
              <div data-ev-id="ev_favorites_view" className="py-4">
            <div data-ev-id="ev_favorites_header" className="flex items-center gap-3 mb-6">
              <Star className="w-6 h-6 text-yellow-500 fill-yellow-500" />
              <div data-ev-id="ev_b0b5828acd">
                <h2 data-ev-id="ev_feb242277b" className="text-lg font-semibold text-text">Favoriten</h2>
                <p data-ev-id="ev_2d2817045e" className="text-text-muted text-sm">{favorites.length} markierte Elemente</p>
              </div>
            </div>
            
            {favorites.length === 0 ?
                <div data-ev-id="ev_favorites_empty" className="text-center py-16">
                <Star className="w-16 h-16 text-text-muted mx-auto mb-4 opacity-50" />
                <p data-ev-id="ev_5dd9f63235" className="text-text-muted">Keine Favoriten vorhanden</p>
                <p data-ev-id="ev_f584de96ba" className="text-text-muted text-sm mt-1">Markieren Sie Dateien und Ordner mit dem Stern</p>
              </div> :

                <div data-ev-id="ev_favorites_grid" className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
                {favorites.filter((f) => f.item_type === 'folder').map((fav) => {
                    const folder = allFolders.find((fo) => fo.id === fav.item_id);
                    if (!folder) return null;
                    return (
                      <div
                        key={folder.id}
                        data-ev-id="ev_fav_folder"
                        className="group relative bg-surface border border-border rounded-xl p-4 hover:shadow-lg transition-all cursor-pointer"
                        onDoubleClick={() => {setShowFavorites(false);navigateToFolderFromTree(folder.id, folder.name);}}>

                      <button data-ev-id="ev_23710ff17b"
                        onClick={(e) => {e.stopPropagation();toggleFavorite('folder', folder.id);}}
                        className="absolute top-2 right-2 p-1 rounded-lg hover:bg-muted transition-all">

                        <Star className="w-4 h-4 text-yellow-500 fill-yellow-500" />
                      </button>
                      <div data-ev-id="ev_ec86a0afcd" className="flex flex-col items-center gap-2">
                        <Folder className="w-12 h-12 text-primary/60" />
                        <p data-ev-id="ev_a2a1be0483" className="text-text text-sm font-medium truncate w-full text-center">{folder.name}</p>
                      </div>
                    </div>);

                  })}
                {favorites.filter((f) => f.item_type === 'file').map((fav) => {
                    const file = files.find((fi) => fi.id === fav.item_id);
                    if (!file) return null;
                    return (
                      <div
                        key={file.id}
                        data-ev-id="ev_fav_file"
                        className="group relative bg-surface border border-border rounded-xl p-4 hover:shadow-lg transition-all cursor-pointer"
                        onClick={() => {if (canPreview(file)) {setPreviewFile(file);updateLastAccessed(file.id);}}}>

                      <button data-ev-id="ev_d90c8dd3ef"
                        onClick={(e) => {e.stopPropagation();toggleFavorite('file', file.id);}}
                        className="absolute top-2 right-2 p-1 rounded-lg hover:bg-muted transition-all">

                        <Star className="w-4 h-4 text-yellow-500 fill-yellow-500" />
                      </button>
                      <div data-ev-id="ev_3b9cae309c" className="flex flex-col items-center gap-2">
                        <span data-ev-id="ev_a2e0915723" className="text-3xl">{getFileIcon(file.mime_type, file.name)}</span>
                        <p data-ev-id="ev_38d735c576" className="text-text text-sm font-medium truncate w-full text-center">{file.name}</p>
                        <p data-ev-id="ev_2a624ba3b1" className="text-text-muted text-xs">{formatFileSize(file.file_size)}</p>
                      </div>
                    </div>);

                  })}
              </div>
                }
          </div> :
              showRecent ?
              <div data-ev-id="ev_recent_view" className="py-4">
            <div data-ev-id="ev_recent_header" className="flex items-center gap-3 mb-6">
              <History className="w-6 h-6 text-primary" />
              <div data-ev-id="ev_9bdf3f8aca">
                <h2 data-ev-id="ev_f025d9c434" className="text-lg font-semibold text-text">Zuletzt verwendet</h2>
                <p data-ev-id="ev_9c7ddf2a67" className="text-text-muted text-sm">Kürzlich geöffnete Dateien</p>
              </div>
            </div>
            
            {recentFiles.length === 0 ?
                <div data-ev-id="ev_recent_empty" className="text-center py-16">
                <History className="w-16 h-16 text-text-muted mx-auto mb-4 opacity-50" />
                <p data-ev-id="ev_80a22ac536" className="text-text-muted">Keine kürzlich verwendeten Dateien</p>
              </div> :

                <div data-ev-id="ev_recent_grid" className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
                {recentFiles.map((file) =>
                  <div
                    key={file.id}
                    data-ev-id="ev_recent_file"
                    className="group relative bg-surface border border-border rounded-xl p-4 hover:shadow-lg transition-all cursor-pointer"
                    onClick={() => {if (canPreview(file)) {setPreviewFile(file);updateLastAccessed(file.id);}}}>

                    <div data-ev-id="ev_727f08433f" className="flex flex-col items-center gap-2">
                      <span data-ev-id="ev_619d4ce9b7" className="text-3xl">{getFileIcon(file.mime_type, file.name)}</span>
                      <p data-ev-id="ev_f74d3dd665" className="text-text text-sm font-medium truncate w-full text-center">{file.name}</p>
                      <p data-ev-id="ev_112dc330cc" className="text-text-muted text-xs">{formatDate(file.last_accessed_at || file.updated_at)}</p>
                    </div>
                  </div>
                  )}
              </div>
                }
          </div> :
              showTrash ?
              <div data-ev-id="ev_trash_view" className="py-4">
            <div data-ev-id="ev_trash_header" className="flex items-center justify-between mb-6">
              <div data-ev-id="ev_trash_title" className="flex items-center gap-3">
                <Trash2 className="w-6 h-6 text-destructive" />
                <div data-ev-id="ev_e6d0f049fe">
                  <h2 data-ev-id="ev_97f6e1160b" className="text-lg font-semibold text-text">Papierkorb</h2>
                  <p data-ev-id="ev_a908521324" className="text-text-muted text-sm">
                    {trashedFiles.length + trashedFolders.length} Elemente
                  </p>
                </div>
              </div>
              {(trashedFiles.length > 0 || trashedFolders.length > 0) &&
                  <button
                    data-ev-id="ev_empty_trash_btn"
                    onClick={handleEmptyTrash}
                    disabled={actionLoading === 'empty-trash'}
                    className="flex items-center gap-2 px-4 py-2 bg-destructive text-white rounded-lg hover:bg-destructive/90 transition-colors text-sm font-medium">

                  {actionLoading === 'empty-trash' ?
                    <Loader2 className="w-4 h-4 animate-spin" /> :

                    <Trash2 className="w-4 h-4" />
                    }
                  Papierkorb leeren
                </button>
                  }
            </div>
            
            {trashedFiles.length === 0 && trashedFolders.length === 0 ?
                <div data-ev-id="ev_trash_empty" className="text-center py-16">
                <Trash2 className="w-16 h-16 text-text-muted mx-auto mb-4 opacity-50" />
                <p data-ev-id="ev_f172d67b68" className="text-text-muted">Der Papierkorb ist leer</p>
              </div> :

                <div data-ev-id="ev_trash_grid" className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
                {trashedFolders.map((folder) =>
                  <div
                    key={folder.id}
                    data-ev-id="ev_trash_folder"
                    className="group relative bg-surface border border-border rounded-xl p-4 opacity-70">

                    <div data-ev-id="ev_b186e92d9b" className="flex flex-col items-center gap-2">
                      <Folder className="w-12 h-12 text-text-muted" />
                      <p data-ev-id="ev_d3a7e1f906" className="text-text text-sm font-medium truncate w-full text-center">{folder.name}</p>
                      <p data-ev-id="ev_ed25d10f6a" className="text-text-muted text-xs">Gelöscht: {formatDate(folder.deleted_at || '')}</p>
                    </div>
                    <div data-ev-id="ev_355a9b2c67" className="absolute inset-x-0 bottom-0 p-2 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button data-ev-id="ev_53460954ba"
                      onClick={() => handleRestore('folder', folder.id)}
                      disabled={actionLoading === `restore-${folder.id}`}
                      className="flex-1 flex items-center justify-center gap-1 px-2 py-1.5 bg-primary text-primary-foreground rounded text-xs font-medium hover:bg-primary/90">

                        {actionLoading === `restore-${folder.id}` ? <Loader2 className="w-3 h-3 animate-spin" /> : <ArrowLeft className="w-3 h-3" />}
                        Wiederherstellen
                      </button>
                      <button data-ev-id="ev_b3ea247686"
                      onClick={() => handlePermanentDelete('folder', folder.id)}
                      disabled={actionLoading === `perm-delete-${folder.id}`}
                      className="p-1.5 bg-destructive text-white rounded hover:bg-destructive/90"
                      title="Endgültig löschen">

                        {actionLoading === `perm-delete-${folder.id}` ? <Loader2 className="w-3 h-3 animate-spin" /> : <X className="w-3 h-3" />}
                      </button>
                    </div>
                  </div>
                  )}
                {trashedFiles.map((file) =>
                  <div
                    key={file.id}
                    data-ev-id="ev_trash_file"
                    className="group relative bg-surface border border-border rounded-xl p-4 opacity-70">

                    <div data-ev-id="ev_1874ac647e" className="flex flex-col items-center gap-2">
                      <span data-ev-id="ev_8d8e735e94" className="text-3xl">{getFileIcon(file.mime_type, file.name)}</span>
                      <p data-ev-id="ev_ae2cd16de4" className="text-text text-sm font-medium truncate w-full text-center">{file.name}</p>
                      <p data-ev-id="ev_b34f043073" className="text-text-muted text-xs">Gelöscht: {formatDate(file.deleted_at || '')}</p>
                    </div>
                    <div data-ev-id="ev_68ae90b44f" className="absolute inset-x-0 bottom-0 p-2 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button data-ev-id="ev_544a825a33"
                      onClick={() => handleRestore('file', file.id)}
                      disabled={actionLoading === `restore-${file.id}`}
                      className="flex-1 flex items-center justify-center gap-1 px-2 py-1.5 bg-primary text-primary-foreground rounded text-xs font-medium hover:bg-primary/90">

                        {actionLoading === `restore-${file.id}` ? <Loader2 className="w-3 h-3 animate-spin" /> : <ArrowLeft className="w-3 h-3" />}
                        Wiederherstellen
                      </button>
                      <button data-ev-id="ev_93be92a364"
                      onClick={() => handlePermanentDelete('file', file.id)}
                      disabled={actionLoading === `perm-delete-${file.id}`}
                      className="p-1.5 bg-destructive text-white rounded hover:bg-destructive/90"
                      title="Endgültig löschen">

                        {actionLoading === `perm-delete-${file.id}` ? <Loader2 className="w-3 h-3 animate-spin" /> : <X className="w-3 h-3" />}
                      </button>
                    </div>
                  </div>
                  )}
              </div>
                }
          </div> :
              loading ?
              <div data-ev-id="ev_22358f987a" className="flex items-center justify-center py-16">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
          </div> :
              filteredFolders.length === 0 && filteredFiles.length === 0 ?
              <div data-ev-id="ev_36e8924b60" className="text-center py-16">
            <Folder className="w-16 h-16 text-text-muted mx-auto mb-4 opacity-50" />
            <p data-ev-id="ev_3101fd6b81" className="text-text-muted">
              {showSharedWithMe ? 'Keine geteilten Dateien' : 'Dieser Ordner ist leer. Dateien hierher ziehen zum Hochladen.'}
            </p>
          </div> :
              viewMode === 'grid' ?
              <div data-ev-id="ev_e37494442d" className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
            {filteredFolders.map((folder) => {
                  const recency = isRecentlyModified(folder.updated_at);
                  const isDropTarget = dropTargetFolder === folder.id;
                  return (
                    <div data-ev-id="ev_fa9b856828"
                    key={folder.id}
                    draggable={!showSharedWithMe}
                    onDragStart={(e) => handleItemDragStart(e, 'folder', folder.id, folder.name)}
                    onDragEnd={handleItemDragEnd}
                    onDragOver={(e) => handleFolderDragOver(e, folder.id)}
                    onDragLeave={handleFolderDragLeave}
                    onDrop={(e) => handleFolderDrop(e, folder.id)}
                    className={`group relative bg-surface border rounded-xl p-4 hover:shadow-lg transition-all cursor-pointer ${
                    isDropTarget ?
                    'border-primary border-2 ring-4 ring-primary/30 scale-105' :
                    recency === 'today' ?
                    'border-primary/60 ring-2 ring-primary/20' :
                    recency === 'week' ?
                    'border-primary/30' :
                    'border-border hover:border-primary/50'} ${draggedItem?.id === folder.id ? 'opacity-50' : ''}`
                    }
                    onDoubleClick={() => navigateToFolder(folder.id, folder.name)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      setContextMenu({ x: e.clientX, y: e.clientY, item: { type: 'folder', id: folder.id, name: folder.name } });
                    }}>

                  {/* Selection Checkbox */}
                  <button
                        data-ev-id="ev_folder_select"
                        onClick={(e) => {e.stopPropagation();toggleItemSelection(`folder-${folder.id}`);setSelectionMode(true);}}
                        className={`absolute top-2 left-2 p-1 rounded-lg transition-all z-10 ${
                        selectedItems.has(`folder-${folder.id}`) ?
                        'bg-primary text-primary-foreground' :
                        'bg-muted/80 text-text-muted opacity-0 group-hover:opacity-100 hover:bg-muted'}`}>
                    {selectedItems.has(`folder-${folder.id}`) ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4" />}
                  </button>
                  {recency === 'today' && !selectedItems.has(`folder-${folder.id}`) &&
                      <span data-ev-id="ev_dba7490257" className="absolute top-2 left-8 flex items-center gap-1 px-2 py-0.5 bg-primary text-primary-foreground text-xs font-medium rounded-full">
                      <Sparkles className="w-3 h-3" /> Neu
                    </span>
                      }
                  {recency === 'week' && !selectedItems.has(`folder-${folder.id}`) &&
                      <span data-ev-id="ev_a3b35531c8" className="absolute top-2 left-8 px-2 py-0.5 bg-primary/20 text-primary text-xs font-medium rounded-full">
                      Aktuell
                    </span>
                      }
                  <div data-ev-id="ev_994214625b" className="flex flex-col items-center gap-2 mt-2">
                    <Folder className={`w-12 h-12 ${recency === 'today' ? 'text-primary' : recency === 'week' ? 'text-primary/80' : 'text-primary/60'}`} />
                    <div data-ev-id="ev_fac76eddc5" className="text-center w-full">
                      <p data-ev-id="ev_08229f0471" className="text-text text-sm font-medium truncate">{folder.name}</p>
                      <p data-ev-id="ev_c1edabf69a" className="text-text-muted text-xs mt-1">{formatDate(folder.updated_at)}</p>
                    </div>
                  </div>
                  <button data-ev-id="ev_ac8d9b71f8"
                      onClick={(e) => {
                        e.stopPropagation();
                        setContextMenu({ x: e.clientX, y: e.clientY, item: { type: 'folder', id: folder.id, name: folder.name } });
                      }}
                      className="absolute top-2 right-2 p-1 rounded-lg opacity-0 group-hover:opacity-100 hover:bg-muted transition-all">

                    <MoreVertical className="w-4 h-4 text-text-muted" />
                  </button>
                </div>);

                })}
            {filteredFiles.map((file) => {
                  const recency = isRecentlyModified(file.updated_at);
                  const previewable = canPreview(file);
                  const previewType = getPreviewType(file);
                  const isImage = previewType === 'image';
                  const isAudio = previewType === 'audio';
                  const isVideo = previewType === 'video';
                  const isPdf = previewType === 'pdf';
                  const isInlinePlaying = inlinePlayingId === file.id;

                  return (
                    <div data-ev-id="ev_1cba90b828"
                    key={file.id}
                    draggable={!showSharedWithMe}
                    onDragStart={(e) => handleItemDragStart(e, 'file', file.id, file.name)}
                    onDragEnd={handleItemDragEnd}
                    className={`group relative bg-surface border rounded-xl overflow-hidden hover:shadow-lg transition-all ${
                    recency === 'today' ?
                    'border-primary/60 ring-2 ring-primary/20' :
                    recency === 'week' ?
                    'border-primary/30' :
                    'border-border hover:border-primary/50'} ${draggedItem?.id === file.id ? 'opacity-50' : ''}`
                    }
                    onContextMenu={(e) => {
                      e.preventDefault();
                      setContextMenu({ x: e.clientX, y: e.clientY, item: { type: 'file', id: file.id, name: file.name } });
                    }}>

                  {/* Selection Checkbox */}
                  <button
                        data-ev-id="ev_file_select"
                        onClick={(e) => {e.stopPropagation();toggleItemSelection(`file-${file.id}`);setSelectionMode(true);}}
                        className={`absolute top-2 left-2 p-1 rounded-lg transition-all z-20 ${
                        selectedItems.has(`file-${file.id}`) ?
                        'bg-primary text-primary-foreground' :
                        'bg-muted/80 text-text-muted opacity-0 group-hover:opacity-100 hover:bg-muted'}`}>
                    {selectedItems.has(`file-${file.id}`) ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4" />}
                  </button>

                  {/* Recency Badge */}
                  {recency === 'today' && !selectedItems.has(`file-${file.id}`) &&
                      <span data-ev-id="ev_e5381701e9" className="absolute top-2 left-10 z-10 flex items-center gap-1 px-2 py-0.5 bg-primary text-primary-foreground text-xs font-medium rounded-full">
                      <Sparkles className="w-3 h-3" /> Neu
                    </span>
                      }
                  {recency === 'week' && !selectedItems.has(`file-${file.id}`) &&
                      <span data-ev-id="ev_516248c81b" className="absolute top-2 left-10 z-10 px-2 py-0.5 bg-primary/20 text-primary text-xs font-medium rounded-full">
                      Aktuell
                    </span>
                      }

                  {/* Media Preview Area */}
                  <div data-ev-id="ev_c322198670"
                      className={`relative aspect-square flex items-center justify-center cursor-pointer overflow-hidden ${
                      isImage ? 'bg-black' : 'bg-gradient-to-br from-muted/50 to-muted/30'}`
                      }
                      onClick={(e) => {
                        e.stopPropagation();
                        if (isAudio || isVideo) {
                          setInlinePlayingId(isInlinePlaying ? null : file.id);
                        } else if (previewable) {
                          setPreviewFile(file);
                        } else {
                          handleDownload(file);
                        }
                      }}>

                    {/* Image Thumbnail with enhanced styling */}
                    {isImage && file.url ?
                        <>
                        <img data-ev-id="ev_c3f27c9908"
                          src={file.url}
                          alt={file.name}
                          className="w-full h-full object-cover transition-all duration-300 group-hover:scale-105 group-hover:brightness-110" />

                        {/* Gradient overlay for depth */}
                        <div data-ev-id="ev_bf1711bbf3" className="absolute inset-0 bg-gradient-to-t from-black/30 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                        {/* Subtle vignette effect */}
                        <div data-ev-id="ev_e4d0eb7b71" className="absolute inset-0 shadow-[inset_0_0_30px_rgba(0,0,0,0.3)] pointer-events-none" />
                        {/* Corner accent */}
                        <div data-ev-id="ev_1e64f01106" className="absolute top-0 left-0 w-8 h-8 border-t-2 border-l-2 border-white/30 rounded-tl-lg opacity-0 group-hover:opacity-100 transition-opacity" />
                        <div data-ev-id="ev_edaaa0a882" className="absolute bottom-0 right-0 w-8 h-8 border-b-2 border-r-2 border-white/30 rounded-br-lg opacity-0 group-hover:opacity-100 transition-opacity" />
                      </> :


                        isPdf ? (
                        /* PDF Preview Card */
                        <div data-ev-id="ev_5551ba19f0" className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-red-500/10 to-red-600/5 p-4">
                        <div data-ev-id="ev_5df4c20b60" className="w-16 h-20 bg-white rounded-lg shadow-md flex flex-col items-center justify-center border border-red-200">
                          <span data-ev-id="ev_81577dacf6" className="text-red-600 text-xs font-bold">PDF</span>
                          <div data-ev-id="ev_2350cabef5" className="mt-1 w-10 h-0.5 bg-red-200 rounded"></div>
                          <div data-ev-id="ev_c055555149" className="mt-1 w-8 h-0.5 bg-red-200 rounded"></div>
                          <div data-ev-id="ev_128b76015a" className="mt-1 w-10 h-0.5 bg-red-200 rounded"></div>
                        </div>
                      </div>) :
                        isAudio ? (
                        /* Audio Preview with Waveform Style */
                        <div data-ev-id="ev_e482995819" className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-violet-500/10 to-purple-600/5 p-4">
                        {isInlinePlaying && file.url ?
                          <div data-ev-id="ev_f9404f44c1" className="w-full h-full flex flex-col items-center justify-center gap-3">
                            <div data-ev-id="ev_58a8f16b4a" className="flex items-center gap-1">
                              {[...Array(5)].map((_, i) =>
                              <div data-ev-id="ev_51c55a85a3"
                              key={i}
                              className="w-1.5 bg-primary rounded-full animate-pulse"
                              style={{
                                height: `${20 + Math.random() * 30}px`,
                                animationDelay: `${i * 0.1}s`
                              }} />

                              )}
                            </div>
                            <audio data-ev-id="ev_8a832c5a72"
                            src={file.url}
                            autoPlay
                            controls
                            className="w-full max-w-[90%]"
                            onEnded={() => setInlinePlayingId(null)} />

                          </div> :

                          <>
                            <div data-ev-id="ev_5845f9034d" className="w-16 h-16 bg-primary/20 rounded-full flex items-center justify-center mb-2">
                              <Volume2 className="w-8 h-8 text-primary" />
                            </div>
                            <div data-ev-id="ev_eafad2c794" className="flex items-end gap-0.5 h-8">
                              {[3, 5, 4, 7, 5, 8, 4, 6, 3].map((h, i) =>
                              <div data-ev-id="ev_789f530657" key={i} className="w-1 bg-primary/40 rounded-full" style={{ height: `${h * 3}px` }} />
                              )}
                            </div>
                          </>
                          }
                      </div>) :
                        isVideo ? (
                        /* Video Preview */
                        <div data-ev-id="ev_1446665566" className="w-full h-full flex items-center justify-center bg-gradient-to-br from-blue-500/10 to-cyan-600/5">
                        {isInlinePlaying && file.url ?
                          <video data-ev-id="ev_bedb1936a4"
                          src={file.url}
                          autoPlay
                          controls
                          className="w-full h-full object-contain"
                          onEnded={() => setInlinePlayingId(null)} /> :


                          <div data-ev-id="ev_fa6dcab016" className="w-16 h-16 bg-blue-500/20 rounded-xl flex items-center justify-center">
                            <Video className="w-8 h-8 text-blue-500" />
                          </div>
                          }
                      </div>) : (

                        /* Default file icon */
                        <span data-ev-id="ev_3640e3794c" className="text-5xl">{getFileIcon(file.mime_type, file.name)}</span>)
                        }
                    
                    {/* Hover Overlay - different for each type */}
                    {!isInlinePlaying && !isImage &&
                        <div data-ev-id="ev_23dc41e9a6" className="absolute inset-0 bg-black/0 group-hover:bg-black/40 flex items-center justify-center transition-all">
                        <div data-ev-id="ev_36e705aa6e" className={`transform scale-0 group-hover:scale-100 transition-transform duration-200 ${isAudio || isVideo ? 'w-14 h-14' : 'w-12 h-12'} rounded-full bg-primary text-primary-foreground flex items-center justify-center shadow-lg`}>
                          {isAudio ?
                            <Play className="w-7 h-7 ml-0.5" /> :
                            isVideo ?
                            <Play className="w-7 h-7 ml-0.5" /> :
                            isPdf ?
                            <FileText className="w-5 h-5" /> :
                            previewable ?
                            <Eye className="w-5 h-5" /> :

                            <Download className="w-5 h-5" />
                            }
                        </div>
                      </div>
                        }

                    {/* Image-specific elegant hover overlay */}
                    {isImage && !isInlinePlaying &&
                        <div data-ev-id="ev_bd4a73116c" className="absolute inset-0 flex items-center justify-center">
                        <div data-ev-id="ev_7f94d3fc0b" className="transform scale-0 group-hover:scale-100 transition-all duration-300 w-14 h-14 rounded-full bg-white/90 backdrop-blur-sm text-gray-800 flex items-center justify-center shadow-xl border border-white/50">
                          <Eye className="w-6 h-6" />
                        </div>
                      </div>
                        }

                    {/* Inline Playing Controls */}
                    {isInlinePlaying && (isAudio || isVideo) &&
                        <>
                        <button data-ev-id="ev_86affa181c"
                          onClick={(e) => {e.stopPropagation();setInlinePlayingId(null);}}
                          className="absolute top-2 right-2 z-10 p-1.5 rounded-full bg-black/50 hover:bg-black/70 transition-colors"
                          title="Stoppen">

                          <Pause className="w-4 h-4 text-white" />
                        </button>
                        <button data-ev-id="ev_c6bc3ea369"
                          onClick={(e) => {e.stopPropagation();setPreviewFile(file);setInlinePlayingId(null);}}
                          className="absolute bottom-2 right-2 z-10 p-1.5 rounded-full bg-black/50 hover:bg-black/70 transition-colors"
                          title="Vollbild">

                          <Maximize2 className="w-4 h-4 text-white" />
                        </button>
                      </>
                        }
                  </div>

                  {/* File Info */}
                  <div data-ev-id="ev_11621d96a6" className="p-3">
                    <p data-ev-id="ev_1cc1dfe4e4" className="text-text text-sm font-medium truncate" title={file.name}>{file.name}</p>
                    <div data-ev-id="ev_0b65485543" className="flex items-center justify-between mt-1">
                      <span data-ev-id="ev_d0f1caf138" className="text-text-muted text-xs">{formatFileSize(file.file_size)}</span>
                      <span data-ev-id="ev_98984e81b7" className="text-text-muted text-xs">{formatDate(file.updated_at)}</span>
                    </div>
                  </div>

                  {/* Context Menu Button */}
                  <button data-ev-id="ev_f8fded1e2f"
                      onClick={(e) => {
                        e.stopPropagation();
                        setContextMenu({ x: e.clientX, y: e.clientY, item: { type: 'file', id: file.id, name: file.name } });
                      }}
                      className="absolute top-2 right-2 z-10 p-1.5 rounded-lg bg-black/20 opacity-0 group-hover:opacity-100 hover:bg-black/40 transition-all">

                    <MoreVertical className="w-4 h-4 text-white" />
                  </button>
                </div>);

                })}
          </div> :

              <div data-ev-id="ev_1558372b1a" className="bg-surface border border-border rounded-xl overflow-hidden">
            <table data-ev-id="ev_f7a338cae7" className="w-full">
              <thead data-ev-id="ev_f7e7202475" className="bg-muted/50">
                <tr data-ev-id="ev_ae16b7855a">
                  <th data-ev-id="ev_d149effbd1" className="text-left px-4 py-3 text-text-muted text-sm font-medium">Name</th>
                  <th data-ev-id="ev_b5be1909eb" className="text-left px-4 py-3 text-text-muted text-sm font-medium hidden sm:table-cell">Größe</th>
                  <th data-ev-id="ev_144f60123d" className="text-left px-4 py-3 text-text-muted text-sm font-medium hidden md:table-cell">Geändert</th>
                  <th data-ev-id="ev_5c943ab027" className="w-12"></th>
                </tr>
              </thead>
              <tbody data-ev-id="ev_5387a99878" className="divide-y divide-border">
                {filteredFolders.map((folder) => {
                      const recency = isRecentlyModified(folder.updated_at);
                      return (
                        <tr data-ev-id="ev_cd13558690"
                        key={folder.id}
                        draggable={!showSharedWithMe}
                        onDragStart={(e) => handleItemDragStart(e, 'folder', folder.id, folder.name)}
                        onDragEnd={handleItemDragEnd}
                        onDragOver={(e) => handleFolderDragOver(e, folder.id)}
                        onDragLeave={handleFolderDragLeave}
                        onDrop={(e) => handleFolderDrop(e, folder.id)}
                        className={`cursor-pointer ${dropTargetFolder === folder.id ? 'bg-primary/15 outline outline-2 outline-primary' : selectedItems.has(`folder-${folder.id}`) ? 'bg-primary/10' : recency === 'today' ? 'bg-primary/5' : recency === 'week' ? 'bg-primary/[0.02]' : 'hover:bg-muted/30'}`}
                        onDoubleClick={() => navigateToFolder(folder.id, folder.name)}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          setContextMenu({ x: e.clientX, y: e.clientY, item: { type: 'folder', id: folder.id, name: folder.name } });
                        }}>

                      <td data-ev-id="ev_7ad5818af9" className="px-4 py-3">
                        <div data-ev-id="ev_4800da16d0" className="flex items-center gap-3">
                          <button
                                onClick={(e) => {e.stopPropagation();toggleItemSelection(`folder-${folder.id}`);setSelectionMode(true);}}
                                className="shrink-0 text-text-muted hover:text-primary"
                                title="Auswählen">
                            {selectedItems.has(`folder-${folder.id}`) ? <CheckSquare className="w-4 h-4 text-primary" /> : <Square className="w-4 h-4" />}
                          </button>
                          <Folder className={`w-5 h-5 shrink-0 ${recency === 'today' ? 'text-primary' : 'text-primary/70'}`} />
                          <span data-ev-id="ev_56400847a5" className="text-text font-medium truncate">{folder.name}</span>
                          {recency === 'today' &&
                              <span data-ev-id="ev_4add0b0939" className="flex items-center gap-1 px-2 py-0.5 bg-primary text-primary-foreground text-xs font-medium rounded-full shrink-0">
                              <Sparkles className="w-3 h-3" /> Neu
                            </span>
                              }
                          {recency === 'week' &&
                              <span data-ev-id="ev_e77b0e1430" className="px-2 py-0.5 bg-primary/20 text-primary text-xs font-medium rounded-full shrink-0">
                              Aktuell
                            </span>
                              }
                        </div>
                      </td>
                      <td data-ev-id="ev_bf094e00cf" className="px-4 py-3 text-text-muted text-sm hidden sm:table-cell">—</td>
                      <td data-ev-id="ev_e2d9bb5694" className="px-4 py-3 text-text-muted text-sm hidden md:table-cell">
                        {formatDate(folder.updated_at)}
                      </td>
                      <td data-ev-id="ev_f99152c602" className="px-4 py-3">
                        <button data-ev-id="ev_60650d4b75"
                            onClick={(e) => {
                              e.stopPropagation();
                              setContextMenu({ x: e.clientX, y: e.clientY, item: { type: 'folder', id: folder.id, name: folder.name } });
                            }}
                            className="p-1 rounded-lg hover:bg-muted transition-all">

                          <MoreVertical className="w-4 h-4 text-text-muted" />
                        </button>
                      </td>
                    </tr>);

                    })}
                {filteredFiles.map((file) => {
                      const recency = isRecentlyModified(file.updated_at);
                      const previewable = canPreview(file);
                      return (
                        <tr data-ev-id="ev_2e70a72007"
                        key={file.id}
                        draggable={!showSharedWithMe}
                        onDragStart={(e) => handleItemDragStart(e, 'file', file.id, file.name)}
                        onDragEnd={handleItemDragEnd}
                        className={`cursor-pointer ${selectedItems.has(`file-${file.id}`) ? 'bg-primary/10' : recency === 'today' ? 'bg-primary/5' : recency === 'week' ? 'bg-primary/[0.02]' : 'hover:bg-muted/30'}`}
                        onDoubleClick={() => previewable ? setPreviewFile(file) : handleDownload(file)}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          setContextMenu({ x: e.clientX, y: e.clientY, item: { type: 'file', id: file.id, name: file.name } });
                        }}>

                      <td data-ev-id="ev_2cd294cc36" className="px-4 py-3">
                        <div data-ev-id="ev_06282cd534" className="flex items-center gap-3">
                          <button
                                onClick={(e) => {e.stopPropagation();toggleItemSelection(`file-${file.id}`);setSelectionMode(true);}}
                                className="shrink-0 text-text-muted hover:text-primary"
                                title="Auswählen">
                            {selectedItems.has(`file-${file.id}`) ? <CheckSquare className="w-4 h-4 text-primary" /> : <Square className="w-4 h-4" />}
                          </button>
                          <span data-ev-id="ev_c1db17fdcd" className="text-xl shrink-0">{getFileIcon(file.mime_type, file.name)}</span>
                          <span data-ev-id="ev_eebe80c6cd" className="text-text truncate">{file.name}</span>
                          {previewable &&
                              <button data-ev-id="ev_b5297175a8"
                              onClick={(e) => {e.stopPropagation();setPreviewFile(file);}}
                              className="p-1 bg-primary/10 text-primary rounded hover:bg-primary/20 transition-colors shrink-0"
                              title="Vorschau">

                              <Play className="w-3 h-3" />
                            </button>
                              }
                          {recency === 'today' &&
                              <span data-ev-id="ev_e35056be0f" className="flex items-center gap-1 px-2 py-0.5 bg-primary text-primary-foreground text-xs font-medium rounded-full shrink-0">
                              <Sparkles className="w-3 h-3" /> Neu
                            </span>
                              }
                          {recency === 'week' &&
                              <span data-ev-id="ev_d920e0320c" className="px-2 py-0.5 bg-primary/20 text-primary text-xs font-medium rounded-full shrink-0">
                              Aktuell
                            </span>
                              }
                        </div>
                      </td>
                      <td data-ev-id="ev_10b9f09e5c" className="px-4 py-3 text-text-muted text-sm hidden sm:table-cell">{formatFileSize(file.file_size)}</td>
                      <td data-ev-id="ev_9402f68d94" className="px-4 py-3 text-text-muted text-sm hidden md:table-cell">
                        {formatDate(file.updated_at)}
                      </td>
                      <td data-ev-id="ev_0bb0f7ed09" className="px-4 py-3">
                        <button data-ev-id="ev_c46afee234"
                            onClick={(e) => {
                              e.stopPropagation();
                              setContextMenu({ x: e.clientX, y: e.clientY, item: { type: 'file', id: file.id, name: file.name } });
                            }}
                            className="p-1 rounded-lg hover:bg-muted transition-all">

                          <MoreVertical className="w-4 h-4 text-text-muted" />
                        </button>
                      </td>
                    </tr>);

                    })}
              </tbody>
            </table>
          </div>
              }
          </div>{/* End Drop Zone Wrapper */}
          </div>{/* End Main Content Area */}
        </div>{/* End Main Layout with Sidebar */}
      </main>

      {/* Context Menu */}
      {contextMenu && (() => {
        const item = contextMenu.item;
        const file = item.type === 'file' ? files.find((f) => f.id === item.id) : undefined;
        const own = !showSharedWithMe;
        const targets = itemsFor(item);
        const multi = targets.length > 1;
        // Menü im sichtbaren Bereich halten
        const left = Math.min(contextMenu.x, window.innerWidth - 230);
        const top = Math.min(contextMenu.y, window.innerHeight - (own ? 400 : 140));
        const close = () => setContextMenu(null);
        const entry = 'w-full px-4 py-2 text-left text-sm text-text hover:bg-muted flex items-center gap-3';

        return (
          <>
          <div data-ev-id="ev_f0b9758eec" className="fixed inset-0 z-40" onClick={close} onContextMenu={(e) => {e.preventDefault();close();}} />
          <div data-ev-id="ev_c6cc9b6266"
            className="fixed z-50 bg-surface border border-border rounded-xl shadow-xl py-2 min-w-52"
            style={{ left: Math.max(8, left), top: Math.max(8, top) }}>

            {multi &&
              <p className="px-4 pb-2 mb-1 text-xs text-text-muted border-b border-border">{targets.length} Elemente ausgewählt</p>
              }

            {!multi && item.type === 'folder' &&
              <button className={entry} onClick={() => {close();navigateToFolder(item.id, item.name);}}>
                <FolderOpen className="w-4 h-4" />
                Öffnen
              </button>
              }
            {!multi && file && canPreview(file) &&
              <button className={entry} onClick={() => {close();setPreviewFile(file);updateLastAccessed(file.id);}}>
                <Eye className="w-4 h-4" />
                Vorschau
              </button>
              }
            {!multi && file &&
              <button data-ev-id="ev_6557392aaa" className={entry} onClick={() => {close();handleDownload(file);}}>
                <Download className="w-4 h-4" />
                Herunterladen
              </button>
              }
            {(multi || own && item.type === 'folder') &&
              <button
                className={entry}
                disabled={zipDownloading}
                onClick={() => {
                  close();
                  downloadZip(targets, `${multi ? 'filebox-download' : item.name}.zip`);
                }}>

                <FileArchive className="w-4 h-4" />
                Als ZIP herunterladen
              </button>
              }

            {own &&
              <>
                <div className="my-1 border-t border-border" />
                {!multi &&
                <button className={entry} onClick={() => {close();setRenameTarget(item);}}>
                    <Pencil className="w-4 h-4" />
                    Umbenennen
                    <span className="ml-auto text-xs text-text-muted">F2</span>
                  </button>
                }
                <button className={entry} onClick={() => {close();setPickerState({ mode: 'move', items: targets });}}>
                  <FolderInput className="w-4 h-4" />
                  Verschieben nach …
                </button>
                <button className={entry} onClick={() => {close();setPickerState({ mode: 'copy', items: targets });}}>
                  <Copy className="w-4 h-4" />
                  Kopieren nach …
                </button>
                {!multi &&
                <button className={entry} onClick={() => {close();toggleFavorite(item.type, item.id);}}>
                    <Star className={`w-4 h-4 ${isFavorite(item.type, item.id) ? 'text-yellow-500 fill-yellow-500' : ''}`} />
                    {isFavorite(item.type, item.id) ? 'Aus Favoriten entfernen' : 'Zu Favoriten'}
                  </button>
                }
                {!multi &&
                <button data-ev-id="ev_6395d48b2a" className={entry} onClick={() => openShareDialog(item.type, item.id, item.name)}>
                    <Share2 className="w-4 h-4" />
                    Teilen
                  </button>
                }
                <div className="my-1 border-t border-border" />
                <button data-ev-id="ev_a7313ce0d0"
                onClick={() => {
                  if (multi) {close();handleBulkDelete();} else
                  handleDelete(item.type, item.id);
                }}
                disabled={actionLoading === `delete-${item.id}`}
                className="w-full px-4 py-2 text-left text-sm text-destructive hover:bg-destructive/10 flex items-center gap-3">

                  {actionLoading === `delete-${item.id}` ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                  In den Papierkorb
                  <span className="ml-auto text-xs opacity-70">Entf</span>
                </button>
              </>
              }
          </div>
        </>);

      })()}

      {/* Umbenennen */}
      {renameTarget &&
      <RenameDialog
        item={renameTarget}
        onClose={() => setRenameTarget(null)}
        onRename={(newName) => handleRename(renameTarget, newName)} />
      }

      {/* Verschieben / Kopieren */}
      {pickerState &&
      <FolderPickerDialog
        mode={pickerState.mode}
        items={pickerState.items}
        folders={allFolders}
        currentFolderId={currentFolder}
        onClose={() => setPickerState(null)}
        onConfirm={async (target) => {
          const { mode, items } = pickerState;
          setPickerState(null);
          if (mode === 'move') await performMove(items, target);else
          await performCopy(items, target);
        }} />
      }

      {/* New Folder Dialog */}
      {showNewFolderDialog &&
      <div data-ev-id="ev_4f4bc27d15" className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div data-ev-id="ev_6565c2d3a7" className="bg-surface border border-border rounded-2xl p-6 w-full max-w-md">
            <h3 data-ev-id="ev_7f590a772e" className="text-lg font-semibold text-text mb-4">Neuer Ordner</h3>
            <input data-ev-id="ev_7e8fba818e"
          type="text"
          value={newFolderName}
          onChange={(e) => setNewFolderName(e.target.value)}
          placeholder="Ordnername"
          className="w-full px-4 py-3 bg-input border border-border rounded-lg text-text mb-4 focus:outline-none focus:ring-2 focus:ring-primary/50"
          autoFocus />

            <div data-ev-id="ev_12321a25bc" className="flex justify-end gap-3">
              <button data-ev-id="ev_cf37b73561"
            onClick={() => setShowNewFolderDialog(false)}
            className="px-4 py-2 text-text-muted hover:text-text transition-colors">

                Abbrechen
              </button>
              <button data-ev-id="ev_da4510a482"
            onClick={handleCreateFolder}
            disabled={!newFolderName.trim() || actionLoading === 'create-folder'}
            className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary-muted transition-colors disabled:opacity-50">

                {actionLoading === 'create-folder' ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Erstellen'}
              </button>
            </div>
          </div>
        </div>
      }

      {/* Share Dialog */}
      {showShareDialog && shareItem &&
      <div data-ev-id="ev_ef9fe3db86" className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div data-ev-id="ev_d5ac4ad49f" className="bg-surface border border-border rounded-2xl p-6 w-full max-w-lg max-h-[80vh] overflow-y-auto">
            <div data-ev-id="ev_20bf473381" className="flex items-center justify-between mb-6">
              <h3 data-ev-id="ev_1ff635ed12" className="text-lg font-semibold text-text flex items-center gap-2">
                <Share2 className="w-5 h-5 text-primary" />
                "{shareItem.name}" teilen
              </h3>
              <button data-ev-id="ev_53d145a038" onClick={() => setShowShareDialog(false)} className="p-1 hover:bg-muted rounded-lg">
                <X className="w-5 h-5 text-text-muted" />
              </button>
            </div>

            {/* Add new share */}
            <div data-ev-id="ev_d27a36ba0d" className="mb-6">
              <label data-ev-id="ev_8ef7274097" className="block text-sm font-medium text-text mb-2">E-Mail des Empfängers</label>
              <input data-ev-id="ev_c939675d28"
            type="email"
            value={shareEmail}
            onChange={(e) => setShareEmail(e.target.value)}
            placeholder="beispiel@email.de"
            className="w-full px-4 py-3 bg-input border border-border rounded-lg text-text mb-3 focus:outline-none focus:ring-2 focus:ring-primary/50" />


              <label data-ev-id="ev_044268984a" className="block text-sm font-medium text-text mb-2">Berechtigung</label>
              <div data-ev-id="ev_1ab23ce3a6" className="flex flex-wrap gap-2 mb-3">
                {[
              { value: 'read', label: 'Lesen', icon: Eye },
              { value: 'write', label: 'Bearbeiten', icon: Pencil },
              { value: 'admin', label: 'Verwalten', icon: Shield }].
              map(({ value, label, icon: Icon }) =>
              <button data-ev-id="ev_8827faef1d"
              key={value}
              onClick={() => setSharePermission(value as 'read' | 'write' | 'admin')}
              className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm transition-colors ${
              sharePermission === value ?
              'bg-primary text-primary-foreground' :
              'bg-muted text-text hover:bg-muted/80'}`
              }>

                    <Icon className="w-4 h-4" />
                    {label}
                  </button>
              )}
              </div>

              <label data-ev-id="ev_4bbd4dc63c" className="flex items-center gap-2 text-sm text-text cursor-pointer mb-4">
                <input data-ev-id="ev_487ae86d40"
              type="checkbox"
              checked={shareCanReshare}
              onChange={(e) => setShareCanReshare(e.target.checked)}
              className="rounded border-border" />

                Weitergabe erlauben
              </label>

              <button data-ev-id="ev_9f606822d6"
            onClick={handleShare}
            disabled={!shareEmail.trim() || actionLoading === 'share'}
            className="w-full px-4 py-3 bg-primary text-primary-foreground rounded-lg hover:bg-primary-muted transition-colors disabled:opacity-50 flex items-center justify-center gap-2">

                {actionLoading === 'share' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Share2 className="w-4 h-4" />}
                Teilen
              </button>
            </div>

            {/* Existing shares */}
            {existingShares.length > 0 &&
          <div data-ev-id="ev_dfa19ce08f">
                <h4 data-ev-id="ev_bda41e07ab" className="text-sm font-medium text-text mb-3">Bereits geteilt mit</h4>
                <div data-ev-id="ev_8d384a8d44" className="flex flex-col gap-2">
                  {existingShares.map((share) =>
              <div data-ev-id="ev_c736c45f4e" key={share.id} className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                      <div data-ev-id="ev_6aa9e32eb5">
                        <p data-ev-id="ev_25cf1ab40f" className="text-text text-sm font-medium">{share.shared_with_email}</p>
                        <p data-ev-id="ev_e2eb2a164a" className="text-text-muted text-xs capitalize">
                          {share.permission === 'read' ? 'Lesen' : share.permission === 'write' ? 'Bearbeiten' : 'Verwalten'}
                          {share.can_reshare && ' • Kann weitergeben'}
                        </p>
                      </div>
                      <button data-ev-id="ev_4ca536c35d"
                onClick={() => handleRemoveShare(share.id)}
                disabled={actionLoading === `remove-share-${share.id}`}
                className="p-2 text-destructive hover:bg-destructive/10 rounded-lg transition-colors">

                        {actionLoading === `remove-share-${share.id}` ?
                  <Loader2 className="w-4 h-4 animate-spin" /> :

                  <Trash2 className="w-4 h-4" />
                  }
                      </button>
                    </div>
              )}
                </div>
              </div>
          }
          </div>
        </div>
      }

      {/* Preview Modal */}
      {previewFile &&
      <div data-ev-id="ev_b756703811" className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80" onClick={() => setPreviewFile(null)}>
          <div data-ev-id="ev_2babb2b3f1" className="relative w-full max-w-4xl max-h-[90vh] bg-surface rounded-xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div data-ev-id="ev_b488e4db09" className="flex items-center justify-between p-4 border-b border-border">
              <div data-ev-id="ev_f20b68baa3" className="flex items-center gap-3">
                <span data-ev-id="ev_98d9272603" className="text-2xl">{getFileIcon(previewFile.mime_type, previewFile.name)}</span>
                <div data-ev-id="ev_91ba194985">
                  <h3 data-ev-id="ev_4b03e6fcf3" className="font-medium text-text">{previewFile.name}</h3>
                  <p data-ev-id="ev_06146de246" className="text-text-muted text-sm">{formatFileSize(previewFile.file_size)}</p>
                </div>
              </div>
              <div data-ev-id="ev_53cf278e61" className="flex items-center gap-2">
                <button data-ev-id="ev_591034d0f0"
              onClick={() => handleDownload(previewFile)}
              className="p-2 hover:bg-muted rounded-lg transition-colors"
              title="Herunterladen">

                  <Download className="w-5 h-5 text-text" />
                </button>
                <button data-ev-id="ev_7cd1ed0058"
              onClick={() => setPreviewFile(null)}
              className="p-2 hover:bg-muted rounded-lg transition-colors">

                  <X className="w-5 h-5 text-text" />
                </button>
              </div>
            </div>
            <div data-ev-id="ev_d0e84a7d24" className="p-4 flex flex-col items-center justify-center bg-black/20 min-h-[300px] max-h-[70vh] overflow-auto">
              {getPreviewType(previewFile) === 'image' && previewFile.url &&
            <div data-ev-id="ev_image_container" className="w-full flex flex-col gap-4 items-center">
                  <img
                data-ev-id="ev_91275ef270"
                src={previewFile.url}
                alt={previewFile.name}
                className="max-w-full max-h-[55vh] object-contain rounded-lg" />

                </div>
            }
              {getPreviewType(previewFile) === 'audio' && previewFile.url &&
            <div data-ev-id="ev_audio_container" className="w-full flex flex-col gap-4 items-center">
                  <div data-ev-id="ev_423f317fb6" className="w-full max-w-md p-6 bg-surface rounded-xl">
                    <div data-ev-id="ev_83be6e6883" className="flex flex-col items-center gap-4">
                      <div data-ev-id="ev_0c85ebe093" className="w-24 h-24 bg-primary/10 rounded-full flex items-center justify-center">
                        <Music className="w-12 h-12 text-primary" />
                      </div>
                      <p data-ev-id="ev_8e9123f141" className="text-text font-medium text-center">{previewFile.name}</p>
                      <audio
                    data-ev-id="ev_b646945ec2"
                    controls
                    autoPlay
                    className="w-full"
                    src={previewFile.url}>

                        Ihr Browser unterstützt keine Audio-Wiedergabe.
                      </audio>
                    </div>
                  </div>
                </div>
            }
              {getPreviewType(previewFile) === 'video' && previewFile.url &&
            <div data-ev-id="ev_video_container" className="w-full flex flex-col gap-4 items-center">
                  <video
                data-ev-id="ev_9990392885"
                controls
                autoPlay
                className="max-w-full max-h-[55vh] rounded-lg"
                src={previewFile.url}>

                    Ihr Browser unterstützt keine Video-Wiedergabe.
                  </video>
                </div>
            }
              {getPreviewType(previewFile) === 'pdf' && previewFile.url &&
            <div data-ev-id="ev_pdf_container" className="w-full flex flex-col gap-4">
                  <div data-ev-id="ev_pdf_viewer" className="w-full h-[55vh] rounded-lg overflow-hidden bg-white">
                    <iframe
                  data-ev-id="ev_pdf_iframe"
                  src={getGoogleDocsViewerUrl(previewFile.url)}
                  className="w-full h-full border-0"
                  title={previewFile.name}
                  sandbox="allow-scripts allow-same-origin allow-forms allow-popups" />

                  </div>
                </div>
            }
              {getPreviewType(previewFile) === 'office' && previewFile.url &&
            <div data-ev-id="ev_office_container" className="w-full flex flex-col gap-4">
                  <div data-ev-id="ev_office_viewer" className="w-full h-[55vh] rounded-lg overflow-hidden bg-white">
                    <iframe
                  data-ev-id="ev_office_iframe"
                  src={getOfficeViewerUrl(previewFile.url)}
                  className="w-full h-full border-0"
                  title={previewFile.name}
                  sandbox="allow-scripts allow-same-origin allow-forms allow-popups" />

                  </div>
                </div>
            }
              {!previewFile.url &&
            <div data-ev-id="ev_3bb3b595c5" className="flex flex-col items-center gap-4 text-text-muted">
                  <Loader2 className="w-8 h-8 animate-spin" />
                  <p data-ev-id="ev_9b55acc6d0">Vorschau wird geladen...</p>
                </div>
            }
            </div>
            
            {/* Unified Action Bar */}
            {previewFile.url &&
          <div data-ev-id="ev_preview_actions" className="p-4 border-t border-border bg-surface/50">
                <div data-ev-id="ev_preview_actions_inner" className="flex items-center justify-center gap-2 sm:gap-3 flex-wrap">
                  <button
                data-ev-id="ev_preview_download_btn"
                onClick={() => handleDownload(previewFile)}
                className="flex items-center gap-2 px-4 sm:px-5 py-2 sm:py-2.5 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors font-medium text-sm sm:text-base">

                    <Download className="w-4 h-4" />
                    <span data-ev-id="ev_b4abf8428d" className="hidden xs:inline">Herunterladen</span>
                    <span data-ev-id="ev_0a21fc41f8" className="xs:hidden">Download</span>
                  </button>
                  <button
                data-ev-id="ev_preview_newtab_btn"
                onClick={() => window.open(previewFile.url, '_blank', 'noopener,noreferrer')}
                className="flex items-center gap-2 px-4 sm:px-5 py-2 sm:py-2.5 bg-muted text-text rounded-lg hover:bg-muted/80 transition-colors font-medium text-sm sm:text-base">

                    <ExternalLink className="w-4 h-4" />
                    <span data-ev-id="ev_50959468b3" className="hidden sm:inline">Im neuen Tab öffnen</span>
                    <span data-ev-id="ev_2c08c7e952" className="sm:hidden">Öffnen</span>
                  </button>
                  <button
                data-ev-id="ev_preview_close_btn"
                onClick={() => setPreviewFile(null)}
                className="flex items-center gap-2 px-4 sm:px-5 py-2 sm:py-2.5 bg-destructive/10 text-destructive rounded-lg hover:bg-destructive/20 transition-colors font-medium text-sm sm:text-base">

                    <X className="w-4 h-4" />
                    <span data-ev-id="ev_eec8f12c23">Schließen</span>
                  </button>
                </div>
              </div>
          }
          </div>
        </div>
      }

      {/* Storage Usage Bar - Fixed Footer */}
      {(() => {
        const usagePercent = totalStorageUsed / STORAGE_LIMIT;
        const isWarning = usagePercent > 0.7 && usagePercent <= 0.9;
        const isCritical = usagePercent > 0.9;

        return (
          <div
            data-ev-id="ev_storage_bar"
            className={`fixed bottom-0 left-0 right-0 z-30 backdrop-blur-sm border-t px-3 sm:px-6 py-2 sm:py-3 transition-colors ${
            isCritical ? 'bg-destructive/10 border-destructive/30' :
            isWarning ? 'bg-yellow-500/10 border-yellow-500/30' :
            'bg-surface/95 border-border'}`
            }>

            <div data-ev-id="ev_storage_inner" className="max-w-7xl mx-auto flex items-center gap-2 sm:gap-4">
              {/* Icon with warning state */}
              <div data-ev-id="ev_storage_icon" className={`flex items-center gap-1.5 sm:gap-2 ${
              isCritical ? 'text-destructive' :
              isWarning ? 'text-yellow-600' :
              'text-text-muted'}`
              }>
                {isCritical ?
                <AlertTriangle className="w-4 h-4 sm:w-5 sm:h-5 animate-pulse" /> :
                isWarning ?
                <AlertTriangle className="w-4 h-4 sm:w-5 sm:h-5" /> :

                <HardDrive className="w-4 h-4 sm:w-5 sm:h-5" />
                }
                <span data-ev-id="ev_storage_label" className="text-xs sm:text-sm font-medium hidden sm:inline">
                  {isCritical ? 'Speicher fast voll!' : isWarning ? 'Speicher knapp' : 'Speicher'}
                </span>
              </div>
              
              {/* Progress bar */}
              <div data-ev-id="ev_storage_bar_container" className="flex-1 max-w-xs sm:max-w-md">
                <div data-ev-id="ev_storage_bar_bg" className="h-2 sm:h-2.5 bg-muted rounded-full overflow-hidden">
                  <div
                    data-ev-id="ev_storage_bar_fill"
                    className={`h-full rounded-full transition-all duration-500 ${
                    isCritical ? 'bg-destructive' :
                    isWarning ? 'bg-yellow-500' :
                    'bg-primary'}`
                    }
                    style={{ width: `${Math.min(usagePercent * 100, 100)}%` }} />

                </div>
              </div>
              
              {/* Usage text - compact on mobile */}
              <div data-ev-id="ev_storage_text" className={`text-xs sm:text-sm whitespace-nowrap ${
              isCritical ? 'text-destructive font-semibold' :
              isWarning ? 'text-yellow-600 font-medium' :
              'text-text-muted'}`
              }>
                <span data-ev-id="ev_storage_used" className={isCritical || isWarning ? '' : 'font-semibold text-text'}>
                  {formatFileSize(totalStorageUsed)}
                </span>
                <span data-ev-id="ev_storage_sep" className="mx-0.5 sm:mx-1">/</span>
                <span data-ev-id="ev_storage_total">{formatFileSize(STORAGE_LIMIT)}</span>
              </div>
              
              {/* File count - hidden on mobile */}
              <div data-ev-id="ev_storage_files" className="text-xs text-text-muted hidden lg:block">
                {totalFileCount} {totalFileCount === 1 ? 'Datei' : 'Dateien'}
              </div>
              
              {/* Critical warning badge on mobile */}
              {isCritical &&
              <div data-ev-id="ev_storage_critical_badge" className="sm:hidden px-2 py-0.5 bg-destructive text-white text-xs font-bold rounded-full animate-pulse">
                  Voll!
                </div>
              }
            </div>
          </div>);

      })()}

      {/* WebDAV Connection Modal */}
      {showWebDavModal &&
      <div data-ev-id="ev_c9c2044414" className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div data-ev-id="ev_5bbe992760" className="bg-surface border border-border rounded-xl p-6 w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div data-ev-id="ev_323f7d242f" className="flex items-center justify-between mb-6">
              <h3 data-ev-id="ev_e4e732008d" className="text-lg font-semibold text-text flex items-center gap-2">
                <LinkIcon className="w-5 h-5 text-primary" />
                WebDAV-Verbindung
              </h3>
              <button data-ev-id="ev_ea4d0dac46"
            onClick={() => setShowWebDavModal(false)}
            className="p-2 hover:bg-muted rounded-lg transition-colors">
                <X className="w-5 h-5 text-text-muted" />
              </button>
            </div>

            <p data-ev-id="ev_70ff93e354" className="text-text-muted text-sm mb-6">
              Verbinden Sie sich mit Ihrer Filebox über WebDAV. Unterstützt von Windows Explorer, macOS Finder, Cyberduck und anderen WebDAV-Clients.
            </p>

            {webdavToken ?
          <div data-ev-id="ev_9076a45cc1" className="space-y-4">
                {/* Server URL */}
                <div data-ev-id="ev_aa96fd321f">
                  <label data-ev-id="ev_e889981a1d" className="block text-sm font-medium text-text mb-2">Server-URL</label>
                  <div data-ev-id="ev_0fd3003992" className="flex gap-2">
                    <input data-ev-id="ev_fee15acc01"
                type="text"
                readOnly
                value={WEBDAV_URL}
                className="flex-1 px-3 py-2 bg-muted border border-border rounded-lg text-text text-sm font-mono" />

                    <button data-ev-id="ev_8d00ef519e"
                onClick={() => copyToClipboard(WEBDAV_URL, 'url')}
                className="px-3 py-2 bg-muted hover:bg-muted/80 rounded-lg transition-colors">
                      {webdavCopied === 'url' ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4 text-text" />}
                    </button>
                  </div>
                </div>

                {/* Username */}
                <div data-ev-id="ev_66edf33ff5">
                  <label data-ev-id="ev_9a480cc225" className="block text-sm font-medium text-text mb-2">Benutzername</label>
                  <div data-ev-id="ev_4822dcf41f" className="flex gap-2">
                    <input data-ev-id="ev_6c959c0886"
                type="text"
                readOnly
                value={user?.email || ''}
                className="flex-1 px-3 py-2 bg-muted border border-border rounded-lg text-text text-sm font-mono" />

                    <button data-ev-id="ev_63f6253f8b"
                onClick={() => copyToClipboard(user?.email || '', 'username')}
                className="px-3 py-2 bg-muted hover:bg-muted/80 rounded-lg transition-colors">
                      {webdavCopied === 'username' ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4 text-text" />}
                    </button>
                  </div>
                </div>

                {/* Password (Token) */}
                <div data-ev-id="ev_a5f2ee7d62">
                  <label data-ev-id="ev_c818ae6172" className="block text-sm font-medium text-text mb-2">Passwort (Token)</label>
                  <div data-ev-id="ev_3fed1fa2aa" className="flex gap-2">
                    <input data-ev-id="ev_44b7349e7c"
                type="password"
                readOnly
                value={webdavToken}
                className="flex-1 px-3 py-2 bg-muted border border-border rounded-lg text-text text-sm font-mono" />

                    <button data-ev-id="ev_3fc3d195a1"
                onClick={() => copyToClipboard(webdavToken, 'token')}
                className="px-3 py-2 bg-muted hover:bg-muted/80 rounded-lg transition-colors">
                      {webdavCopied === 'token' ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4 text-text" />}
                    </button>
                  </div>
                  <p data-ev-id="ev_75566751bd" className="text-xs text-text-muted mt-1">
                    Kopieren Sie dieses Token als Passwort für Ihren WebDAV-Client.
                  </p>
                </div>

                {/* Token Actions */}
                <div data-ev-id="ev_7c51276199" className="flex gap-3 pt-4 border-t border-border">
                  <button data-ev-id="ev_801f181647"
              onClick={generateWebDavToken}
              disabled={webdavTokenLoading}
              className="flex items-center gap-2 px-4 py-2 bg-muted text-text rounded-lg hover:bg-muted/80 transition-colors text-sm">

                    {webdavTokenLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                    Neues Token
                  </button>
                  <button data-ev-id="ev_1d27bd6ae8"
              onClick={revokeWebDavToken}
              disabled={webdavTokenLoading}
              className="flex items-center gap-2 px-4 py-2 bg-destructive/10 text-destructive rounded-lg hover:bg-destructive/20 transition-colors text-sm">

                    <X className="w-4 h-4" />
                    Zugang widerrufen
                  </button>
                </div>

                {/* 200MB Warning - Always Visible */}
                <div data-ev-id="ev_da2f183626" className="mt-4 p-3 bg-amber-500/10 border border-amber-500/30 rounded-lg">
                  <div data-ev-id="ev_4a1ac6ee31" className="flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                    <div data-ev-id="ev_0f3ac5e001">
                      <p data-ev-id="ev_b8e63ee4ce" className="text-sm font-medium text-amber-600 dark:text-amber-400">WebDAV: max. 200 MB pro Datei</p>
                      <p data-ev-id="ev_7908deb587" className="text-xs text-text-muted mt-1">
                        Für größere Dateien (bis 1 GB) nutzen Sie die Web-Oberfläche mit Drag & Drop.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Windows Help Button */}
                <button data-ev-id="ev_26fa9483a6"
            onClick={() => setShowWebDavHelp(true)}
            className="w-full mt-3 flex items-center justify-center gap-2 px-4 py-2.5 bg-primary/10 text-primary rounded-lg hover:bg-primary/20 transition-colors text-sm font-medium">

                  <HardDrive className="w-4 h-4" />
                  Anleitung: Windows, macOS, Linux
                </button>

                {/* WebDAV Activity */}
                {user &&
            <WebDavActivity
              userId={user.id}
              onOpenHelp={() => setShowWebDavHelp(true)} />

            }
              </div> :

          <div data-ev-id="ev_04d4d08d92" className="text-center py-8">
                <LinkIcon className="w-12 h-12 text-text-muted mx-auto mb-4 opacity-50" />
                <p data-ev-id="ev_c4f1f2f37e" className="text-text-muted mb-4">Kein WebDAV-Token aktiv</p>
                <button data-ev-id="ev_c387c55b95"
            onClick={generateWebDavToken}
            disabled={webdavTokenLoading}
            className="flex items-center gap-2 px-6 py-3 bg-primary text-primary-foreground rounded-lg hover:bg-primary-muted transition-colors mx-auto">
                  {webdavTokenLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Shield className="w-4 h-4" />}
                  WebDAV-Zugang aktivieren
                </button>
              </div>
          }

            {/* Quick Instructions */}
            <div data-ev-id="ev_30676d7a4e" className="mt-6 pt-4 border-t border-border">
              <h4 data-ev-id="ev_caeb297b90" className="text-sm font-medium text-text mb-3">Schnellanleitung</h4>
              <div data-ev-id="ev_a8fca6cd9f" className="space-y-2 text-xs text-text-muted">
                <p data-ev-id="ev_c70b601dd0"><strong data-ev-id="ev_cbecb333d4" className="text-text">Windows:</strong> Explorer → Rechtsklick auf „Dieser PC“ → „Netzlaufwerk verbinden“ → Server-URL eingeben{WEBDAV_URL.startsWith('http:') ? ' (vorher einmalig Registry anpassen, siehe Anleitung)' : ''}</p>
                <p data-ev-id="ev_a8e3c73efe"><strong data-ev-id="ev_8ac876e789" className="text-text">macOS:</strong> Finder → Gehe zu → Mit Server verbinden (⌘K) → Server-URL eingeben</p>
                <p data-ev-id="ev_d3ccffc607"><strong data-ev-id="ev_f38bee84c3" className="text-text">Linux:</strong> Dateimanager → Mit Server verbinden → <code className="font-mono">{WEBDAV_URL.replace(/^https:/, 'davs:').replace(/^http:/, 'dav:')}</code></p>
                <p><strong className="text-text">Anmeldung:</strong> Benutzername = Ihre E-Mail, Passwort = WebDAV-Token (nicht Ihr Login-Passwort)</p>
              </div>
              <button
                onClick={() => setShowWebDavHelp(true)}
                className="mt-3 text-xs text-primary hover:underline">

                Ausführliche Anleitung für Windows, macOS und Linux
              </button>
              <p data-ev-id="ev_13ea0f0660" className="text-xs text-text-muted mt-3 pt-3 border-t border-border">
                <strong data-ev-id="ev_6886efc6ec">Alternative Clients:</strong>{' '}
                <a data-ev-id="ev_7889d9d87f" href="https://cyberduck.io" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">Cyberduck</a>,{' '}
                <a data-ev-id="ev_40112d8090" href="https://winscp.net" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">WinSCP</a>
              </p>
            </div>
          </div>
        </div>
      }

      {/* WebDAV Help Modal */}
      {showWebDavHelp &&
      <WebDavHelp
        onClose={() => setShowWebDavHelp(false)}
        webdavUrl={WEBDAV_URL} />

      }
    </div>);

}