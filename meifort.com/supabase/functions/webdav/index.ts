import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

/**
 * WebDAV-Server der Filebox (RFC 4918, Klasse 1 + 2).
 *
 * Erreichbar über
 *   - http://localhost:8080/webdav            (nginx-Proxy, setzt X-WebDAV-Base: /webdav)
 *   - <SUPABASE_URL>/functions/v1/webdav      (direkt)
 *
 * Anmeldung per HTTP Basic: Benutzername = E-Mail, Passwort = WebDAV-Token aus der Filebox.
 * Die Struktur entspricht der Weboberfläche (filebox_folders / filebox_files), die Bytes
 * liegen im privaten Storage-Bucket "filebox".
 */

const ALLOWED_METHODS = 'OPTIONS, PROPFIND, PROPPATCH, GET, HEAD, PUT, DELETE, MKCOL, MOVE, COPY, LOCK, UNLOCK';

const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': ALLOWED_METHODS,
  'Access-Control-Allow-Headers': 'Authorization, Content-Type, Depth, Destination, Overwrite, If, Lock-Token, Timeout',
  'Access-Control-Expose-Headers': 'DAV, Lock-Token, ETag',
  'DAV': '1, 2',
  'MS-Author-Via': 'DAV',
};

// Max. Dateigröße (MB) – muss zur Speichergrenze passen (Supabase Free: 50 MB).
const MAX_FILE_MB = Number(Deno.env.get('FILEBOX_MAX_FILE_MB')) || 50;
const MAX_FILE_SIZE = MAX_FILE_MB * 1024 * 1024;
const TOO_LARGE = `Datei zu groß. Maximal ${MAX_FILE_MB} MB pro Datei – größere Dateien bitte verkleinern oder aufteilen.`;
const DEFAULT_BASE = '/functions/v1/webdav';

interface FileboxFile {
  id: string;
  name: string;
  file_path: string;
  file_size: number;
  mime_type: string | null;
  folder_id: string | null;
  created_at: string;
  updated_at: string;
}

interface FileboxFolder {
  id: string;
  name: string;
  parent_id: string | null;
  created_at: string;
  updated_at: string;
}

interface WebDavLock {
  id: string;
  resource_path: string;
  user_id: string;
  lock_token: string;
  lock_scope: string;
  lock_type: string;
  depth: string;
  timeout_seconds: number;
  owner_info: string | null;
  expires_at: string;
}

type Resource =
  | { type: 'root' }
  | { type: 'folder'; folder: FileboxFolder }
  | { type: 'file'; file: FileboxFile }
  | { type: 'notfound'; parentId: string | null; parentFound: boolean };

interface Ctx {
  sb: SupabaseClient;
  userId: string;
  base: string; // Pfad, unter dem der Client den Server anspricht
  req: Request;
}

function respond(status: number, body: BodyInit | null = null, extra: Record<string, string> = {}): Response {
  return new Response(body, { status, headers: { ...corsHeaders, ...extra } });
}

// ---------------------------------------------------------------------------
// Anmeldung
// ---------------------------------------------------------------------------

function decodeBasic(header: string): { user: string; pass: string } | null {
  try {
    const bytes = Uint8Array.from(atob(header.slice(6).trim()), (c) => c.charCodeAt(0));
    const text = new TextDecoder().decode(bytes);
    const idx = text.indexOf(':');
    if (idx < 0) return null;
    return { user: text.slice(0, idx).trim(), pass: text.slice(idx + 1).trim() };
  } catch {
    return null;
  }
}

async function authenticate(req: Request): Promise<{ userId: string; sb: SupabaseClient } | null> {
  const header = req.headers.get('Authorization');
  if (!header?.startsWith('Basic ')) return null;
  const creds = decodeBasic(header);
  if (!creds?.user || !creds.pass) return null;

  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });

  const { data: token } = await sb
    .from('webdav_tokens')
    .select('user_id, is_active')
    .eq('token', creds.pass)
    .maybeSingle();
  if (!token?.is_active) return null;

  const { data: profile } = await sb.from('profiles').select('email').eq('id', token.user_id).maybeSingle();
  if (!profile?.email || profile.email.toLowerCase() !== creds.user.toLowerCase()) return null;

  // Zugang wie in der Weboberfläche: Filebox-Berechtigung oder Admin
  const [{ data: permission }, { data: admin }] = await Promise.all([
    sb.from('filebox_permissions').select('id').eq('user_id', token.user_id).maybeSingle(),
    sb.from('admin_users').select('user_id').eq('user_id', token.user_id).maybeSingle(),
  ]);
  if (!permission && !admin) return null;

  await sb.from('webdav_tokens').update({ last_used_at: new Date().toISOString() }).eq('user_id', token.user_id);
  return { userId: token.user_id, sb };
}

// ---------------------------------------------------------------------------
// Pfade
// ---------------------------------------------------------------------------

