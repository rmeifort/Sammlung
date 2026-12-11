import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'OPTIONS, PROPFIND, GET, PUT, DELETE, MKCOL, MOVE, COPY, HEAD, LOCK, UNLOCK',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type, Depth, Destination, Overwrite, If, Lock-Token, Timeout',
  'DAV': '1, 2',
  'MS-Author-Via': 'DAV',
};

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
  resource_type: string;
  resource_id: string;
  user_id: string;
  lock_token: string;
  lock_scope: string;
  lock_type: string;
  depth: string;
  timeout_seconds: number;
  owner_info: string | null;
  created_at: string;
  expires_at: string;
}

// Authenticate user via Basic Auth with WebDAV token
async function authenticateUser(req: Request): Promise<{ userId: string; supabase: ReturnType<typeof createClient> } | null> {
  const authHeader = req.headers.get('Authorization');
  
  if (!authHeader || !authHeader.startsWith('Basic ')) {
    return null;
  }
  
  const base64Credentials = authHeader.slice(6);
  const credentials = atob(base64Credentials);
  const [email, token] = credentials.split(':');
  
  if (!email || !token) {
    return null;
  }
  
  // Create admin client to verify token
  const adminClient = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  );
  
  // Find the token and get user_id
  const { data: tokenData, error: tokenError } = await adminClient
    .from('webdav_tokens')
    .select('user_id, is_active')
    .eq('token', token)
    .single();
  
  if (tokenError || !tokenData || !tokenData.is_active) {
    return null;
  }
  
  // Verify email matches user
  const { data: profile } = await adminClient
    .from('profiles')
    .select('email')
    .eq('id', tokenData.user_id)
    .single();
  
  if (!profile || profile.email?.toLowerCase() !== email.toLowerCase()) {
    return null;
  }
  
  // Check filebox permissions
  const { data: permission } = await adminClient
    .from('filebox_permissions')
    .select('id')
    .eq('user_id', tokenData.user_id)
    .single();
  
  if (!permission) {
    return null;
  }
  
  // Update last_used_at
  await adminClient
    .from('webdav_tokens')
    .update({ last_used_at: new Date().toISOString() })
    .eq('token', token);
  
  return { userId: tokenData.user_id, supabase: adminClient };
}

// Parse the path from the URL - handles both /webdav and /functions/v1/webdav formats
function parsePath(url: URL): { path: string; segments: string[] } {
  let path = decodeURIComponent(url.pathname);
  
  // Handle full Supabase Edge Function path
  const fullBasePath = '/functions/v1/webdav';
  const shortBasePath = '/webdav';
  
  if (path.startsWith(fullBasePath)) {
    path = path.slice(fullBasePath.length);
  } else if (path.startsWith(shortBasePath)) {
    path = path.slice(shortBasePath.length);
  }
  
  if (!path.startsWith('/')) path = '/' + path;
  if (path !== '/' && path.endsWith('/')) path = path.slice(0, -1);
  
  const segments = path.split('/').filter(Boolean);
  return { path, segments };
}

// Get folder ID from path segments
async function getFolderIdFromPath(
  supabase: ReturnType<typeof createClient>,
  userId: string,
  segments: string[]
): Promise<{ folderId: string | null; found: boolean }> {
  if (segments.length === 0) {
    return { folderId: null, found: true }; // Root folder
  }
  
  let currentFolderId: string | null = null;
  
  for (const segment of segments) {
    let query = supabase
      .from('filebox_folders')
      .select('id')
      .eq('owner_id', userId)
      .eq('name', segment)
      .is('deleted_at', null);
    
    // Use .is() for null, .eq() for non-null
    if (currentFolderId === null) {
      query = query.is('parent_id', null);
    } else {
      query = query.eq('parent_id', currentFolderId);
    }
    
    const { data: folder } = await query.single();
    
    if (!folder) {
      return { folderId: null, found: false };
    }
    
    currentFolderId = folder.id;
  }
  
  return { folderId: currentFolderId, found: true };
}

