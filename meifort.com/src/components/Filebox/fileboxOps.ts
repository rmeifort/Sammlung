import { supabase } from '@/integrations/supabase/client';

/**
 * Datei- und Ordneroperationen der Filebox.
 *
 * Die Datenbank (filebox_folders / filebox_files) bildet die sichtbare Struktur ab,
 * die Bytes liegen im privaten Storage-Bucket "filebox" unter `<user_id>/...`.
 * Umbenennen und Verschieben ändern nur die Datenbank; der Storage-Pfad bleibt.
 */

export type ItemType = 'file' | 'folder';

export interface ItemRef {
  type: ItemType;
  id: string;
  name: string;
}

export interface FolderRow {
  id: string;
  name: string;
  parent_id: string | null;
  owner_id: string;
  deleted_at?: string | null;
}

export interface FileRow {
  id: string;
  name: string;
  file_path: string;
  file_size: number;
  mime_type: string | null;
  folder_id: string | null;
  owner_id: string;
  deleted_at?: string | null;
}

const BUCKET = 'filebox';

/**
 * Maximale Dateigröße pro Datei (MB). Supabase Free: 50 MB (projektweite Grenze),
 * Pro-Tarif: bis 500 GB – dann VITE_FILEBOX_MAX_FILE_MB und in der WebDAV-Funktion
 * das Secret FILEBOX_MAX_FILE_MB anheben (plus Storage-Limit im Dashboard/config.toml).
 */
export const FILEBOX_MAX_FILE_MB = Number(import.meta.env.VITE_FILEBOX_MAX_FILE_MB) || 50;
export const FILEBOX_MAX_FILE_BYTES = FILEBOX_MAX_FILE_MB * 1024 * 1024;
export const FILEBOX_MAX_FILE_LABEL = FILEBOX_MAX_FILE_MB >= 1024 ?
`${+(FILEBOX_MAX_FILE_MB / 1024).toFixed(1)} GB` :
`${FILEBOX_MAX_FILE_MB} MB`;

function client() {
  if (!supabase) throw new Error('Supabase ist nicht konfiguriert');
  return supabase;
}

