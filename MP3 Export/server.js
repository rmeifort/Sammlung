// MP3 Export – lokaler Server (nur 127.0.0.1). Start: npm start
import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { execFile, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as music from './lib/music.js';
import * as jobs from './lib/jobs.js';
import { EXPORT_DIR, listExports, readManifest, safePath, findExportByPlaylistId } from './lib/library.js';
import { getSettings, updateSettings, BROWSERS } from './lib/settings.js';
import * as lyrics from './lib/lyrics.js';

const SERVICE_LABEL = 'local.mp3export';

/** Läuft die App als macOS-Hintergrunddienst (launchd)? */
function serviceStatus() {
  return new Promise((resolve) =>
    execFile('launchctl', ['print', `gui/${process.getuid()}/${SERVICE_LABEL}`], (err, out) =>
      resolve({ installed: !err, label: SERVICE_LABEL, runningAsService: process.env.MP3_EXPORT_SERVICE === '1', pid: process.pid }),
    ),
  );
}

/** Beendet den Server; als Dienst startet launchd ihn neu, sonst wird ein neuer Prozess abgekoppelt gestartet. */
function restartSelf() {
  if (process.env.MP3_EXPORT_SERVICE !== '1') {
    const child = spawn('/bin/sh', ['-c', 'sleep 1; exec "$0" "$1"', process.execPath, fileURLToPath(import.meta.url)], {
      detached: true,
      stdio: 'ignore',
      cwd: process.cwd(),
      env: process.env,
    });
    child.unref();
  }
  server.close();
  setTimeout(() => process.exit(0), 300);
}

const PORT = Number(process.env.PORT) || 3456;
const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, 'public');
const DATA = path.join(ROOT, 'data');
const COVER_CACHE = path.join(ROOT, 'cache', 'covers');
const ACCOUNT_FILE = path.join(DATA, 'account.json');
const PATH_ENV = { ...process.env, PATH: `/opt/homebrew/bin:/usr/local/bin:${process.env.PATH}` };

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.mp3': 'audio/mpeg',
  '.json': 'application/json',
};

// ---------- Hilfsfunktionen ------------------------------------------------
function send(res, status, body, type = 'application/json; charset=utf-8') {
  const data = typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(data);
}

async function readBody(req) {
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 1e6) throw new Error('Body zu groß');
  }
  return raw ? JSON.parse(raw) : {};
}

function sendFile(req, res, file, { cache = false } = {}) {
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return send(res, 404, { error: 'Nicht gefunden' });
    const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
    const headers = { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Cache-Control': cache ? 'max-age=86400' : 'no-cache' };
    const range = req.headers.range?.match(/bytes=(\d*)-(\d*)/);
    if (range) {
      const start = range[1] ? Number(range[1]) : st.size - Number(range[2]);
      const end = range[1] && range[2] ? Math.min(Number(range[2]), st.size - 1) : st.size - 1;
      if (start >= st.size || start < 0) {
        res.writeHead(416, { 'Content-Range': `bytes */${st.size}` });
        return res.end();
      }
      res.writeHead(206, { ...headers, 'Content-Range': `bytes ${start}-${end}/${st.size}`, 'Content-Length': end - start + 1 });
      return fs.createReadStream(file, { start, end }).pipe(res);
    }
    res.writeHead(200, { ...headers, 'Content-Length': st.size });
    fs.createReadStream(file).pipe(res);
  });
}

async function loadAccount() {
  try {
    return JSON.parse(await fsp.readFile(ACCOUNT_FILE, 'utf8'));
  } catch {
    return null;
  }
}

async function saveAccount(acc) {
  await fsp.mkdir(DATA, { recursive: true });
  await fsp.writeFile(ACCOUNT_FILE, JSON.stringify(acc, null, 2));
}

function which(cmd) {
  return new Promise((resolve) => execFile('which', [cmd], { env: PATH_ENV }, (err, out) => resolve(err ? null : out.trim())));
}

// Cover-Export aus der Musik-App nacheinander abarbeiten (osascript verträgt keine Flut paralleler Aufrufe).
// Ergebnis wird als <key>.jpg bzw. Marker <key>.none im Cache abgelegt.
const coverQueue = [];
const coverPending = new Map();
let coverBusy = 0;
function queueCover(key, exportFn) {
  if (coverPending.has(key)) return coverPending.get(key);
  const p = new Promise((resolve) => coverQueue.push({ key, exportFn, resolve }));
  coverPending.set(key, p);
  pumpCovers();
  return p;
}
function pumpCovers() {
  while (coverBusy < 2 && coverQueue.length) {
    const { key, exportFn, resolve } = coverQueue.shift();
    coverBusy++;
    exportFn()
      .catch(() => false)
      .then(async (ok) => {
        if (!ok) await fsp.writeFile(path.join(COVER_CACHE, `${key}.none`), '');
        resolve();
      })
      .finally(() => {
        coverBusy--;
        coverPending.delete(key);
        pumpCovers();
      });
  }
}

