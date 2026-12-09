// Songtexte von LRCLIB (https://lrclib.net) – freie, offene Songtext-Datenbank mit Zeitstempeln.
// Übertragen werden nur Interpret, Titel, Album und Länge. Ergebnisse werden lokal zwischengespeichert.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readManifest } from './library.js';

const CACHE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'cache', 'lyrics');
const API = 'https://lrclib.net/api';
const HEADERS = { 'User-Agent': 'MP3-Export/1.0 (local app)' };
const NOT_FOUND_RETRY_DAYS = 7; // "nicht gefunden" nach einer Woche erneut versuchen

const cacheFile = (id) => path.join(CACHE, `${id}.json`);

async function readCache(id) {
  try {
    return JSON.parse(await fs.readFile(cacheFile(id), 'utf8'));
  } catch {
    return null;
  }
}

async function writeCache(id, data) {
  await fs.mkdir(CACHE, { recursive: true });
  await fs.writeFile(cacheFile(id), JSON.stringify(data, null, 2));
}

// "(feat. X)", "- Remastered 2011", "[Radio Edit]" usw. für die Suche entfernen
const simplify = (s) =>
  String(s || '')
    .replace(/\s*[([](feat\.?|ft\.?|with)\s[^)\]]*[)\]]/gi, '')
    .replace(/\s*[-–]\s*(\d{4}\s*)?(remaster(ed)?|single|radio edit|edit|version|mono|stereo).*$/i, '')
    .replace(/\s*[([][^)\]]*(remaster|version|edit|mix)[^)\]]*[)\]]/gi, '')
    .trim();

async function get(url) {
  const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(12_000) });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`LRCLIB antwortet mit ${res.status}`);
  return res.json();
}

async function lookup(track) {
  // 1) Exakte Abfrage (Interpret, Titel, Album, Länge ±2 s)
  const q = new URLSearchParams({ artist_name: track.artist, track_name: track.title, album_name: track.album || '', duration: String(Math.round(track.duration || 0)) });
  let hit = await get(`${API}/get?${q}`);
  if (hit && (hit.syncedLyrics || hit.plainLyrics || hit.instrumental)) return hit;

  // 2) Suche mit vereinfachtem Titel, bevorzugt synchronisierte Texte mit passender Länge
  const s = new URLSearchParams({ track_name: simplify(track.title), artist_name: simplify(track.artist).split(/,|&| x /i)[0].trim() });
  const results = (await get(`${API}/search?${s}`)) || [];
  const scored = results
    .filter((r) => r.syncedLyrics || r.plainLyrics || r.instrumental)
    .map((r) => ({ r, score: Math.abs((r.duration || 0) - (track.duration || 0)) + (r.syncedLyrics ? 0 : 30) }))
    .sort((a, b) => a.score - b.score);
  return scored.length && scored[0].score < 60 ? scored[0].r : null;
}

/** Songtext eines Titels einer exportierten Playlist (synchronisiert, wenn verfügbar). */
export async function getLyrics(folder, trackId) {
  const cached = await readCache(trackId);
  const fresh = cached && (cached.found || Date.now() - Date.parse(cached.fetchedAt) < NOT_FOUND_RETRY_DAYS * 864e5);
  if (fresh) return cached;

  const manifest = await readManifest(folder);
  const track = manifest?.tracks.find((t) => t.id === trackId);
  if (!track) throw Object.assign(new Error('Titel nicht gefunden'), { status: 404 });

  const hit = await lookup(track);
  const data = {
    id: trackId,
    found: !!hit,
    instrumental: !!hit?.instrumental,
    synced: hit?.syncedLyrics || null,
    plain: hit?.plainLyrics || null,
    source: hit ? `LRCLIB #${hit.id}` : null,
    offset: cached?.offset || 0, // eigene Zeitverschiebung bleibt erhalten
    fetchedAt: new Date().toISOString(),
  };
  await writeCache(trackId, data);
  return data;
}

/** Zeitverschiebung in Sekunden speichern (positiv = Text erscheint später). */
export async function setOffset(trackId, offset) {
  const v = Math.max(-30, Math.min(30, Math.round(Number(offset) * 10) / 10));
  if (!Number.isFinite(v)) throw Object.assign(new Error('Ungültige Verschiebung'), { status: 400 });
  const data = (await readCache(trackId)) || { id: trackId, found: false, fetchedAt: new Date(0).toISOString() };
  data.offset = v;
  await writeCache(trackId, data);
  return { offset: v };
}