// Check if path is a file or folder
async function getResourceInfo(
  supabase: ReturnType<typeof createClient>,
  userId: string,
  segments: string[]
): Promise<{ type: 'file' | 'folder' | 'notfound'; resource: FileboxFile | FileboxFolder | null }> {
  if (segments.length === 0) {
    return { type: 'folder', resource: null }; // Root
  }
  
  const parentSegments = segments.slice(0, -1);
  const resourceName = segments[segments.length - 1];
  
  const { folderId: parentFolderId, found: parentFound } = await getFolderIdFromPath(supabase, userId, parentSegments);
  
  if (!parentFound) {
    return { type: 'notfound', resource: null };
  }
  
  // Check if it's a folder - use .is() for null, .eq() for non-null
  let folderQuery = supabase
    .from('filebox_folders')
    .select('*')
    .eq('owner_id', userId)
    .eq('name', resourceName)
    .is('deleted_at', null);
  
  if (parentFolderId === null) {
    folderQuery = folderQuery.is('parent_id', null);
  } else {
    folderQuery = folderQuery.eq('parent_id', parentFolderId);
  }
  
  const { data: folder } = await folderQuery.single();
  
  if (folder) {
    return { type: 'folder', resource: folder };
  }
  
  // Check if it's a file - use .is() for null, .eq() for non-null
  let fileQuery = supabase
    .from('filebox_files')
    .select('*')
    .eq('owner_id', userId)
    .eq('name', resourceName)
    .is('deleted_at', null);
  
  if (parentFolderId === null) {
    fileQuery = fileQuery.is('folder_id', null);
  } else {
    fileQuery = fileQuery.eq('folder_id', parentFolderId);
  }
  
  const { data: file } = await fileQuery.single();
  
  if (file) {
    return { type: 'file', resource: file };
  }
  
  return { type: 'notfound', resource: null };
}