/** Ungültige Zeichen für Datei-/Ordnernamen (wie Windows, damit WebDAV überall funktioniert). */
const INVALID_NAME_CHARS = /[\\/:*?"<>|]/;

export function validateName(name: string): string | null {
  const trimmed = name.trim();
  if (!trimmed) return 'Der Name darf nicht leer sein.';
  if (trimmed === '.' || trimmed === '..') return 'Dieser Name ist nicht erlaubt.';
  if (INVALID_NAME_CHARS.test(trimmed)) return 'Folgende Zeichen sind nicht erlaubt: \\ / : * ? " < > |';
  if (trimmed.length > 255) return 'Der Name ist zu lang (max. 255 Zeichen).';
  return null;
}

/**
 * Storage-Schlüssel erlauben nur ASCII-Zeichen. Umlaute etc. werden ersetzt –
 * der angezeigte Name steht unverändert in der Datenbank.
 */
export function storageSafeName(name: string): string {
  const ascii = name.
  normalize('NFKD').
  replace(/[̀-ͯ]/g, '').
  replace(/ß/g, 'ss').
  replace(/[^A-Za-z0-9._-]+/g, '_').
  replace(/_+/g, '_');
  return ascii.slice(-120) || 'datei';
}

export function buildStoragePath(userId: string, folderId: string | null, fileName: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${userId}/${folderId || 'root'}/${Date.now()}_${rand}_${storageSafeName(fileName)}`;
}

/** "Bericht.pdf" → "Bericht (1).pdf", "Ordner" → "Ordner (1)" */
export function uniqueName(name: string, taken: Iterable<string>, isFolder = false): string {
  const takenLower = new Set(Array.from(taken, (n) => n.toLowerCase()));
  if (!takenLower.has(name.toLowerCase())) return name;

  const dot = isFolder ? -1 : name.lastIndexOf('.');
  const base = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : '';
  for (let i = 1; i < 10000; i++) {
    const candidate = `${base} (${i})${ext}`;
    if (!takenLower.has(candidate.toLowerCase())) return candidate;
  }
  return `${base} (${Date.now()})${ext}`;
}

/** Namen aller (nicht gelöschten) Einträge in einem Ordner des Benutzers. */
export async function namesInFolder(ownerId: string, folderId: string | null): Promise<Set<string>> {
  const sb = client();
  let fq = sb.from('filebox_folders').select('name').eq('owner_id', ownerId).is('deleted_at', null);
  let fiq = sb.from('filebox_files').select('name').eq('owner_id', ownerId).is('deleted_at', null);
  fq = folderId === null ? fq.is('parent_id', null) : fq.eq('parent_id', folderId);
  fiq = folderId === null ? fiq.is('folder_id', null) : fiq.eq('folder_id', folderId);
  const [{ data: folders }, { data: files }] = await Promise.all([fq, fiq]);
  return new Set([...(folders ?? []).map((f) => f.name), ...(files ?? []).map((f) => f.name)]);
}

/** Alle Ordner des Benutzers (inkl. Papierkorb) – Basis für Teilbaum-Berechnungen. */
async function allOwnFolders(ownerId: string): Promise<FolderRow[]> {
  const { data, error } = await client().
  from('filebox_folders').
  select('id, name, parent_id, owner_id, deleted_at').
  eq('owner_id', ownerId);
  if (error) throw error;
  return data ?? [];
}

/** IDs des Ordners und aller Unterordner. */
export function subtreeIds(rootIds: string[], folders: Pick<FolderRow, 'id' | 'parent_id'>[]): Set<string> {
  const result = new Set(rootIds);
  let added = true;
  while (added) {
    added = false;
    for (const f of folders) {
      if (f.parent_id && result.has(f.parent_id) && !result.has(f.id)) {
        result.add(f.id);
        added = true;
      }
    }
  }
  return result;
}

/** true, wenn targetId der Ordner selbst oder ein Unterordner von folderId ist. */
export function isSelfOrDescendant(
folderId: string,
targetId: string | null,
folders: Pick<FolderRow, 'id' | 'parent_id'>[])
: boolean {
  let current: string | null = targetId;
  const guard = new Set<string>();
  while (current) {
    if (current === folderId) return true;
    if (guard.has(current)) return false;
    guard.add(current);
    current = folders.find((f) => f.id === current)?.parent_id ?? null;
  }
  return false;
}

async function filesInFolders(ownerId: string, folderIds: string[]): Promise<FileRow[]> {
  const out: FileRow[] = [];
  for (let i = 0; i < folderIds.length; i += 100) {
    const { data, error } = await client().
    from('filebox_files').
    select('*').
    eq('owner_id', ownerId).
    in('folder_id', folderIds.slice(i, i + 100));
    if (error) throw error;
    out.push(...(data ?? []));
  }
  return out;
}

async function removeStorage(paths: string[]): Promise<void> {
  for (let i = 0; i < paths.length; i += 100) {
    const { error } = await client().storage.from(BUCKET).remove(paths.slice(i, i + 100));
    if (error) console.error('Storage-Löschen fehlgeschlagen:', error);
  }
}

// ---------------------------------------------------------------------------
// Umbenennen
// ---------------------------------------------------------------------------

export async function renameItem(ownerId: string, item: ItemRef, newName: string, parentId: string | null): Promise<void> {
  const name = newName.trim();
  const invalid = validateName(name);
  if (invalid) throw new Error(invalid);
  if (name === item.name) return;

  const taken = await namesInFolder(ownerId, parentId);
  taken.delete(item.name);
  if (Array.from(taken).some((n) => n.toLowerCase() === name.toLowerCase())) {
    throw new Error(`In diesem Ordner gibt es bereits "${name}".`);
  }

  const table = item.type === 'file' ? 'filebox_files' : 'filebox_folders';
  const { error } = await client().
  from(table).
  update({ name, updated_at: new Date().toISOString() }).
  eq('id', item.id).
  eq('owner_id', ownerId);
  if (error) throw error;
}

// ---------------------------------------------------------------------------
// Verschieben
// ---------------------------------------------------------------------------

export interface BatchResult {
  done: ItemRef[];
  skipped: {item: ItemRef;reason: string;}[];
}

export async function moveItems(ownerId: string, items: ItemRef[], targetFolderId: string | null): Promise<BatchResult> {
  const folders = await allOwnFolders(ownerId);
  const taken = await namesInFolder(ownerId, targetFolderId);
  const result: BatchResult = { done: [], skipped: [] };
  const now = new Date().toISOString();

  for (const item of items) {
    if (item.type === 'folder' && isSelfOrDescendant(item.id, targetFolderId, folders)) {
      result.skipped.push({ item, reason: 'Ein Ordner kann nicht in sich selbst verschoben werden' });
      continue;
    }
    const currentParent = item.type === 'folder' ?
    folders.find((f) => f.id === item.id)?.parent_id ?? null :
    null;


    if (item.type === 'file') {
      const { data: row } = await client().from('filebox_files').select('folder_id').eq('id', item.id).maybeSingle();
      if (row && row.folder_id === targetFolderId) {
        result.skipped.push({ item, reason: 'Liegt bereits im Zielordner' });
        continue;
      }
    } else if (currentParent === targetFolderId) {
      result.skipped.push({ item, reason: 'Liegt bereits im Zielordner' });
      continue;
    }

    const name = uniqueName(item.name, taken, item.type === 'folder');
    const { error } = item.type === 'file' ?
    await client().from('filebox_files').update({ folder_id: targetFolderId, name, updated_at: now }).
    eq('id', item.id).eq('owner_id', ownerId) :
    await client().from('filebox_folders').update({ parent_id: targetFolderId, name, updated_at: now }).
    eq('id', item.id).eq('owner_id', ownerId);

    if (error) {
      result.skipped.push({ item, reason: error.message });
    } else {
      taken.add(name);
      result.done.push({ ...item, name });
    }
  }
  return result;
}

// ---------------------------------------------------------------------------
// Kopieren
// ---------------------------------------------------------------------------

async function copyFileRow(ownerId: string, file: FileRow, targetFolderId: string | null, name: string): Promise<void> {
  const sb = client();
  const newPath = buildStoragePath(ownerId, targetFolderId, name);
  const { error: copyError } = await sb.storage.from(BUCKET).copy(file.file_path, newPath);
  if (copyError) throw copyError;

  const { error } = await sb.from('filebox_files').insert({
    name,
    file_path: newPath,
    file_size: file.file_size,
    mime_type: file.mime_type,
    folder_id: targetFolderId,
    owner_id: ownerId
  });
  if (error) {
    await sb.storage.from(BUCKET).remove([newPath]);
    throw error;
  }
}

async function copyFolderTree(
ownerId: string,
folder: FolderRow,
targetFolderId: string | null,
name: string,
allFolders: FolderRow[])
: Promise<void> {
  const sb = client();
  const { data: created, error } = await sb.
  from('filebox_folders').
  insert({ name, parent_id: targetFolderId, owner_id: ownerId }).
  select('id').
  single();
  if (error) throw error;

  const { data: files } = await sb.
  from('filebox_files').
  select('*').
  eq('owner_id', ownerId).
  eq('folder_id', folder.id).
  is('deleted_at', null);
  for (const f of files ?? []) {
    await copyFileRow(ownerId, f, created.id, f.name);
  }

  for (const child of allFolders.filter((f) => f.parent_id === folder.id && !f.deleted_at)) {
    await copyFolderTree(ownerId, child, created.id, child.name, allFolders);
  }
}

export async function copyItems(ownerId: string, items: ItemRef[], targetFolderId: string | null): Promise<BatchResult> {
  const folders = await allOwnFolders(ownerId);
  const taken = await namesInFolder(ownerId, targetFolderId);
  const result: BatchResult = { done: [], skipped: [] };

  for (const item of items) {
    try {
      if (item.type === 'folder') {
        if (isSelfOrDescendant(item.id, targetFolderId, folders)) {
          result.skipped.push({ item, reason: 'Ein Ordner kann nicht in sich selbst kopiert werden' });
          continue;
        }
        const folder = folders.find((f) => f.id === item.id);
        if (!folder) throw new Error('Ordner nicht gefunden');
        const name = uniqueName(item.name, taken, true);
        await copyFolderTree(ownerId, folder, targetFolderId, name, folders);
        taken.add(name);
        result.done.push({ ...item, name });
      } else {
        const { data: file, error } = await client().from('filebox_files').select('*').eq('id', item.id).single();
        if (error) throw error;
        const name = uniqueName(item.name, taken);
        await copyFileRow(ownerId, file, targetFolderId, name);
        taken.add(name);
        result.done.push({ ...item, name });
      }
    } catch (err) {
      result.skipped.push({ item, reason: err instanceof Error ? err.message : 'Fehler' });
    }
  }
  return result;
}

// ---------------------------------------------------------------------------
// Papierkorb / endgültiges Löschen
// ---------------------------------------------------------------------------

export async function trashItems(ownerId: string, items: ItemRef[]): Promise<BatchResult> {
  const result: BatchResult = { done: [], skipped: [] };
  const now = new Date().toISOString();
  for (const type of ['file', 'folder'] as const) {
    const group = items.filter((i) => i.type === type);
    if (group.length === 0) continue;
    const { error } = await client().
    from(type === 'file' ? 'filebox_files' : 'filebox_folders').
    update({ deleted_at: now }).
    eq('owner_id', ownerId).
    in('id', group.map((i) => i.id));
    if (error) group.forEach((item) => result.skipped.push({ item, reason: error.message }));else
    result.done.push(...group);
  }
  return result;
}

/**
 * Stellt Einträge wieder her. Liegt der ursprüngliche Ordner noch im Papierkorb
 * (oder existiert nicht mehr), landet der Eintrag in "Meine Dateien".
 */
export async function restoreItems(ownerId: string, items: ItemRef[]): Promise<void> {
  const sb = client();
  const folders = await allOwnFolders(ownerId);
  const isLiveFolder = (id: string | null) =>
  id === null || folders.some((f) => f.id === id && !f.deleted_at);

  for (const item of items) {
    let parentId: string | null = null;
    if (item.type === 'file') {
      const { data } = await sb.from('filebox_files').select('folder_id').eq('id', item.id).maybeSingle();
      parentId = data?.folder_id ?? null;
    } else {
      parentId = folders.find((f) => f.id === item.id)?.parent_id ?? null;
    }
    const targetParent = isLiveFolder(parentId) ? parentId : null;

    const taken = await namesInFolder(ownerId, targetParent);
    const name = uniqueName(item.name, taken, item.type === 'folder');
    const { error } = item.type === 'file' ?
    await sb.from('filebox_files').
    update({ deleted_at: null, folder_id: targetParent, name }).
    eq('id', item.id).eq('owner_id', ownerId) :
    await sb.from('filebox_folders').
    update({ deleted_at: null, parent_id: targetParent, name }).
    eq('id', item.id).eq('owner_id', ownerId);
    if (error) throw error;
  }
}

/** Löscht Einträge endgültig – inkl. aller Dateien in Unterordnern aus dem Storage. */
export async function deletePermanently(ownerId: string, items: ItemRef[]): Promise<void> {
  const sb = client();
  const folderIds = items.filter((i) => i.type === 'folder').map((i) => i.id);
  const fileIds = items.filter((i) => i.type === 'file').map((i) => i.id);

  const paths: string[] = [];
  if (folderIds.length > 0) {
    const folders = await allOwnFolders(ownerId);
    const tree = Array.from(subtreeIds(folderIds, folders));
    const nested = await filesInFolders(ownerId, tree);
    paths.push(...nested.map((f) => f.file_path));
  }
  if (fileIds.length > 0) {
    const { data } = await sb.from('filebox_files').select('file_path').eq('owner_id', ownerId).in('id', fileIds);
    paths.push(...(data ?? []).map((f) => f.file_path));
  }

  // Erst Datenbank (Ordner löschen kaskadiert auf Unterordner und Dateien), dann Storage
  if (fileIds.length > 0) {
    const { error } = await sb.from('filebox_files').delete().eq('owner_id', ownerId).in('id', fileIds);
    if (error) throw error;
  }
  if (folderIds.length > 0) {
    const { error } = await sb.from('filebox_folders').delete().eq('owner_id', ownerId).in('id', folderIds);
    if (error) throw error;
  }
  await removeStorage(Array.from(new Set(paths)));
}

/** Leert den Papierkorb vollständig. */
export async function emptyTrash(ownerId: string): Promise<void> {
  const sb = client();
  const [{ data: files }, { data: folders }] = await Promise.all([
  sb.from('filebox_files').select('id, name').eq('owner_id', ownerId).not('deleted_at', 'is', null),
  sb.from('filebox_folders').select('id, name').eq('owner_id', ownerId).not('deleted_at', 'is', null)]
  );
  await deletePermanently(ownerId, [
  ...(files ?? []).map((f) => ({ type: 'file' as const, id: f.id, name: f.name })),
  ...(folders ?? []).map((f) => ({ type: 'folder' as const, id: f.id, name: f.name }))]
  );
}

// ---------------------------------------------------------------------------
// Ordner-Uploads
// ---------------------------------------------------------------------------

export interface UploadEntry {
  file: File;
  /** Relativer Ordnerpfad innerhalb des Uploads, z. B. "Fotos/2026" (leer = direkt) */
  dir: string;
}

/**
 * Sorgt dafür, dass der relative Ordnerpfad unterhalb von baseFolderId existiert,
 * und liefert die ID des innersten Ordners. Vorhandene Ordner werden wiederverwendet.
 */
export async function ensureFolderPath(
ownerId: string,
baseFolderId: string | null,
dir: string,
cache: Map<string, string | null>)
: Promise<string | null> {
  if (!dir) return baseFolderId;
  if (cache.has(dir)) return cache.get(dir)!;

  const parts = dir.split('/').filter(Boolean);
  const parentDir = parts.slice(0, -1).join('/');
  const parentId = await ensureFolderPath(ownerId, baseFolderId, parentDir, cache);
  const name = parts[parts.length - 1];

  const sb = client();
  let q = sb.
  from('filebox_folders').
  select('id').
  eq('owner_id', ownerId).
  eq('name', name).
  is('deleted_at', null);
  q = parentId === null ? q.is('parent_id', null) : q.eq('parent_id', parentId);
  const { data: existing } = await q.limit(1).maybeSingle();

  let id: string;
  if (existing) {
    id = existing.id;
  } else {
    const { data: created, error } = await sb.
    from('filebox_folders').
    insert({ name, parent_id: parentId, owner_id: ownerId }).
    select('id').
    single();
    if (error) throw error;
    id = created.id;
  }
  cache.set(dir, id);
  return id;
}

/** Liest Dateien inkl. Ordnerstruktur aus einem Drag & Drop vom Desktop. */
export async function collectDroppedEntries(dt: DataTransfer): Promise<UploadEntry[]> {
  const items = Array.from(dt.items ?? []);
  const entries = items.
  map((item) => (item.kind === 'file' && 'webkitGetAsEntry' in item ? item.webkitGetAsEntry() : null)).
  filter((e): e is FileSystemEntry => Boolean(e));

  if (entries.length === 0) {
    return Array.from(dt.files ?? []).map((file) => ({ file, dir: '' }));
  }

  const out: UploadEntry[] = [];
  const walk = async (entry: FileSystemEntry, dir: string): Promise<void> => {
    if (entry.isFile) {
      const file = await new Promise<File>((resolve, reject) => (entry as FileSystemFileEntry).file(resolve, reject));
      out.push({ file, dir });
    } else if (entry.isDirectory) {
      const reader = (entry as FileSystemDirectoryEntry).createReader();
      const childDir = dir ? `${dir}/${entry.name}` : entry.name;
      // readEntries liefert in Blöcken – so lange lesen, bis nichts mehr kommt
      for (;;) {
        const batch = await new Promise<FileSystemEntry[]>((resolve, reject) => reader.readEntries(resolve, reject));
        if (batch.length === 0) break;
        for (const child of batch) await walk(child, childDir);
      }
    }
  };
  for (const entry of entries) await walk(entry, '');
  return out;
}

// ---------------------------------------------------------------------------
// ZIP
// ---------------------------------------------------------------------------

/** Liefert alle Dateien für einen ZIP-Download, Ordner rekursiv mit Pfad. */
export async function collectZipEntries(
ownerId: string,
items: ItemRef[])
: Promise<{path: string;file: FileRow;}[]> {
  const sb = client();
  const out: {path: string;file: FileRow;}[] = [];

  const fileIds = items.filter((i) => i.type === 'file').map((i) => i.id);
  if (fileIds.length > 0) {
    const { data } = await sb.from('filebox_files').select('*').in('id', fileIds);
    (data ?? []).forEach((f) => out.push({ path: f.name, file: f }));
  }

  const folderItems = items.filter((i) => i.type === 'folder');
  if (folderItems.length > 0) {
    const folders = (await allOwnFolders(ownerId)).filter((f) => !f.deleted_at);
    const pathOf = (id: string, rootId: string): string => {
      const f = folders.find((x) => x.id === id);
      if (!f) return '';
      if (f.id === rootId || !f.parent_id) return f.name;
      return `${pathOf(f.parent_id, rootId)}/${f.name}`;
    };
    for (const root of folderItems) {
      const tree = Array.from(subtreeIds([root.id], folders));
      const files = (await filesInFolders(ownerId, tree)).filter((f) => !f.deleted_at);
      files.forEach((f) => out.push({ path: `${pathOf(f.folder_id!, root.id)}/${f.name}`, file: f }));
    }
  }
  return out;
}