/** Liefert ein Cover aus dem Cache (oder exportiert es zuvor aus der Musik-App). */
async function serveCover(req, res, key, exportFn) {
  await fsp.mkdir(COVER_CACHE, { recursive: true });
  const file = path.join(COVER_CACHE, `${key}.jpg`);
  const none = path.join(COVER_CACHE, `${key}.none`);
  if (!fs.existsSync(file) && !fs.existsSync(none)) await queueCover(key, exportFn);
  if (fs.existsSync(file)) return sendFile(req, res, file, { cache: true });
  return send(res, 404, { error: 'Kein Cover' });
}

// Playlists aus der Musik-App lesen dauert ~10 s (Auswertung aller Wiedergaben).
// Daher: zwischengespeichert ausliefern und im Hintergrund auffrischen, wenn älter als 1 Minute.
const playlistCache = { data: null, at: 0, pending: null };
function refreshPlaylists() {
  playlistCache.pending ??= music
    .listPlaylists()
    .then((data) => Object.assign(playlistCache, { data, at: Date.now() }).data)
    .finally(() => (playlistCache.pending = null));
  return playlistCache.pending;
}
async function cachedPlaylists(force = false) {
  if (force || !playlistCache.data) return refreshPlaylists();
  if (Date.now() - playlistCache.at > 60_000) refreshPlaylists().catch(() => {});
  return playlistCache.data;
}

