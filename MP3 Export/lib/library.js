// Verwaltung der exportierten Playlists im OneDrive-Ordner "MP3 Export".
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';

export const MANIFEST = '.playlist.json';
export const COVER_DIR = '.covers';

function defaultExportDir() {
  const cloud = path.join(os.homedir(), 'Library', 'CloudStorage');
  return path.join(cloud, 'OneDrive-Persönlich', 'Musik', 'MP3 Export');
}

export const EXPORT_DIR = process.env.MP3_EXPORT_DIR || defaultExportDir();

export function sanitize(name, max = 120) {
  const clean = String(name || '')
    .normalize('NFC')
    .replace(/[\/\\:*?"<>|\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[.\s]+|[.\s]+$/g, '')
    .trim();
  return (clean || 'Unbenannt').slice(0, max).trim();
}

export async function readManifest(folder) {
  try {
    const raw = await fs.readFile(path.join(EXPORT_DIR, folder, MANIFEST), 'utf8');
    return { folder, ...JSON.parse(raw) };
  } catch {
    return null;
  }
}

export async function writeManifest(folder, manifest) {
  const { folder: _ignored, ...data } = manifest;
  const file = path.join(EXPORT_DIR, folder, MANIFEST);
  await fs.writeFile(file + '.tmp', JSON.stringify(data, null, 2));
  await fs.rename(file + '.tmp', file);
  await writePlaylistFile(folder, data);
}

/**
 * Schreibt "<Ordner>.m3u8" mit den Titeln in Playlist-Reihenfolge (relative Pfade, UTF-8),
 * damit Autoradios, VLC, Android-Player usw. die Reihenfolge kennen.
 */
async function writePlaylistFile(folder, manifest) {
  const dir = path.join(EXPORT_DIR, folder);
  const target = `${folder}.m3u8`;
  for (const f of await fs.readdir(dir)) {
    if (f.toLowerCase().endsWith('.m3u8') && f !== target) await fs.rm(path.join(dir, f), { force: true }); // nach Umbenennung
  }
  const lines = ['#EXTM3U', `#PLAYLIST:${manifest.name}`];
  for (const t of manifest.tracks) {
    lines.push(`#EXTINF:${Math.round(t.duration || -1)},${t.artist} - ${t.title}`, t.file);
  }
  await fs.writeFile(path.join(dir, target), lines.join('\n') + '\n');
}

/** Alle exportierten Playlists (Ordner mit Manifest). */
export async function listExports() {
  await fs.mkdir(EXPORT_DIR, { recursive: true });
  const entries = await fs.readdir(EXPORT_DIR, { withFileTypes: true });
  const out = [];
  for (const e of entries) {
    if (!e.isDirectory()) continue;
    const m = await readManifest(e.name);
    if (m) out.push(m);
  }
  out.sort((a, b) => a.name.localeCompare(b.name, 'de'));
  return out;
}

export async function findExportByPlaylistId(playlistId) {
  return (await listExports()).find((m) => m.playlistId === playlistId) || null;
}

/** Löst einen Pfad innerhalb des Export-Ordners auf und verhindert Ausbrüche ("../"). */
export function safePath(...parts) {
  const full = path.resolve(EXPORT_DIR, ...parts);
  if (full !== EXPORT_DIR && !full.startsWith(EXPORT_DIR + path.sep)) throw new Error('Ungültiger Pfad');
  return full;
}