function clientBase(req: Request): string {
  const base = req.headers.get('X-WebDAV-Base')?.trim();
  if (base && /^\/[A-Za-z0-9/_-]*$/.test(base)) return base.replace(/\/+$/, '');
  return DEFAULT_BASE;
}

/** Zerlegt einen URL-Pfad in Segmente relativ zur WebDAV-Wurzel. */
function parsePath(pathname: string): string[] {
  let path: string;
  try {
    path = decodeURIComponent(pathname);
  } catch {
    path = pathname;
  }
  for (const prefix of [DEFAULT_BASE, '/webdav']) {
    if (path === prefix || path.startsWith(prefix + '/')) {
      path = path.slice(prefix.length);
      break;
    }
  }
  return path.split('/').filter((s) => s && s !== '.');
}

function pathKey(segments: string[]): string {
  return '/' + segments.join('/');
}

function hrefFor(base: string, segments: string[], isFolder: boolean): string {
  const encoded = segments.map((s) => encodeURIComponent(s)).join('/');
  const path = `${base}/${encoded}`;
  return isFolder && !path.endsWith('/') ? path + '/' : path;
}

function destinationSegments(ctx: Ctx): string[] | null {
  const dest = ctx.req.headers.get('Destination');
  if (!dest) return null;
  try {
    return parsePath(new URL(dest, ctx.req.url).pathname);
  } catch {
    return null;
  }
}

/** Ungültige Zeichen wie unter Windows, damit Namen überall funktionieren. */
function isValidName(name: string): boolean {
  return !!name && name.length <= 255 && !/[\\/:*?"<>|]/.test(name) && name !== '..';
}

function storageSafeName(name: string): string {
  const ascii = name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ß/g, 'ss')
    .replace(/[^A-Za-z0-9._-]+/g, '_')
    .replace(/_+/g, '_');
  return ascii.slice(-120) || 'datei';
}

function storagePath(userId: string, folderId: string | null, name: string): string {
  return `${userId}/${folderId || 'root'}/${Date.now()}_${crypto.randomUUID().slice(0, 8)}_${storageSafeName(name)}`;
}

// ---------------------------------------------------------------------------
// Auflösen von Pfaden
// ---------------------------------------------------------------------------

async function findFolder(ctx: Ctx, parentId: string | null, name: string): Promise<FileboxFolder | null> {
  let q = ctx.sb
    .from('filebox_folders')
    .select('*')
    .eq('owner_id', ctx.userId)
    .eq('name', name)
    .is('deleted_at', null);
  q = parentId === null ? q.is('parent_id', null) : q.eq('parent_id', parentId);
  const { data } = await q.order('created_at').limit(1).maybeSingle();
  return data;
}

async function findFile(ctx: Ctx, folderId: string | null, name: string): Promise<FileboxFile | null> {
  let q = ctx.sb
    .from('filebox_files')
    .select('*')
    .eq('owner_id', ctx.userId)
    .eq('name', name)
    .is('deleted_at', null);
  q = folderId === null ? q.is('folder_id', null) : q.eq('folder_id', folderId);
  const { data } = await q.order('updated_at', { ascending: false }).limit(1).maybeSingle();
  return data;
}

async function resolveFolder(ctx: Ctx, segments: string[]): Promise<{ found: boolean; id: string | null }> {
  let current: string | null = null;
  for (const seg of segments) {
    const folder = await findFolder(ctx, current, seg);
    if (!folder) return { found: false, id: null };
    current = folder.id;
  }
  return { found: true, id: current };
}

async function resolve(ctx: Ctx, segments: string[]): Promise<Resource> {
  if (segments.length === 0) return { type: 'root' };
  const parent = await resolveFolder(ctx, segments.slice(0, -1));
  if (!parent.found) return { type: 'notfound', parentId: null, parentFound: false };
  const name = segments[segments.length - 1];
  const folder = await findFolder(ctx, parent.id, name);
  if (folder) return { type: 'folder', folder };
  const file = await findFile(ctx, parent.id, name);
  if (file) return { type: 'file', file };
  return { type: 'notfound', parentId: parent.id, parentFound: true };
}

// ---------------------------------------------------------------------------
// Sperren (LOCK)
// ---------------------------------------------------------------------------

async function activeLocks(ctx: Ctx, prefix?: string): Promise<WebDavLock[]> {
  let q = ctx.sb.from('webdav_locks').select('*').gt('expires_at', new Date().toISOString());
  if (prefix !== undefined) q = q.or(`resource_path.eq.${JSON.stringify(prefix)},resource_path.like.${JSON.stringify(prefix + '/%')}`);
  const { data } = await q;
  return (data ?? []) as WebDavLock[];
}

/** Prüft, ob eine fremde/ungenannte Sperre den Schreibzugriff verhindert. */
async function isLockedFor(ctx: Ctx, key: string): Promise<boolean> {
  const locks = (await activeLocks(ctx)).filter(
    (l) => l.resource_path === key || key.startsWith(l.resource_path + '/') && l.depth === 'infinity' || l.resource_path.startsWith(key + '/'),
  );
  if (locks.length === 0) return false;
  const ifHeader = ctx.req.headers.get('If') ?? '';
  return !locks.every((l) => l.user_id === ctx.userId && ifHeader.includes(l.lock_token));
}