// ---------- API -------------------------------------------------------------
async function api(req, res, url) {
  const p = url.pathname;
  const m = (re) => p.match(re);
  let r;

  if (p === '/api/status' && req.method === 'GET') {
    const [ytdlp, ffmpeg] = await Promise.all([which('yt-dlp'), which('ffmpeg')]);
    return send(res, 200, { exportDir: EXPORT_DIR, tools: { ytdlp: !!ytdlp, ffmpeg: !!ffmpeg } });
  }

  if (p === '/api/account' && req.method === 'GET') {
    const saved = await loadAccount();
    const { name } = await music.systemUser();
    return send(res, 200, { name, user: process.env.USER, authorized: !!saved?.authorizedAt, ...saved, name });
  }

  if (p === '/api/avatar' && req.method === 'GET') {
    const pic = await music.systemUserPicture();
    if (!pic) return send(res, 404, { error: 'Kein Profilbild' });
    return send(res, 200, pic, 'image/jpeg');
  }

  // Anmeldung = Zugriff auf die Musik-App prüfen. Beim ersten Mal zeigt macOS den Freigabedialog.
  if (p === '/api/login' && req.method === 'POST') {
    let access;
    try {
      access = await music.checkAccess();
    } catch (e) {
      return send(res, 403, {
        error:
          'Kein Zugriff auf die Musik-App. Bitte in den Systemeinstellungen › Datenschutz & Sicherheit › Automation dem Terminal/VS Code den Zugriff auf „Musik“ erlauben und prüfen, ob du in der Musik-App mit deiner Apple-ID angemeldet bist.',
        detail: e.message,
      });
    }
    const now = new Date().toISOString();
    const saved = (await loadAccount()) || {};
    const acc = {
      ...saved,
      name: (await music.systemUser()).name,
      user: process.env.USER,
      authorizedAt: saved.authorizedAt || now,
      lastLogin: now,
      playlistCount: access.playlists,
    };
    await saveAccount(acc);
    return send(res, 200, acc);
  }

  if (p === '/api/playlists' && req.method === 'GET') {
    const [playlists, exports] = await Promise.all([cachedPlaylists(url.searchParams.has('refresh')), listExports()]);
    const byId = new Map(exports.map((e) => [e.playlistId, e]));
    return send(
      res,
      200,
      playlists.map((pl) => {
        const e = byId.get(pl.id);
        return { ...pl, exported: e ? { folder: e.folder, updatedAt: e.updatedAt, downloaded: e.tracks.length } : null };
      }),
    );
  }

  if ((r = m(/^\/api\/playlists\/([0-9A-Fa-f]{16})\/cover$/)) && req.method === 'GET') {
    const id = r[1].toUpperCase();
    return serveCover(req, res, id, () => music.exportPlaylistCover(id, COVER_CACHE));
  }

  // Cover eines einzelnen Titels (für die Titelliste einer Playlist)
  if ((r = m(/^\/api\/playlists\/([0-9A-Fa-f]{16})\/tracks\/([0-9A-Fa-f]{16})\/cover$/)) && req.method === 'GET') {
    const [plId, trackId] = [r[1].toUpperCase(), r[2].toUpperCase()];
    const key = `track-${trackId}`;
    return serveCover(req, res, key, () => music.exportSingleTrackArtwork(plId, trackId, path.join(COVER_CACHE, `${key}.jpg`)));
  }

  // Titel einer Playlist + Vergleich mit dem bereits exportierten Stand
  if ((r = m(/^\/api\/playlists\/([0-9A-Fa-f]{16})$/)) && req.method === 'GET') {
    const id = r[1].toUpperCase();
    const [playlist, exp, all] = await Promise.all([music.getPlaylist(id), findExportByPlaylistId(id), cachedPlaylists().catch(() => [])]);
    const meta = all.find((x) => x.id === id) || {};
    const have = new Map((exp?.tracks || []).map((t) => [t.id, t]));
    const current = new Set(playlist.tracks.map((t) => t.id));
    const tracks = playlist.tracks.map((t) => {
      const e = have.get(t.id);
      return {
        ...t,
        state: !exp ? 'new' : e ? 'have' : 'new',
        // Bereits exportiert -> Cover aus dem OneDrive-Ordner, sonst aus der Musik-App
        coverUrl: e?.cover ? `/media/${encodeURIComponent(exp.folder)}/${e.cover.split('/').map(encodeURIComponent).join('/')}` : `/api/playlists/${id}/tracks/${t.id}/cover`,
        uncertain: !!(e?.uncertain && !e?.verified),
      };
    });
    return send(res, 200, {
      ...meta,
      id,
      name: playlist.name,
      trackCount: playlist.tracks.length,
      duration: playlist.tracks.reduce((s, t) => s + (t.duration || 0), 0),
      exported: exp ? { folder: exp.folder, updatedAt: exp.updatedAt, downloaded: exp.tracks.length } : null,
      tracks,
      removed: (exp?.tracks || []).filter((t) => !current.has(t.id)).map((t) => ({ id: t.id, title: t.title, artist: t.artist })),
    });
  }

  if (p === '/api/jobs' && req.method === 'GET') {
    return send(res, 200, jobs.listJobs());
  }

  if (p === '/api/jobs' && req.method === 'POST') {
    const { playlistId, playlistName, account } = await readBody(req);
    const job = jobs.startJob(music.assertId(playlistId), account ? { name: account.name, user: account.user } : null, String(playlistName || ''));
    return send(res, 200, jobs.publicJob(job));
  }

  // Mehrere Playlists auf einmal in die Warteschlange stellen
  if (p === '/api/jobs/batch' && req.method === 'POST') {
    const { playlists = [], account } = await readBody(req);
    if (!Array.isArray(playlists) || !playlists.length) return send(res, 400, { error: 'Keine Playlists ausgewählt' });
    const acc = account ? { name: account.name, user: account.user } : null;
    const created = playlists.slice(0, 200).map((pl) => jobs.publicJob(jobs.startJob(music.assertId(pl.id), acc, String(pl.name || ''))));
    return send(res, 200, created);
  }

  if ((r = m(/^\/api\/jobs\/([\w-]+)$/)) && req.method === 'GET') {
    const job = jobs.getJob(r[1]);
    return job ? send(res, 200, jobs.publicJob(job)) : send(res, 404, { error: 'Job nicht gefunden' });
  }

  if ((r = m(/^\/api\/jobs\/([\w-]+)\/(cancel|pause|resume)$/)) && req.method === 'POST') {
    const fn = { cancel: jobs.cancelJob, pause: jobs.pauseJob, resume: jobs.resumeJob }[r[2]];
    return send(res, 200, { ok: fn(r[1]) });
  }

  if (p === '/api/library' && req.method === 'GET') {
    const list = await listExports();
    return send(
      res,
      200,
      list.map((e) => ({ folder: e.folder, name: e.name, playlistId: e.playlistId, cover: e.cover, updatedAt: e.updatedAt, count: e.tracks.length, failed: e.failed?.length || 0, uncertain: e.tracks.filter((t) => t.uncertain && !t.verified).length, account: e.account })),
    );
  }

  if (p === '/api/settings' && req.method === 'GET') {
    return send(res, 200, { ...(await getSettings()), browsers: BROWSERS, service: await serviceStatus() });
  }

  if (p === '/api/settings' && req.method === 'POST') {
    return send(res, 200, await updateSettings(await readBody(req)));
  }

  // Server neu starten (als Dienst: launchd startet ihn per KeepAlive neu, sonst startet er sich selbst)
  if (p === '/api/restart' && req.method === 'POST') {
    const { force } = await readBody(req);
    const active = jobs.listJobs().filter((j) => !j.finishedAt);
    if (active.length && !force) {
      return send(res, 409, { error: 'Es laufen noch Exporte.', active: active.map((j) => ({ name: j.playlistName, phase: j.phase })) });
    }
    for (const j of active) jobs.pauseJob(j.id); // laufende yt-dlp/ffmpeg-Prozesse sauber beenden
    send(res, 202, { restarting: true, service: process.env.MP3_EXPORT_SERVICE === '1' });
    setTimeout(() => restartSelf(), 500);
    return;
  }

  // Songtexte (LRCLIB) und eigene Zeitverschiebung
  if ((r = m(/^\/api\/library\/([^/]+)\/tracks\/([0-9A-F]{16})\/lyrics$/))) {
    const folder = decodeURIComponent(r[1]);
    safePath(folder);
    if (req.method === 'GET') return send(res, 200, await lyrics.getLyrics(folder, r[2]));
    if (req.method === 'POST') return send(res, 200, await lyrics.setOffset(r[2], (await readBody(req)).offset));
  }

  // Einzelne Titel: YouTube-Treffer prüfen, ersetzen, als geprüft markieren
  if ((r = m(/^\/api\/library\/([^/]+)\/tracks\/([0-9A-F]{16})\/(candidates|replace|verify)$/))) {
    const folder = decodeURIComponent(r[1]);
    safePath(folder);
    const [, , trackId, action] = r;
    if (action === 'candidates' && req.method === 'GET') return send(res, 200, await jobs.findCandidates(folder, trackId));
    if (action === 'replace' && req.method === 'POST') {
      const { video } = await readBody(req);
      return send(res, 200, await jobs.replaceTrack(folder, trackId, video));
    }
    if (action === 'verify' && req.method === 'POST') {
      const { verified = true } = await readBody(req);
      return send(res, 200, await jobs.verifyTrack(folder, trackId, verified));
    }
  }

  if ((r = m(/^\/api\/library\/([^/]+)$/)) && req.method === 'DELETE') {
    const folder = decodeURIComponent(r[1]);
    safePath(folder);
    return send(res, 200, await jobs.deleteExport(folder));
  }

  if ((r = m(/^\/api\/library\/(.+)$/)) && req.method === 'GET') {
    const folder = decodeURIComponent(r[1]);
    safePath(folder);
    const manifest = await readManifest(folder);
    return manifest ? send(res, 200, { ...manifest, path: safePath(folder) }) : send(res, 404, { error: 'Playlist nicht gefunden' });
  }

  if (p === '/api/reveal' && req.method === 'POST') {
    const { folder, file } = await readBody(req);
    const target = file ? safePath(folder, file) : folder ? safePath(folder) : EXPORT_DIR;
    if (!fs.existsSync(target)) return send(res, 404, { error: 'Datei existiert nicht mehr' });
    execFile('open', file ? ['-R', target] : [target]);
    return send(res, 200, { ok: true, path: target });
  }

  return send(res, 404, { error: 'Unbekannter Endpunkt' });
}

// ---------- Server ----------------------------------------------------------
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  try {
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);

    if (url.pathname.startsWith('/media/')) {
      const rel = decodeURIComponent(url.pathname.slice('/media/'.length));
      return sendFile(req, res, safePath(rel));
    }

    const rel = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname.slice(1));
    const file = path.resolve(PUBLIC, rel);
    if (!file.startsWith(PUBLIC + path.sep)) return send(res, 403, { error: 'Verboten' });
    return sendFile(req, res, file);
  } catch (e) {
    if (e.message === 'Ungültiger Pfad') return send(res, 403, { error: e.message });
    if (e.status) return send(res, e.status, { error: e.message });
    console.error(e);
    send(res, 500, { error: e.message });
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`MP3 Export läuft auf http://localhost:${PORT}`);
  console.log(`Exportordner: ${EXPORT_DIR}`);
  refreshPlaylists().catch(() => {}); // vorladen (schlägt fehl, solange der Zugriff auf "Musik" nicht erlaubt ist)
});