// Generate lock token
function generateLockToken(): string {
  const array = new Uint8Array(16);
  crypto.getRandomValues(array);
  const hex = Array.from(array).map(b => b.toString(16).padStart(2, '0')).join('');
  return `opaquelocktoken:${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

// Parse timeout header
function parseTimeout(timeoutHeader: string | null): number {
  if (!timeoutHeader) return 3600; // Default 1 hour
  
  const match = timeoutHeader.match(/Second-(\d+)/i);
  if (match) {
    const seconds = parseInt(match[1], 10);
    return Math.min(seconds, 604800); // Max 1 week
  }
  
  if (timeoutHeader.toLowerCase() === 'infinite') {
    return 604800; // Max 1 week for "infinite"
  }
  
  return 3600;
}

// Clean up expired locks
async function cleanupExpiredLocks(supabase: ReturnType<typeof createClient>): Promise<void> {
  await supabase
    .from('webdav_locks')
    .delete()
    .lt('expires_at', new Date().toISOString());
}

// Generate XML for a single resource
function generateResourceXml(href: string, isFolder: boolean, name: string, size: number, modified: string, mimeType?: string, locks?: WebDavLock[]): string {
  const modifiedDate = new Date(modified).toUTCString();
  
  let lockDiscoveryXml = '';
  if (locks && locks.length > 0) {
    const activeLocksXml = locks.map(lock => `
          <D:activelock>
            <D:locktype><D:${lock.lock_type}/></D:locktype>
            <D:lockscope><D:${lock.lock_scope}/></D:lockscope>
            <D:depth>${lock.depth}</D:depth>
            <D:owner>${lock.owner_info ? escapeXml(lock.owner_info) : ''}</D:owner>
            <D:timeout>Second-${lock.timeout_seconds}</D:timeout>
            <D:locktoken>
              <D:href>${escapeXml(lock.lock_token)}</D:href>
            </D:locktoken>
          </D:activelock>`).join('');
    lockDiscoveryXml = `<D:lockdiscovery>${activeLocksXml}
            </D:lockdiscovery>`;
  } else {
    lockDiscoveryXml = '<D:lockdiscovery/>';
  }
  
  // Supported lock types
  const supportedLockXml = `
            <D:supportedlock>
              <D:lockentry>
                <D:lockscope><D:exclusive/></D:lockscope>
                <D:locktype><D:write/></D:locktype>
              </D:lockentry>
              <D:lockentry>
                <D:lockscope><D:shared/></D:lockscope>
                <D:locktype><D:write/></D:locktype>
              </D:lockentry>
            </D:supportedlock>`;
  
  if (isFolder) {
    return `
      <D:response>
        <D:href>${escapeXml(href)}</D:href>
        <D:propstat>
          <D:prop>
            <D:displayname>${escapeXml(name)}</D:displayname>
            <D:resourcetype><D:collection/></D:resourcetype>
            <D:getlastmodified>${modifiedDate}</D:getlastmodified>
            ${lockDiscoveryXml}
            ${supportedLockXml}
          </D:prop>
          <D:status>HTTP/1.1 200 OK</D:status>
        </D:propstat>
      </D:response>`;
  } else {
    return `
      <D:response>
        <D:href>${escapeXml(href)}</D:href>
        <D:propstat>
          <D:prop>
            <D:displayname>${escapeXml(name)}</D:displayname>
            <D:resourcetype/>
            <D:getcontentlength>${size}</D:getcontentlength>
            <D:getcontenttype>${escapeXml(mimeType || 'application/octet-stream')}</D:getcontenttype>
            <D:getlastmodified>${modifiedDate}</D:getlastmodified>
            ${lockDiscoveryXml}
            ${supportedLockXml}
          </D:prop>
          <D:status>HTTP/1.1 200 OK</D:status>
        </D:propstat>
      </D:response>`;
  }
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

// Get locks for a resource
async function getLocksForResource(
  supabase: ReturnType<typeof createClient>,
  resourcePath: string
): Promise<WebDavLock[]> {
  const { data: locks } = await supabase
    .from('webdav_locks')
    .select('*')
    .eq('resource_path', resourcePath)
    .gt('expires_at', new Date().toISOString());
  
  return (locks || []) as WebDavLock[];
}

// Handle PROPFIND
async function handlePropfind(
  supabase: ReturnType<typeof createClient>,
  userId: string,
  path: string,
  segments: string[],
  depth: string
): Promise<Response> {
  // Clean up expired locks first
  await cleanupExpiredLocks(supabase);
  
  const { type, resource } = await getResourceInfo(supabase, userId, segments);
  
  if (type === 'notfound') {
    return new Response('Not Found', { status: 404, headers: corsHeaders });
  }
  
  const basePath = '/webdav';
  let xmlResponses = '';
  
  if (type === 'file') {
    const file = resource as FileboxFile;
    const locks = await getLocksForResource(supabase, path);
    xmlResponses = generateResourceXml(
      basePath + path,
      false,
      file.name,
      file.file_size,
      file.updated_at,
      file.mime_type || undefined,
      locks
    );
  } else {
    // It's a folder (or root)
    const folder = resource as FileboxFolder | null;
    const folderId = folder?.id || null;
    const folderName = folder?.name || 'Filebox';
    const folderModified = folder?.updated_at || new Date().toISOString();
    
    const folderLocks = await getLocksForResource(supabase, path);
    
    // Add the folder itself
    xmlResponses = generateResourceXml(
      basePath + (path === '/' ? '/' : path + '/'),
      true,
      folderName,
      0,
      folderModified,
      undefined,
      folderLocks
    );
    
    // If depth is not 0, list contents
    if (depth !== '0') {
      // Get subfolders - use .is() for null, .eq() for non-null
      let subfoldersQuery = supabase
        .from('filebox_folders')
        .select('*')
        .eq('owner_id', userId)
        .is('deleted_at', null);
      
      if (folderId === null) {
        subfoldersQuery = subfoldersQuery.is('parent_id', null);
      } else {
        subfoldersQuery = subfoldersQuery.eq('parent_id', folderId);
      }
      
      const { data: subfolders } = await subfoldersQuery.order('name');
      
      for (const subfolder of (subfolders || [])) {
        const subPath = path === '/' ? `/${subfolder.name}` : `${path}/${subfolder.name}`;
        const subLocks = await getLocksForResource(supabase, subPath);
        xmlResponses += generateResourceXml(
          basePath + subPath + '/',
          true,
          subfolder.name,
          0,
          subfolder.updated_at,
          undefined,
          subLocks
        );
      }
      
      // Get files - use .is() for null, .eq() for non-null
      let filesQuery = supabase
        .from('filebox_files')
        .select('*')
        .eq('owner_id', userId)
        .is('deleted_at', null);
      
      if (folderId === null) {
        filesQuery = filesQuery.is('folder_id', null);
      } else {
        filesQuery = filesQuery.eq('folder_id', folderId);
      }
      
      const { data: files } = await filesQuery.order('name');
      
      for (const file of (files || [])) {
        const filePath = path === '/' ? `/${file.name}` : `${path}/${file.name}`;
        const fileLocks = await getLocksForResource(supabase, filePath);
        xmlResponses += generateResourceXml(
          basePath + filePath,
          false,
          file.name,
          file.file_size,
          file.updated_at,
          file.mime_type || undefined,
          fileLocks
        );
      }
    }
  }
  
  const xml = `<?xml version="1.0" encoding="utf-8"?>
<D:multistatus xmlns:D="DAV:">${xmlResponses}
</D:multistatus>`;
  
  return new Response(xml, {
    status: 207,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/xml; charset=utf-8',
    },
  });
}

// Handle GET - Download file
async function handleGet(
  supabase: ReturnType<typeof createClient>,
  userId: string,
  segments: string[]
): Promise<Response> {
  const { type, resource } = await getResourceInfo(supabase, userId, segments);
  
  if (type === 'notfound') {
    return new Response('Not Found', { status: 404, headers: corsHeaders });
  }
  
  if (type === 'folder') {
    return new Response('Cannot GET a folder', { status: 400, headers: corsHeaders });
  }
  
  const file = resource as FileboxFile;
  
  // Download from storage
  const { data, error } = await supabase.storage
    .from('filebox')
    .download(file.file_path);
  
  if (error || !data) {
    return new Response('Error downloading file', { status: 500, headers: corsHeaders });
  }
  
  return new Response(data, {
    status: 200,
    headers: {
      ...corsHeaders,
      'Content-Type': file.mime_type || 'application/octet-stream',
      'Content-Length': file.file_size.toString(),
      'Content-Disposition': `attachment; filename="${encodeURIComponent(file.name)}"`,
    },
  });
}

// Handle PUT - Upload file
// Note: Large file uploads (>100MB) may fail due to Edge Function limits.
// For larger files, use the web interface which supports up to 1GB.
async function handlePut(
  supabase: ReturnType<typeof createClient>,
  userId: string,
  path: string,
  segments: string[],
  body: Uint8Array,
  req: Request
): Promise<Response> {
  if (segments.length === 0) {
    return new Response('Cannot upload to root', { status: 400, headers: corsHeaders });
  }
  
  const fileName = segments[segments.length - 1];
  const parentSegments = segments.slice(0, -1);
  const fileSize = body.byteLength;
  
  // Log upload attempt for debugging
  console.log(`PUT: Uploading ${fileName} (${fileSize} bytes) to ${path}`);
  
  // Check file size limit (200MB practical maximum for Edge Functions with timeout safety)
  const MAX_FILE_SIZE = 200 * 1024 * 1024; // 200MB
  if (fileSize > MAX_FILE_SIZE) {
    console.error(`File too large: ${fileSize} bytes (max: ${MAX_FILE_SIZE})`);
    return new Response(
      `Datei zu groß. WebDAV-Maximum: 200 MB. Ihre Datei: ${(fileSize / 1024 / 1024).toFixed(1)} MB. Für größere Dateien die Web-Oberfläche nutzen (bis 1 GB).`,
      { status: 413, headers: corsHeaders }
    );
  }
  
  const { folderId: parentFolderId, found: parentFound } = await getFolderIdFromPath(supabase, userId, parentSegments);
  
  if (!parentFound) {
    return new Response('Parent folder not found', { status: 409, headers: corsHeaders });
  }
  
  // Check for locks on existing file
  const { type } = await getResourceInfo(supabase, userId, segments);
  if (type === 'file') {
    const locks = await getLocksForResource(supabase, path);
    if (locks.length > 0) {
      // Check if request has the lock token
      const ifHeader = req.headers.get('If');
      const hasValidToken = locks.some(lock => 
        ifHeader && ifHeader.includes(lock.lock_token) && lock.user_id === userId
      );
      if (!hasValidToken) {
        return new Response('Resource is locked', { status: 423, headers: corsHeaders });
      }
    }
  }
  
  // Check if file already exists
  const { data: existingFile } = await supabase
    .from('filebox_files')
    .select('id, file_path')
    .eq('owner_id', userId)
    .eq('name', fileName)
    .is('folder_id', parentFolderId)
    .is('deleted_at', null)
    .single();
  
  const mimeType = getMimeType(fileName);
  
  try {
    if (existingFile) {
      // Update existing file - use Uint8Array directly (no Blob wrapper)
      const { error: uploadError } = await supabase.storage
        .from('filebox')
        .update(existingFile.file_path, body, { 
          contentType: mimeType,
          upsert: true
        });
      
      if (uploadError) {
        console.error('Upload error (update):', uploadError);
        return new Response(`Upload failed: ${uploadError.message}`, { status: 500, headers: corsHeaders });
      }
      
      await supabase
        .from('filebox_files')
        .update({
          file_size: fileSize,
          mime_type: mimeType,
          updated_at: new Date().toISOString(),
        })
        .eq('id', existingFile.id);
      
      console.log(`PUT: Updated ${fileName} successfully`);
      return new Response('', { status: 204, headers: corsHeaders });
    } else {
      // Create new file - use Uint8Array directly (no Blob wrapper)
      const storagePath = `${userId}/${crypto.randomUUID()}-${fileName}`;
      
      const { error: uploadError } = await supabase.storage
        .from('filebox')
        .upload(storagePath, body, { contentType: mimeType });
      
      if (uploadError) {
        console.error('Upload error (create):', uploadError);
        return new Response(`Upload failed: ${uploadError.message}`, { status: 500, headers: corsHeaders });
      }
      
      await supabase
        .from('filebox_files')
        .insert({
          name: fileName,
          file_path: storagePath,
          file_size: fileSize,
          mime_type: mimeType,
          folder_id: parentFolderId,
          owner_id: userId,
        });
      
      console.log(`PUT: Created ${fileName} successfully`);
      return new Response('', { status: 201, headers: corsHeaders });
    }
  } catch (err) {
    console.error('PUT error:', err);
    return new Response(
      `Upload failed: ${err instanceof Error ? err.message : 'Unknown error'}`,
      { status: 500, headers: corsHeaders }
    );
  }
}

// Handle DELETE
async function handleDelete(
  supabase: ReturnType<typeof createClient>,
  userId: string,
  path: string,
  segments: string[],
  req: Request
): Promise<Response> {
  const { type, resource } = await getResourceInfo(supabase, userId, segments);
  
  if (type === 'notfound') {
    return new Response('Not Found', { status: 404, headers: corsHeaders });
  }
  
  // Check for locks
  const locks = await getLocksForResource(supabase, path);
  if (locks.length > 0) {
    const ifHeader = req.headers.get('If');
    const hasValidToken = locks.some(lock => 
      ifHeader && ifHeader.includes(lock.lock_token) && lock.user_id === userId
    );
    if (!hasValidToken) {
      return new Response('Resource is locked', { status: 423, headers: corsHeaders });
    }
  }
  
  if (type === 'file') {
    const file = resource as FileboxFile;
    
    // Soft delete
    await supabase
      .from('filebox_files')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', file.id);
    
    // Remove any locks
    await supabase
      .from('webdav_locks')
      .delete()
      .eq('resource_path', path);
  } else {
    const folder = resource as FileboxFolder;
    
    // Soft delete folder and contents
    await supabase
      .from('filebox_folders')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', folder.id);
    
    await supabase
      .from('filebox_files')
      .update({ deleted_at: new Date().toISOString() })
      .eq('folder_id', folder.id);
    
    // Remove any locks on the folder and its contents
    await supabase
      .from('webdav_locks')
      .delete()
      .like('resource_path', `${path}%`);
  }
  
  return new Response('', { status: 204, headers: corsHeaders });
}

// Handle MKCOL - Create folder
async function handleMkcol(
  supabase: ReturnType<typeof createClient>,
  userId: string,
  segments: string[]
): Promise<Response> {
  if (segments.length === 0) {
    return new Response('Cannot create root folder', { status: 405, headers: corsHeaders });
  }
  
  const folderName = segments[segments.length - 1];
  const parentSegments = segments.slice(0, -1);
  
  const { folderId: parentFolderId, found: parentFound } = await getFolderIdFromPath(supabase, userId, parentSegments);
  
  if (!parentFound) {
    return new Response('Parent folder not found', { status: 409, headers: corsHeaders });
  }
  
  // Check if folder already exists
  const { data: existingFolder } = await supabase
    .from('filebox_folders')
    .select('id')
    .eq('owner_id', userId)
    .eq('name', folderName)
    .is('parent_id', parentFolderId)
    .is('deleted_at', null)
    .single();
  
  if (existingFolder) {
    return new Response('Folder already exists', { status: 405, headers: corsHeaders });
  }
  
  await supabase
    .from('filebox_folders')
    .insert({
      name: folderName,
      parent_id: parentFolderId,
      owner_id: userId,
    });
  
  return new Response('', { status: 201, headers: corsHeaders });
}

// Handle MOVE
async function handleMove(
  supabase: ReturnType<typeof createClient>,
  userId: string,
  path: string,
  segments: string[],
  destination: string,
  req: Request
): Promise<Response> {
  console.log('MOVE request:', { path, destination });
  
  const { type, resource } = await getResourceInfo(supabase, userId, segments);
  
  if (type === 'notfound') {
    console.log('MOVE: Source not found');
    return new Response('Not Found', { status: 404, headers: corsHeaders });
  }
  
  // Check for locks
  const locks = await getLocksForResource(supabase, path);
  if (locks.length > 0) {
    const ifHeader = req.headers.get('If');
    const hasValidToken = locks.some(lock => 
      ifHeader && ifHeader.includes(lock.lock_token) && lock.user_id === userId
    );
    if (!hasValidToken) {
      return new Response('Resource is locked', { status: 423, headers: corsHeaders });
    }
  }
  
  // Parse destination - handle both full URLs and relative paths
  let destUrl: URL;
  try {
    // Try parsing as full URL first
    destUrl = new URL(destination);
  } catch {
    // If that fails, treat as relative path and construct URL
    const reqUrl = new URL(req.url);
    destUrl = new URL(destination, reqUrl.origin);
  }
  
  const { path: destPath, segments: destSegments } = parsePath(destUrl);
  console.log('MOVE parsed destination:', { destPath, destSegments });
  
  if (destSegments.length === 0) {
    console.log('MOVE: Invalid destination - no segments');
    return new Response('Invalid destination', { status: 400, headers: corsHeaders });
  }
  
  const newName = destSegments[destSegments.length - 1];
  const destParentSegments = destSegments.slice(0, -1);
  
  const { folderId: destParentFolderId, found: destParentFound } = await getFolderIdFromPath(supabase, userId, destParentSegments);
  
  if (!destParentFound) {
    console.log('MOVE: Destination parent folder not found');
    return new Response('Destination folder not found', { status: 409, headers: corsHeaders });
  }
  
  console.log('MOVE executing:', { type, newName, destParentFolderId });
  
  if (type === 'file') {
    const file = resource as FileboxFile;
    await supabase
      .from('filebox_files')
      .update({
        name: newName,
        folder_id: destParentFolderId,
        updated_at: new Date().toISOString(),
      })
      .eq('id', file.id);
    
    // Update lock paths
    await supabase
      .from('webdav_locks')
      .update({ resource_path: destPath })
      .eq('resource_path', path);
  } else {
    const folder = resource as FileboxFolder;
    if (!folder || !folder.id) {
      console.log('MOVE: Folder resource is null or has no id');
      return new Response('Cannot move root folder', { status: 400, headers: corsHeaders });
    }
    
    const { error: updateError } = await supabase
      .from('filebox_folders')
      .update({
        name: newName,
        parent_id: destParentFolderId,
        updated_at: new Date().toISOString(),
      })
      .eq('id', folder.id);
    
    if (updateError) {
      console.error('MOVE folder update error:', updateError);
      return new Response('Failed to move folder', { status: 500, headers: corsHeaders });
    }
    
    console.log('MOVE: Folder renamed successfully to', newName);
    
    // Update lock paths for folder and contents
    const { data: oldLocks } = await supabase
      .from('webdav_locks')
      .select('id, resource_path')
      .like('resource_path', `${path}%`);
    
    for (const lock of (oldLocks || [])) {
      const newPath = lock.resource_path.replace(path, destPath);
      await supabase
        .from('webdav_locks')
        .update({ resource_path: newPath })
        .eq('id', lock.id);
    }
  }
  
  return new Response('', { status: 201, headers: corsHeaders });
}

// Handle COPY
async function handleCopy(
  supabase: ReturnType<typeof createClient>,
  userId: string,
  segments: string[],
  destination: string
): Promise<Response> {
  const { type, resource } = await getResourceInfo(supabase, userId, segments);
  
  if (type === 'notfound') {
    return new Response('Not Found', { status: 404, headers: corsHeaders });
  }
  
  if (type === 'folder') {
    return new Response('Folder copy not supported', { status: 501, headers: corsHeaders });
  }
  
  const file = resource as FileboxFile;
  
  // Parse destination
  const destUrl = new URL(destination);
  const { segments: destSegments } = parsePath(destUrl);
  
  if (destSegments.length === 0) {
    return new Response('Invalid destination', { status: 400, headers: corsHeaders });
  }
  
  const newName = destSegments[destSegments.length - 1];
  const destParentSegments = destSegments.slice(0, -1);
  
  const { folderId: destParentFolderId, found: destParentFound } = await getFolderIdFromPath(supabase, userId, destParentSegments);
  
  if (!destParentFound) {
    return new Response('Destination folder not found', { status: 409, headers: corsHeaders });
  }
  
  // Download and re-upload file
  const { data: fileData } = await supabase.storage
    .from('filebox')
    .download(file.file_path);
  
  if (!fileData) {
    return new Response('Error copying file', { status: 500, headers: corsHeaders });
  }
  
  const newStoragePath = `${userId}/${crypto.randomUUID()}-${newName}`;
  
  await supabase.storage
    .from('filebox')
    .upload(newStoragePath, fileData, { contentType: file.mime_type || 'application/octet-stream' });
  
  await supabase
    .from('filebox_files')
    .insert({
      name: newName,
      file_path: newStoragePath,
      file_size: file.file_size,
      mime_type: file.mime_type,
      folder_id: destParentFolderId,
      owner_id: userId,
    });
  
  return new Response('', { status: 201, headers: corsHeaders });
}

// Handle LOCK
async function handleLock(
  supabase: ReturnType<typeof createClient>,
  userId: string,
  path: string,
  segments: string[],
  req: Request
): Promise<Response> {
  // Clean up expired locks first
  await cleanupExpiredLocks(supabase);
  
  const { type, resource } = await getResourceInfo(supabase, userId, segments);
  
  if (type === 'notfound') {
    return new Response('Not Found', { status: 404, headers: corsHeaders });
  }
  
  const resourceId = type === 'file' 
    ? (resource as FileboxFile).id 
    : (resource as FileboxFolder)?.id || 'root';
  
  // Check for existing conflicting locks
  const existingLocks = await getLocksForResource(supabase, path);
  const hasExclusiveLock = existingLocks.some(l => l.lock_scope === 'exclusive' && l.user_id !== userId);
  if (hasExclusiveLock) {
    return new Response('Resource is already locked', { status: 423, headers: corsHeaders });
  }
  
  // Check if this is a lock refresh
  const ifHeader = req.headers.get('If');
  if (ifHeader) {
    const existingLock = existingLocks.find(l => 
      ifHeader.includes(l.lock_token) && l.user_id === userId
    );
    
    if (existingLock) {
      // Refresh the lock
      const timeoutSeconds = parseTimeout(req.headers.get('Timeout'));
      const newExpiry = new Date(Date.now() + timeoutSeconds * 1000).toISOString();
      
      await supabase
        .from('webdav_locks')
        .update({
          timeout_seconds: timeoutSeconds,
          expires_at: newExpiry,
        })
        .eq('id', existingLock.id);
      
      const xml = `<?xml version="1.0" encoding="utf-8"?>
<D:prop xmlns:D="DAV:">
  <D:lockdiscovery>
    <D:activelock>
      <D:locktype><D:${existingLock.lock_type}/></D:locktype>
      <D:lockscope><D:${existingLock.lock_scope}/></D:lockscope>
      <D:depth>${existingLock.depth}</D:depth>
      <D:owner>${existingLock.owner_info ? escapeXml(existingLock.owner_info) : ''}</D:owner>
      <D:timeout>Second-${timeoutSeconds}</D:timeout>
      <D:locktoken>
        <D:href>${escapeXml(existingLock.lock_token)}</D:href>
      </D:locktoken>
    </D:activelock>
  </D:lockdiscovery>
</D:prop>`;
      
      return new Response(xml, {
        status: 200,
        headers: {
          ...corsHeaders,
          'Content-Type': 'application/xml; charset=utf-8',
          'Lock-Token': `<${existingLock.lock_token}>`,
        },
      });
    }
  }
  
  // Parse lock request body
  let lockScope = 'exclusive';
  let lockType = 'write';
  let ownerInfo = '';
  
  const body = await req.text();
  if (body) {
    // Simple XML parsing for lock info
    if (body.includes('<D:shared') || body.includes('<shared')) {
      lockScope = 'shared';
    }
    
    // Extract owner info
    const ownerMatch = body.match(/<D:owner[^>]*>([\s\S]*?)<\/D:owner>/i) ||
                       body.match(/<owner[^>]*>([\s\S]*?)<\/owner>/i);
    if (ownerMatch) {
      ownerInfo = ownerMatch[1].replace(/<[^>]+>/g, '').trim();
    }
  }
  
  const depth = req.headers.get('Depth') || '0';
  const timeoutSeconds = parseTimeout(req.headers.get('Timeout'));
  const lockToken = generateLockToken();
  const expiresAt = new Date(Date.now() + timeoutSeconds * 1000).toISOString();
  
  // Create the lock
  const { error: insertError } = await supabase
    .from('webdav_locks')
    .insert({
      resource_path: path,
      resource_type: type,
      resource_id: resourceId,
      user_id: userId,
      lock_token: lockToken,
      lock_scope: lockScope,
      lock_type: lockType,
      depth: depth === 'infinity' ? 'infinity' : '0',
      timeout_seconds: timeoutSeconds,
      owner_info: ownerInfo || null,
      expires_at: expiresAt,
    });
  
  if (insertError) {
    console.error('Failed to create lock:', insertError);
    return new Response('Failed to create lock', { status: 500, headers: corsHeaders });
  }
  
  const xml = `<?xml version="1.0" encoding="utf-8"?>
<D:prop xmlns:D="DAV:">
  <D:lockdiscovery>
    <D:activelock>
      <D:locktype><D:${lockType}/></D:locktype>
      <D:lockscope><D:${lockScope}/></D:lockscope>
      <D:depth>${depth === 'infinity' ? 'infinity' : '0'}</D:depth>
      <D:owner>${ownerInfo ? escapeXml(ownerInfo) : ''}</D:owner>
      <D:timeout>Second-${timeoutSeconds}</D:timeout>
      <D:locktoken>
        <D:href>${escapeXml(lockToken)}</D:href>
      </D:locktoken>
    </D:activelock>
  </D:lockdiscovery>
</D:prop>`;
  
  return new Response(xml, {
    status: 200,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/xml; charset=utf-8',
      'Lock-Token': `<${lockToken}>`,
    },
  });
}

// Handle UNLOCK
async function handleUnlock(
  supabase: ReturnType<typeof createClient>,
  userId: string,
  path: string,
  req: Request
): Promise<Response> {
  const lockTokenHeader = req.headers.get('Lock-Token');
  
  if (!lockTokenHeader) {
    return new Response('Lock-Token header required', { status: 400, headers: corsHeaders });
  }
  
  // Extract token from header (format: <opaquelocktoken:...>)
  const lockToken = lockTokenHeader.replace(/^<|>$/g, '');
  
  // Find and delete the lock
  const { data: lock, error: selectError } = await supabase
    .from('webdav_locks')
    .select('id, user_id')
    .eq('lock_token', lockToken)
    .eq('resource_path', path)
    .single();
  
  if (selectError || !lock) {
    return new Response('Lock not found', { status: 409, headers: corsHeaders });
  }
  
  // Verify ownership
  if (lock.user_id !== userId) {
    return new Response('Not lock owner', { status: 403, headers: corsHeaders });
  }
  
  // Delete the lock
  await supabase
    .from('webdav_locks')
    .delete()
    .eq('id', lock.id);
  
  return new Response('', { status: 204, headers: corsHeaders });
}

// Simple MIME type detection
function getMimeType(filename: string): string {
  const ext = filename.split('.').pop()?.toLowerCase();
  const mimeTypes: Record<string, string> = {
    'pdf': 'application/pdf',
    'doc': 'application/msword',
    'docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'xls': 'application/vnd.ms-excel',
    'xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'ppt': 'application/vnd.ms-powerpoint',
    'pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'txt': 'text/plain',
    'html': 'text/html',
    'css': 'text/css',
    'js': 'application/javascript',
    'json': 'application/json',
    'xml': 'application/xml',
    'zip': 'application/zip',
    'jpg': 'image/jpeg',
    'jpeg': 'image/jpeg',
    'png': 'image/png',
    'gif': 'image/gif',
    'svg': 'image/svg+xml',
    'webp': 'image/webp',
    'mp3': 'audio/mpeg',
    'wav': 'audio/wav',
    'mp4': 'video/mp4',
    'webm': 'video/webm',
    'mov': 'video/quicktime',
  };
  return mimeTypes[ext || ''] || 'application/octet-stream';
}

console.info('WebDAV server started');

Deno.serve(async (req: Request) => {
  const method = req.method.toUpperCase();
  const url = new URL(req.url);
  const { path, segments } = parsePath(url);
  
  // Handle OPTIONS (CORS + WebDAV capability discovery)
  if (method === 'OPTIONS') {
    return new Response(null, {
      status: 200,
      headers: {
        ...corsHeaders,
        'Allow': 'OPTIONS, PROPFIND, GET, PUT, DELETE, MKCOL, MOVE, COPY, HEAD, LOCK, UNLOCK',
      },
    });
  }
  
  // Authenticate
  const auth = await authenticateUser(req);
  
  if (!auth) {
    return new Response('Unauthorized', {
      status: 401,
      headers: {
        ...corsHeaders,
        'WWW-Authenticate': 'Basic realm="Filebox WebDAV"',
      },
    });
  }
  
  const { userId, supabase } = auth;
  
  try {
    switch (method) {
      case 'PROPFIND': {
        const depth = req.headers.get('Depth') || '1';
        return await handlePropfind(supabase, userId, path, segments, depth);
      }
      
      case 'GET':
      case 'HEAD': {
        const response = await handleGet(supabase, userId, segments);
        if (method === 'HEAD') {
          return new Response(null, {
            status: response.status,
            headers: response.headers,
          });
        }
        return response;
      }
      
      case 'PUT': {
        const arrayBuffer = await req.arrayBuffer();
        const body = new Uint8Array(arrayBuffer);
        return await handlePut(supabase, userId, path, segments, body, req);
      }
      
      case 'DELETE': {
        return await handleDelete(supabase, userId, path, segments, req);
      }
      
      case 'MKCOL': {
        return await handleMkcol(supabase, userId, segments);
      }
      
      case 'MOVE': {
        const destination = req.headers.get('Destination');
        if (!destination) {
          return new Response('Destination header required', { status: 400, headers: corsHeaders });
        }
        return await handleMove(supabase, userId, path, segments, destination, req);
      }
      
      case 'COPY': {
        const destination = req.headers.get('Destination');
        if (!destination) {
          return new Response('Destination header required', { status: 400, headers: corsHeaders });
        }
        return await handleCopy(supabase, userId, segments, destination);
      }
      
      case 'LOCK': {
        return await handleLock(supabase, userId, path, segments, req);
      }
      
      case 'UNLOCK': {
        return await handleUnlock(supabase, userId, path, req);
      }
      
      default:
        return new Response('Method not allowed', { status: 405, headers: corsHeaders });
    }
  } catch (error) {
    console.error('WebDAV error:', error);
    return new Response('Internal Server Error', { status: 500, headers: corsHeaders });
  }
});