function lockDiscoveryXml(locks: WebDavLock[]): string {
  if (locks.length === 0) return '<D:lockdiscovery/>';
  return `<D:lockdiscovery>${locks
    .map(
      (l) => `<D:activelock><D:locktype><D:${l.lock_type}/></D:locktype><D:lockscope><D:${l.lock_scope}/></D:lockscope><D:depth>${l.depth}</D:depth><D:owner>${escapeXml(l.owner_info ?? '')}</D:owner><D:timeout>Second-${l.timeout_seconds}</D:timeout><D:locktoken><D:href>${escapeXml(l.lock_token)}</D:href></D:locktoken></D:activelock>`,
    )
    .join('')}</D:lockdiscovery>`;
}

function escapeXml(str: string): string {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

// ---------------------------------------------------------------------------
// PROPFIND
// ---------------------------------------------------------------------------

const SUPPORTED_LOCK =
  '<D:supportedlock><D:lockentry><D:lockscope><D:exclusive/></D:lockscope><D:locktype><D:write/></D:locktype></D:lockentry><D:lockentry><D:lockscope><D:shared/></D:lockscope><D:locktype><D:write/></D:locktype></D:lockentry></D:supportedlock>';

function entryXml(opts: {
  href: string;
  name: string;
  isFolder: boolean;
  size?: number;
  mime?: string | null;
  created: string;
  modified: string;
  etag?: string;
  locks: WebDavLock[];
}): string {
  const props = [
    `<D:displayname>${escapeXml(opts.name)}</D:displayname>`,
    opts.isFolder ? '<D:resourcetype><D:collection/></D:resourcetype>' : '<D:resourcetype/>',
    `<D:creationdate>${new Date(opts.created).toISOString()}</D:creationdate>`,
    `<D:getlastmodified>${new Date(opts.modified).toUTCString()}</D:getlastmodified>`,
  ];
  if (!opts.isFolder) {
    props.push(`<D:getcontentlength>${opts.size ?? 0}</D:getcontentlength>`);
    props.push(`<D:getcontenttype>${escapeXml(opts.mime || 'application/octet-stream')}</D:getcontenttype>`);
  }
  if (opts.etag) props.push(`<D:getetag>"${escapeXml(opts.etag)}"</D:getetag>`);
  props.push(lockDiscoveryXml(opts.locks), SUPPORTED_LOCK);
  return `<D:response><D:href>${escapeXml(opts.href)}</D:href><D:propstat><D:prop>${props.join('')}</D:prop><D:status>HTTP/1.1 200 OK</D:status></D:propstat></D:response>`;
}

function etagOf(id: string, updated: string, size = 0): string {
  return `${id.slice(0, 8)}-${new Date(updated).getTime().toString(36)}-${size.toString(36)}`;
}

async function handlePropfind(ctx: Ctx, segments: string[]): Promise<Response> {
  const depth = ctx.req.headers.get('Depth') ?? 'infinity';
  const res = await resolve(ctx, segments);
  if (res.type === 'notfound') return respond(404, 'Not Found');

  const key = pathKey(segments);
  const locks = await activeLocks(ctx, segments.length ? key : undefined);
  const locksAt = (k: string) => locks.filter((l) => l.resource_path === k);
  const parts: string[] = [];
  const nowIso = new Date().toISOString();

  if (res.type === 'file') {
    const f = res.file;
    parts.push(entryXml({
      href: hrefFor(ctx.base, segments, false), name: f.name, isFolder: false, size: f.file_size,
      mime: f.mime_type, created: f.created_at, modified: f.updated_at, etag: etagOf(f.id, f.updated_at, f.file_size),
      locks: locksAt(key),
    }));
  } else {
    const folder = res.type === 'folder' ? res.folder : null;
    parts.push(entryXml({
      href: hrefFor(ctx.base, segments, true), name: folder?.name ?? 'Filebox', isFolder: true,
      created: folder?.created_at ?? nowIso, modified: folder?.updated_at ?? nowIso,
      etag: folder ? etagOf(folder.id, folder.updated_at) : undefined, locks: locksAt(key),
    }));

    // Depth 1 und "infinity" listen die direkten Einträge (infinity wird wie 1 behandelt)
    if (depth !== '0') {
      const folderId = folder?.id ?? null;
      let fq = ctx.sb.from('filebox_folders').select('*').eq('owner_id', ctx.userId).is('deleted_at', null);
      let fiq = ctx.sb.from('filebox_files').select('*').eq('owner_id', ctx.userId).is('deleted_at', null);
      fq = folderId === null ? fq.is('parent_id', null) : fq.eq('parent_id', folderId);
      fiq = folderId === null ? fiq.is('folder_id', null) : fiq.eq('folder_id', folderId);
      const [{ data: subfolders }, { data: files }] = await Promise.all([fq.order('name'), fiq.order('name')]);

      const seen = new Set<string>();
      for (const sf of (subfolders ?? []) as FileboxFolder[]) {
        if (seen.has(sf.name)) continue; // doppelte Namen nur einmal zeigen
        seen.add(sf.name);
        const childSegs = [...segments, sf.name];
        parts.push(entryXml({
          href: hrefFor(ctx.base, childSegs, true), name: sf.name, isFolder: true,
          created: sf.created_at, modified: sf.updated_at, etag: etagOf(sf.id, sf.updated_at),
          locks: locksAt(pathKey(childSegs)),
        }));
      }
      for (const f of (files ?? []) as FileboxFile[]) {
        if (seen.has(f.name)) continue;
        seen.add(f.name);
        const childSegs = [...segments, f.name];
        parts.push(entryXml({
          href: hrefFor(ctx.base, childSegs, false), name: f.name, isFolder: false, size: f.file_size,
          mime: f.mime_type, created: f.created_at, modified: f.updated_at, etag: etagOf(f.id, f.updated_at, f.file_size),
          locks: locksAt(pathKey(childSegs)),
        }));
      }
    }
  }

  const xml = `<?xml version="1.0" encoding="utf-8"?>\n<D:multistatus xmlns:D="DAV:">${parts.join('')}</D:multistatus>`;
  return respond(207, xml, { 'Content-Type': 'application/xml; charset=utf-8' });
}

/**
 * PROPPATCH: Windows und macOS setzen nach dem Kopieren Zeitstempel/Attribute.
 * Wir speichern diese nicht, bestätigen sie aber, damit der Client keinen Fehler meldet.
 */
async function handleProppatch(ctx: Ctx, segments: string[]): Promise<Response> {
  const res = await resolve(ctx, segments);
  if (res.type === 'notfound') return respond(404, 'Not Found');
  const body = await ctx.req.text();
  const props = Array.from(body.matchAll(/<(?:[A-Za-z0-9_-]+:)?prop>([\s\S]*?)<\/(?:[A-Za-z0-9_-]+:)?prop>/g))
    .flatMap((m) => Array.from(m[1].matchAll(/<([A-Za-z0-9_-]+:)?([A-Za-z0-9_-]+)[\s/>]/g)).map((p) => p[2]));
  const propXml = Array.from(new Set(props)).map((p) => `<${p} xmlns="urn:schemas-microsoft-com:"/>`).join('');
  const href = hrefFor(ctx.base, segments, res.type !== 'file');
  const xml = `<?xml version="1.0" encoding="utf-8"?>\n<D:multistatus xmlns:D="DAV:"><D:response><D:href>${escapeXml(href)}</D:href><D:propstat><D:prop>${propXml}</D:prop><D:status>HTTP/1.1 200 OK</D:status></D:propstat></D:response></D:multistatus>`;
  return respond(207, xml, { 'Content-Type': 'application/xml; charset=utf-8' });
}

// ---------------------------------------------------------------------------
// GET / HEAD
// ---------------------------------------------------------------------------

async function handleGet(ctx: Ctx, segments: string[], headOnly: boolean): Promise<Response> {
  const res = await resolve(ctx, segments);
  if (res.type === 'notfound') return respond(404, 'Not Found');
  if (res.type !== 'file') {
    // Browser-Aufruf eines Ordners: kurze Info statt Fehler
    return respond(200, headOnly ? null : 'Filebox WebDAV – bitte mit einem WebDAV-Client verbinden.', {
      'Content-Type': 'text/plain; charset=utf-8',
    });
  }

  const f = res.file;
  const headers = {
    'Content-Type': f.mime_type || 'application/octet-stream',
    'Content-Length': String(f.file_size),
    'Last-Modified': new Date(f.updated_at).toUTCString(),
    'ETag': `"${etagOf(f.id, f.updated_at, f.file_size)}"`,
  };
  if (headOnly) return respond(200, null, headers);

  const { data, error } = await ctx.sb.storage.from('filebox').download(f.file_path);
  if (error || !data) return respond(500, 'Error downloading file');
  return respond(200, data.stream(), { ...headers, 'Content-Length': String(data.size) });
}

// ---------------------------------------------------------------------------
// PUT
// ---------------------------------------------------------------------------

function mimeType(filename: string): string {
  const ext = filename.split('.').pop()?.toLowerCase() ?? '';
  const types: Record<string, string> = {
    pdf: 'application/pdf', doc: 'application/msword',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    odt: 'application/vnd.oasis.opendocument.text', ods: 'application/vnd.oasis.opendocument.spreadsheet',
    txt: 'text/plain', md: 'text/markdown', csv: 'text/csv', html: 'text/html', css: 'text/css',
    js: 'application/javascript', json: 'application/json', xml: 'application/xml',
    zip: 'application/zip', '7z': 'application/x-7z-compressed', rar: 'application/vnd.rar',
    jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', svg: 'image/svg+xml',
    webp: 'image/webp', heic: 'image/heic', tif: 'image/tiff', tiff: 'image/tiff',
    mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', flac: 'audio/flac', ogg: 'audio/ogg',
    mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', mkv: 'video/x-matroska',
  };
  return types[ext] ?? 'application/octet-stream';
}

async function handlePut(ctx: Ctx, segments: string[]): Promise<Response> {
  if (segments.length === 0) return respond(405, 'Cannot PUT to root');
  const name = segments[segments.length - 1];
  if (!isValidName(name)) return respond(400, 'Ungültiger Dateiname');

  const declared = Number(ctx.req.headers.get('Content-Length') ?? '0');
  if (declared > MAX_FILE_SIZE) {
    return respond(413, TOO_LARGE);
  }

  const parent = await resolveFolder(ctx, segments.slice(0, -1));
  if (!parent.found) return respond(409, 'Parent folder not found');
  if (await findFolder(ctx, parent.id, name)) return respond(405, 'Ein Ordner mit diesem Namen existiert bereits');
  if (await isLockedFor(ctx, pathKey(segments))) return respond(423, 'Resource is locked');

  const body = new Uint8Array(await ctx.req.arrayBuffer());
  if (body.byteLength > MAX_FILE_SIZE) {
    return respond(413, TOO_LARGE);
  }
  const contentType = mimeType(name);
  const existing = await findFile(ctx, parent.id, name);
  const now = new Date().toISOString();

  if (existing) {
    // Überschreiben: neue Bytes unter neuem Pfad, dann Datensatz umhängen, alten Pfad entfernen
    const newPath = storagePath(ctx.userId, parent.id, name);
    const { error: upErr } = await ctx.sb.storage.from('filebox').upload(newPath, body, { contentType });
    if (upErr) return respond(500, `Upload failed: ${upErr.message}`);
    const { error: dbErr } = await ctx.sb
      .from('filebox_files')
      .update({ file_path: newPath, file_size: body.byteLength, mime_type: contentType, updated_at: now })
      .eq('id', existing.id);
    if (dbErr) {
      await ctx.sb.storage.from('filebox').remove([newPath]);
      return respond(500, `Upload failed: ${dbErr.message}`);
    }
    await ctx.sb.storage.from('filebox').remove([existing.file_path]);
    return respond(204);
  }

  const path = storagePath(ctx.userId, parent.id, name);
  const { error: upErr } = await ctx.sb.storage.from('filebox').upload(path, body, { contentType });
  if (upErr) return respond(500, `Upload failed: ${upErr.message}`);
  const { data: created, error: dbErr } = await ctx.sb
    .from('filebox_files')
    .insert({
      name, file_path: path, file_size: body.byteLength, mime_type: contentType,
      folder_id: parent.id, owner_id: ctx.userId,
    })
    .select('id')
    .single();
  if (dbErr) {
    await ctx.sb.storage.from('filebox').remove([path]);
    return respond(500, `Upload failed: ${dbErr.message}`);
  }
  await ctx.sb.from('filebox_activity_log').insert({
    user_id: ctx.userId, action: 'upload', item_type: 'file', item_id: created.id, item_name: name,
    details: { size: body.byteLength, via: 'webdav' },
  });
  return respond(201);
}

// ---------------------------------------------------------------------------
// DELETE (in den Papierkorb, wie in der Weboberfläche)
// ---------------------------------------------------------------------------

async function handleDelete(ctx: Ctx, segments: string[]): Promise<Response> {
  const res = await resolve(ctx, segments);
  if (res.type === 'notfound') return respond(404, 'Not Found');
  if (res.type === 'root') return respond(403, 'Cannot delete root');
  const key = pathKey(segments);
  if (await isLockedFor(ctx, key)) return respond(423, 'Resource is locked');

  const now = new Date().toISOString();
  const table = res.type === 'file' ? 'filebox_files' : 'filebox_folders';
  const item = res.type === 'file' ? res.file : res.folder;
  const { error } = await ctx.sb.from(table).update({ deleted_at: now }).eq('id', item.id);
  if (error) return respond(500, error.message);

  await ctx.sb.from('webdav_locks').delete().or(`resource_path.eq.${JSON.stringify(key)},resource_path.like.${JSON.stringify(key + '/%')}`);
  await ctx.sb.from('filebox_activity_log').insert({
    user_id: ctx.userId, action: 'delete', item_type: res.type, item_id: item.id, item_name: item.name,
    details: { via: 'webdav' },
  });
  return respond(204);
}

// ---------------------------------------------------------------------------
// MKCOL
// ---------------------------------------------------------------------------

async function handleMkcol(ctx: Ctx, segments: string[]): Promise<Response> {
  if (segments.length === 0) return respond(405, 'Root exists');
  const body = await ctx.req.text();
  if (body.length > 0) return respond(415, 'MKCOL with body not supported');
  const name = segments[segments.length - 1];
  if (!isValidName(name)) return respond(400, 'Ungültiger Ordnername');

  const parent = await resolveFolder(ctx, segments.slice(0, -1));
  if (!parent.found) return respond(409, 'Parent folder not found');
  if (await findFolder(ctx, parent.id, name) || await findFile(ctx, parent.id, name)) {
    return respond(405, 'Resource already exists');
  }

  const { data, error } = await ctx.sb
    .from('filebox_folders')
    .insert({ name, parent_id: parent.id, owner_id: ctx.userId })
    .select('id')
    .single();
  if (error) return respond(500, error.message);
  await ctx.sb.from('filebox_activity_log').insert({
    user_id: ctx.userId, action: 'create_folder', item_type: 'folder', item_id: data.id, item_name: name,
    details: { via: 'webdav' },
  });
  return respond(201);
}

// ---------------------------------------------------------------------------
// MOVE / COPY
// ---------------------------------------------------------------------------

async function isDescendant(ctx: Ctx, folderId: string, candidateId: string | null): Promise<boolean> {
  let current = candidateId;
  for (let i = 0; current && i < 256; i++) {
    if (current === folderId) return true;
    const { data } = await ctx.sb.from('filebox_folders').select('parent_id').eq('id', current).maybeSingle();
    current = data?.parent_id ?? null;
  }
  return false;
}

/** Ziel vorbereiten: Elternordner prüfen, vorhandenes Ziel bei Overwrite: T in den Papierkorb legen. */
async function prepareDestination(
  ctx: Ctx,
  srcKey: string,
  destSegs: string[],
): Promise<{ error?: Response; parentId: string | null; name: string; overwritten: boolean }> {
  const name = destSegs[destSegs.length - 1];
  const fail = (r: Response) => ({ error: r, parentId: null, name, overwritten: false });
  if (!isValidName(name)) return fail(respond(400, 'Ungültiger Name'));

  const parent = await resolveFolder(ctx, destSegs.slice(0, -1));
  if (!parent.found) return fail(respond(409, 'Destination folder not found'));

  const destKey = pathKey(destSegs);
  if (destKey === srcKey) return fail(respond(403, 'Source and destination are the same'));

  const existing = await resolve(ctx, destSegs);
  let overwritten = false;
  if (existing.type === 'file' || existing.type === 'folder') {
    const overwrite = (ctx.req.headers.get('Overwrite') ?? 'T').toUpperCase() !== 'F';
    if (!overwrite) return fail(respond(412, 'Destination exists'));
    if (await isLockedFor(ctx, destKey)) return fail(respond(423, 'Destination is locked'));
    const table = existing.type === 'file' ? 'filebox_files' : 'filebox_folders';
    const id = existing.type === 'file' ? existing.file.id : existing.folder.id;
    await ctx.sb.from(table).update({ deleted_at: new Date().toISOString() }).eq('id', id);
    overwritten = true;
  }
  return { parentId: parent.id, name, overwritten };
}

async function handleMove(ctx: Ctx, segments: string[]): Promise<Response> {
  const res = await resolve(ctx, segments);
  if (res.type === 'notfound') return respond(404, 'Not Found');
  if (res.type === 'root') return respond(403, 'Cannot move root');
  const destSegs = destinationSegments(ctx);
  if (!destSegs || destSegs.length === 0) return respond(400, 'Invalid destination');

  const srcKey = pathKey(segments);
  if (await isLockedFor(ctx, srcKey)) return respond(423, 'Resource is locked');

  if (res.type === 'folder') {
    const destParent = await resolveFolder(ctx, destSegs.slice(0, -1));
    if (destParent.found && await isDescendant(ctx, res.folder.id, destParent.id)) {
      return respond(403, 'Cannot move a folder into itself');
    }
  }

  const dest = await prepareDestination(ctx, srcKey, destSegs);
  if (dest.error) return dest.error;

  const now = new Date().toISOString();
  const { error } = res.type === 'file'
    ? await ctx.sb.from('filebox_files').update({ name: dest.name, folder_id: dest.parentId, updated_at: now }).eq('id', res.file.id)
    : await ctx.sb.from('filebox_folders').update({ name: dest.name, parent_id: dest.parentId, updated_at: now }).eq('id', res.folder.id);
  if (error) return respond(500, error.message);

  // Sperren auf den neuen Pfad umziehen
  const destKey = pathKey(destSegs);
  const locks = await activeLocks(ctx, srcKey);
  for (const l of locks) {
    await ctx.sb.from('webdav_locks').update({ resource_path: destKey + l.resource_path.slice(srcKey.length) }).eq('id', l.id);
  }

  const item = res.type === 'file' ? res.file : res.folder;
  const renamed = segments.slice(0, -1).join('/') === destSegs.slice(0, -1).join('/');
  await ctx.sb.from('filebox_activity_log').insert({
    user_id: ctx.userId, action: renamed ? 'rename' : 'move', item_type: res.type, item_id: item.id,
    item_name: dest.name, details: { from: srcKey, to: destKey, via: 'webdav' },
  });
  return respond(dest.overwritten ? 204 : 201);
}

async function copyFile(ctx: Ctx, file: FileboxFile, parentId: string | null, name: string): Promise<void> {
  const path = storagePath(ctx.userId, parentId, name);
  const { error: cpErr } = await ctx.sb.storage.from('filebox').copy(file.file_path, path);
  if (cpErr) throw cpErr;
  const { error } = await ctx.sb.from('filebox_files').insert({
    name, file_path: path, file_size: file.file_size, mime_type: file.mime_type,
    folder_id: parentId, owner_id: ctx.userId,
  });
  if (error) {
    await ctx.sb.storage.from('filebox').remove([path]);
    throw error;
  }
}

async function copyFolder(ctx: Ctx, folder: FileboxFolder, parentId: string | null, name: string, deep: boolean): Promise<void> {
  const { data: created, error } = await ctx.sb
    .from('filebox_folders')
    .insert({ name, parent_id: parentId, owner_id: ctx.userId })
    .select('id')
    .single();
  if (error) throw error;
  if (!deep) return;

  const [{ data: files }, { data: subs }] = await Promise.all([
    ctx.sb.from('filebox_files').select('*').eq('owner_id', ctx.userId).eq('folder_id', folder.id).is('deleted_at', null),
    ctx.sb.from('filebox_folders').select('*').eq('owner_id', ctx.userId).eq('parent_id', folder.id).is('deleted_at', null),
  ]);
  for (const f of (files ?? []) as FileboxFile[]) await copyFile(ctx, f, created.id, f.name);
  for (const s of (subs ?? []) as FileboxFolder[]) await copyFolder(ctx, s, created.id, s.name, true);
}

async function handleCopy(ctx: Ctx, segments: string[]): Promise<Response> {
  const res = await resolve(ctx, segments);
  if (res.type === 'notfound') return respond(404, 'Not Found');
  if (res.type === 'root') return respond(403, 'Cannot copy root');
  const destSegs = destinationSegments(ctx);
  if (!destSegs || destSegs.length === 0) return respond(400, 'Invalid destination');

  if (res.type === 'folder') {
    const destParent = await resolveFolder(ctx, destSegs.slice(0, -1));
    if (destParent.found && await isDescendant(ctx, res.folder.id, destParent.id)) {
      return respond(403, 'Cannot copy a folder into itself');
    }
  }

  const dest = await prepareDestination(ctx, pathKey(segments), destSegs);
  if (dest.error) return dest.error;

  try {
    if (res.type === 'file') {
      await copyFile(ctx, res.file, dest.parentId, dest.name);
    } else {
      const deep = (ctx.req.headers.get('Depth') ?? 'infinity') !== '0';
      await copyFolder(ctx, res.folder, dest.parentId, dest.name, deep);
    }
  } catch (err) {
    return respond(500, `Copy failed: ${err instanceof Error ? err.message : 'unknown'}`);
  }
  return respond(dest.overwritten ? 204 : 201);
}

// ---------------------------------------------------------------------------
// LOCK / UNLOCK
// ---------------------------------------------------------------------------

function parseTimeout(header: string | null): number {
  const match = header?.match(/Second-(\d+)/i);
  if (match) return Math.min(Math.max(parseInt(match[1], 10), 60), 604800);
  return header?.toLowerCase().includes('infinite') ? 604800 : 3600;
}

function lockResponse(lock: Pick<WebDavLock, 'lock_type' | 'lock_scope' | 'depth' | 'owner_info' | 'timeout_seconds' | 'lock_token'>, status: number): Response {
  const xml = `<?xml version="1.0" encoding="utf-8"?>\n<D:prop xmlns:D="DAV:">${lockDiscoveryXml([lock as WebDavLock])}</D:prop>`;
  return respond(status, xml, { 'Content-Type': 'application/xml; charset=utf-8', 'Lock-Token': `<${lock.lock_token}>` });
}

async function handleLock(ctx: Ctx, segments: string[]): Promise<Response> {
  await ctx.sb.from('webdav_locks').delete().lt('expires_at', new Date().toISOString());
  const key = pathKey(segments);
  const timeout = parseTimeout(ctx.req.headers.get('Timeout'));
  const expiresAt = new Date(Date.now() + timeout * 1000).toISOString();
  const existing = (await activeLocks(ctx)).filter((l) => l.resource_path === key);

  // Verlängerung einer eigenen Sperre
  const ifHeader = ctx.req.headers.get('If') ?? '';
  const body = await ctx.req.text();
  const refresh = existing.find((l) => l.user_id === ctx.userId && ifHeader.includes(l.lock_token));
  if (refresh && !body.trim()) {
    await ctx.sb.from('webdav_locks').update({ timeout_seconds: timeout, expires_at: expiresAt }).eq('id', refresh.id);
    return lockResponse({ ...refresh, timeout_seconds: timeout }, 200);
  }

  const scope = /<(\w+:)?shared/.test(body) ? 'shared' : 'exclusive';
  if (existing.some((l) => l.lock_scope === 'exclusive' || scope === 'exclusive')) {
    // Eigene exklusive Sperre ohne Token (z. B. nach Absturz) darf ersetzt werden
    const foreign = existing.filter((l) => l.user_id !== ctx.userId);
    if (foreign.length > 0) return respond(423, 'Resource is already locked');
    await ctx.sb.from('webdav_locks').delete().in('id', existing.map((l) => l.id));
  }

  // Sperre auf nicht vorhandene Ressource = leere Datei anlegen (RFC 4918, 9.10.4)
  let res = await resolve(ctx, segments);
  let status = 200;
  if (res.type === 'notfound') {
    if (!res.parentFound) return respond(409, 'Parent folder not found');
    const name = segments[segments.length - 1];
    if (!isValidName(name)) return respond(400, 'Ungültiger Name');
    const path = storagePath(ctx.userId, res.parentId, name);
    const { error: upErr } = await ctx.sb.storage.from('filebox').upload(path, new Uint8Array(0), { contentType: mimeType(name) });
    if (upErr) return respond(500, upErr.message);
    await ctx.sb.from('filebox_files').insert({
      name, file_path: path, file_size: 0, mime_type: mimeType(name), folder_id: res.parentId, owner_id: ctx.userId,
    });
    res = await resolve(ctx, segments);
    status = 201;
  }

  const resourceType = res.type === 'file' ? 'file' : 'folder';
  const resourceId = res.type === 'file' ? res.file.id : res.type === 'folder' ? res.folder.id : '00000000-0000-0000-0000-000000000000';
  const ownerMatch = body.match(/<(?:\w+:)?owner[^>]*>([\s\S]*?)<\/(?:\w+:)?owner>/i);
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  const lock = {
    resource_path: key,
    resource_type: resourceType,
    resource_id: resourceId,
    user_id: ctx.userId,
    lock_token: `opaquelocktoken:${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`,
    lock_scope: scope,
    lock_type: 'write',
    depth: (ctx.req.headers.get('Depth') ?? 'infinity') === '0' ? '0' : 'infinity',
    timeout_seconds: timeout,
    owner_info: ownerMatch ? ownerMatch[1].replace(/<[^>]+>/g, '').trim() || null : null,
    expires_at: expiresAt,
  };
  const { error } = await ctx.sb.from('webdav_locks').insert(lock);
  if (error) return respond(500, 'Failed to create lock');
  return lockResponse(lock, status);
}

async function handleUnlock(ctx: Ctx, segments: string[]): Promise<Response> {
  const token = ctx.req.headers.get('Lock-Token')?.replace(/^<|>$/g, '').trim();
  if (!token) return respond(400, 'Lock-Token header required');
  const { data: lock } = await ctx.sb
    .from('webdav_locks')
    .select('id, user_id, resource_path')
    .eq('lock_token', token)
    .maybeSingle();
  if (!lock || lock.resource_path !== pathKey(segments) && !pathKey(segments).startsWith(lock.resource_path + '/')) {
    return respond(409, 'Lock not found');
  }
  if (lock.user_id !== ctx.userId) return respond(403, 'Not lock owner');
  await ctx.sb.from('webdav_locks').delete().eq('id', lock.id);
  return respond(204);
}

// ---------------------------------------------------------------------------
// Einstieg
// ---------------------------------------------------------------------------

console.info('WebDAV server started');

Deno.serve(async (req: Request) => {
  const method = req.method.toUpperCase();
  if (method === 'OPTIONS') {
    return respond(200, null, { 'Allow': ALLOWED_METHODS, 'Content-Length': '0' });
  }

  const auth = await authenticate(req);
  if (!auth) {
    return respond(401, 'Unauthorized', { 'WWW-Authenticate': 'Basic realm="Filebox WebDAV", charset="UTF-8"' });
  }

  const ctx: Ctx = { sb: auth.sb, userId: auth.userId, base: clientBase(req), req };
  const segments = parsePath(new URL(req.url).pathname);

  try {
    switch (method) {
      case 'PROPFIND': return await handlePropfind(ctx, segments);
      case 'PROPPATCH': return await handleProppatch(ctx, segments);
      case 'GET': return await handleGet(ctx, segments, false);
      case 'HEAD': return await handleGet(ctx, segments, true);
      case 'PUT': return await handlePut(ctx, segments);
      case 'DELETE': return await handleDelete(ctx, segments);
      case 'MKCOL': return await handleMkcol(ctx, segments);
      case 'MOVE': return await handleMove(ctx, segments);
      case 'COPY': return await handleCopy(ctx, segments);
      case 'LOCK': return await handleLock(ctx, segments);
      case 'UNLOCK': return await handleUnlock(ctx, segments);
      default: return respond(405, 'Method not allowed', { 'Allow': ALLOWED_METHODS });
    }
  } catch (error) {
    console.error('WebDAV error:', error);
    return respond(500, 'Internal Server Error');
  }
});
