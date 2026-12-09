// Download- und Sync-Jobs: Apple-Music-Playlist -> YouTube -> MP3 im OneDrive-Ordner.
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import * as music from './music.js';
import { getSettings } from './settings.js';
import { EXPORT_DIR, COVER_DIR, sanitize, readManifest, writeManifest, findExportByPlaylistId, listExports } from './library.js';

const CONCURRENCY = 3;
const TAG_VERSION = 2; // erhöhen, wenn neue Tags dazukommen -> vorhandene Dateien werden beim Abgleich nachgetaggt
const UNCERTAIN_SECONDS = 8; // ab dieser Längenabweichung gilt ein YouTube-Treffer als unsicher
const ENV = { ...process.env, PATH: `/opt/homebrew/bin:/usr/local/bin:${process.env.PATH}` };
const BOT_RE = /not a bot|sign in to confirm|HTTP Error 429|Too Many Requests|rate.?limit/i;
const BAD_WORDS = ['live', 'cover', 'karaoke', 'remix', 'instrumental', '8d', 'slowed', 'sped up', 'reverb', 'nightcore', 'lyrics video', 'reaction', 'tutorial'];

const jobs = new Map();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function getJob(id) {
  return jobs.get(id) || null;
}

// ---------- Warteschlange ---------------------------------------------------------
// Es läuft immer nur ein Export gleichzeitig (schont YouTube und die Bandbreite);
// weitere Exporte warten in der Reihenfolge, in der sie gestartet wurden.
const queue = [];
let current = null;

function queuePosition(job) {
  const i = queue.indexOf(job);
  return i < 0 ? 0 : i + 1;
}

function pump() {
  if (current && !current.finishedAt) return;
  current = null;
  const job = queue.shift();
  if (!job) return;
  current = job;
  job.startedAt = new Date().toISOString();
  job.phase = 'prepare';
  job.message = 'Playlist wird aus der Musik-App gelesen …';
  runJob(job)
    .catch((err) => {
      job.phase = 'error';
      job.error = err.message;
      job.message = 'Fehler: ' + err.message;
      job.finishedAt = new Date().toISOString();
    })
    .finally(() => {
      current = null;
      pump();
    });
}

const RANK = (j) => (j.finishedAt ? 2 : j.phase === 'queued' ? 1 : 0);

/** Kurzübersicht aller Jobs seit Serverstart, für den Reiter "Downloads":
 *  laufend, dann wartend (in Reihenfolge), dann beendet (neueste zuerst). */
export function listJobs() {
  return [...jobs.values()]
    .sort(
      (a, b) =>
        RANK(a) - RANK(b) ||
        (RANK(a) === 1 ? queuePosition(a) - queuePosition(b) : (b.finishedAt || b.createdAt).localeCompare(a.finishedAt || a.createdAt)),
    )
    .map((j) => ({
      id: j.id,
      playlistId: j.playlistId,
      playlistName: j.playlistName,
      folder: j.folder,
      phase: j.phase,
      paused: !!j.paused,
      queuePosition: queuePosition(j),
      message: j.message,
      progress: j.progress,
      total: j.items.length,
      done: j.items.filter((i) => i.status === 'done').length,
      failed: j.items.filter((i) => i.status === 'error').length,
      createdAt: j.createdAt,
      startedAt: j.startedAt,
      finishedAt: j.finishedAt,
    }));
}

export function activeJobFor(playlistId) {
  for (const j of jobs.values()) if (j.playlistId === playlistId && !j.finishedAt) return j;
  return null;
}

export function publicJob(job) {
  const { procs, cancelRequested, ...rest } = job;
  const pos = queuePosition(job);
  if (pos) rest.message = pos === 1 ? 'Wartet – startet als Nächstes.' : `Wartet in der Warteschlange (Position ${pos}).`;
  return { ...rest, queuePosition: pos };
}

/** Legt einen Export an. Läuft bereits einer, wird er hinten in die Warteschlange gestellt. */
export function startJob(playlistId, account, playlistName = '') {
  const existing = activeJobFor(playlistId);
  if (existing) return existing;
  const now = new Date().toISOString();
  const job = {
    id: crypto.randomUUID(),
    playlistId,
    account,
    playlistName,
    folder: '',
    phase: 'queued',
    message: 'Wartet in der Warteschlange …',
    notice: null,
    total: 0,
    kept: 0,
    retagged: 0,
    removed: [],
    items: [],
    progress: 0,
    createdAt: now,
    startedAt: null,
    finishedAt: null,
    error: null,
    procs: new Set(),
    cancelRequested: false,
  };
  jobs.set(job.id, job);
  queue.push(job);
  pump();
  return job;
}

export function cancelJob(id) {
  const job = jobs.get(id);
  if (!job || job.finishedAt) return false;
  const i = queue.indexOf(job);
  if (i >= 0) {
    // Noch nicht gestartet: einfach aus der Warteschlange nehmen
    queue.splice(i, 1);
    Object.assign(job, { phase: 'cancelled', message: 'Aus der Warteschlange entfernt.', finishedAt: new Date().toISOString() });
    return true;
  }
  job.cancelRequested = true;
  job.paused = false;
  for (const p of job.procs) p.kill('SIGTERM');
  return true;
}

/**
 * Hält einen Export an: laufende Downloads werden sofort gestoppt und die Titel
 * zurück in die Warteschlange gelegt. Bereits fertige Titel bleiben erhalten.
 */
export function pauseJob(id) {
  const job = jobs.get(id);
  if (!job || job.finishedAt || job.paused || job.phase === 'queued') return false;
  job.paused = true;
  job.phaseBeforePause = job.phase;
  job.phase = 'paused';
  job.message = 'Angehalten – mit „Fortsetzen“ geht es an derselben Stelle weiter.';
  for (const p of job.procs) p.kill('SIGTERM');
  return true;
}

export function resumeJob(id) {
  const job = jobs.get(id);
  if (!job || job.finishedAt || !job.paused) return false;
  job.paused = false;
  job.phase = job.phaseBeforePause || 'download';
  job.message = 'Wird fortgesetzt …';
  return true;
}

// ---------- Prozesse ----------------------------------------------------------
function exec(job, cmd, args, onLine) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { env: ENV });
    job.procs.add(child);
    let out = '';
    let err = '';
    let buf = '';
    child.stdout.on('data', (d) => {
      out += d;
      if (!onLine) return;
      buf += d;
      const lines = buf.split(/\r?\n|\r/);
      buf = lines.pop();
      lines.forEach(onLine);
    });
    child.stderr.on('data', (d) => (err += d));
    child.on('error', (e) => {
      job.procs.delete(child);
      reject(e.code === 'ENOENT' ? new Error(`${cmd} ist nicht installiert (brew install ${cmd})`) : e);
    });
    child.on('close', (code) => {
      job.procs.delete(child);
      if (job.cancelRequested) return reject(new Error('Abgebrochen'));
      if (job.paused && code !== 0) return reject(Object.assign(new Error('Angehalten'), { paused: true }));
      if (code === 0) resolve({ out, err });
      else {
        const lines = err.trim().split('\n').filter((l) => !/^WARNING/.test(l));
        reject(new Error(lines.find((l) => /ERROR/.test(l)) || lines.pop() || `${cmd} beendet mit Code ${code}`));
      }
    });
  });
}

async function exists(p) {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

// ---------- YouTube: Drosselung, Sperren, Wiederholungen ------------------------
/**
 * Gemeinsamer Zustand eines Jobs für den Umgang mit YouTube-Sperren:
 * - limit: wie viele YouTube-Zugriffe parallel laufen dürfen (bei Sperre auf 1 reduziert,
 *   danach schrittweise wieder erhöht, siehe RECOVER_AFTER)
 * - running: belegte YouTube-Plätze (nur Suche + Download; Lautstärke/Kodieren laufen außerhalb)
 * - pauseUntil: alle Worker pausieren bis zu diesem Zeitpunkt
 * - useCookies: Browser-Cookies verwenden (wird bei Bot-Prüfung automatisch aktiviert, falls eingestellt)
 */
const RECOVER_AFTER = 6; // so viele erfolgreiche YouTube-Zugriffe in Folge, bevor wieder ein Platz dazukommt

function newYtState(settings, job = null) {
  return { job, settings, limit: CONCURRENCY, running: 0, pauseUntil: 0, useCookies: false, blockStreak: 0, okStreak: 0, gaveUp: false };
}

/** Belegt einen YouTube-Platz. Wartet bei Pause/Bremse. Liefert eine (mehrfach aufrufbare) Freigabe-Funktion oder null bei Abbruch. */
async function acquireYt(job, yt) {
  while (!job.cancelRequested && (job.paused || yt.running >= yt.limit || Date.now() < yt.pauseUntil)) await sleep(250);
  if (job.cancelRequested) return null;
  yt.running++;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    yt.running--;
  };
}

/** Nach einer Bremse: bei anhaltendem Erfolg schrittweise wieder mehr parallel laden. */
function noteYtSuccess(yt) {
  yt.blockStreak = 0;
  if (yt.limit >= CONCURRENCY) return;
  if (++yt.okStreak >= RECOVER_AFTER) {
    yt.okStreak = 0;
    yt.limit++;
    if (yt.job) {
      yt.job.notice =
        yt.limit >= CONCURRENCY
          ? 'YouTube läuft wieder normal – volle Geschwindigkeit.'
          : `YouTube läuft wieder – lade jetzt ${yt.limit} Titel gleichzeitig.`;
    }
  }
}

function ytArgs(yt) {
  const a = ['--no-warnings', '--sleep-requests', '1', '--retries', '5', '--retry-sleep', 'exp=2:30'];
  if (yt.useCookies && yt.settings.cookiesBrowser) a.push('--cookies-from-browser', yt.settings.cookiesBrowser);
  return a;
}

async function withYouTube(job, yt, fn) {
  for (let attempt = 1; ; attempt++) {
    while (Date.now() < yt.pauseUntil && !job.cancelRequested) await sleep(500);
    if (yt.gaveUp) throw new Error('Übersprungen: YouTube blockiert weitere Downloads');
    try {
      const r = await fn();
      noteYtSuccess(yt);
      return r;
    } catch (e) {
      if (job.cancelRequested || e.paused) throw e;
      if (BOT_RE.test(e.message)) {
        yt.blockStreak++;
        yt.okStreak = 0;
        if (yt.settings.cookiesBrowser && !yt.useCookies) {
          yt.useCookies = true;
          job.notice = `YouTube verlangt eine Bot-Prüfung – verwende jetzt die Cookies aus ${yt.settings.cookiesBrowser}.`;
          continue;
        }
        if (yt.blockStreak >= 4) {
          yt.gaveUp = true;
          job.notice = yt.settings.cookiesBrowser
            ? 'YouTube blockiert weiterhin. Bitte später erneut abgleichen.'
            : 'YouTube blockiert Downloads (Bot-Prüfung). Tipp: In den Einstellungen „YouTube-Cookies aus Browser“ aktivieren und später erneut abgleichen.';
          throw new Error('YouTube blockiert (Bot-Prüfung / zu viele Anfragen)');
        }
        const wait = 60 * yt.blockStreak;
        yt.limit = 1;
        yt.pauseUntil = Date.now() + wait * 1000;
        job.notice = `YouTube bremst (zu viele Anfragen) – Pause ${wait} s, danach erst einzeln und schrittweise wieder schneller.`;
        continue;
      }
      if (attempt >= 2) throw e; // sonstige Fehler (Netzwerk o. Ä.) einmal wiederholen
      await sleep(5000);
    }
  }
}

// ---------- Suche ---------------------------------------------------------------
function scoreCandidates(entries, track) {
  const own = `${track.title} ${track.album}`.toLowerCase();
  return entries
    .filter((e) => e && e.id)
    .map((e, i) => {
      const title = (e.title || '').toLowerCase();
      const diff = e.duration && track.duration ? Math.round(e.duration - track.duration) : null;
      const flags = BAD_WORDS.filter((w) => title.includes(w) && !own.includes(w));
      let score = i * 3 + (diff === null ? 30 : Math.abs(diff)) + flags.length * 60;
      if (title.includes(track.title.toLowerCase())) score -= 5;
      return {
        id: e.id,
        title: e.title || '',
        channel: e.channel || e.uploader || '',
        duration: e.duration || null,
        diff,
        flags,
        score,
      };
    })
    .sort((a, b) => a.score - b.score);
}

export function isUncertain(c) {
  return !c || c.diff === null || Math.abs(c.diff) > UNCERTAIN_SECONDS || c.flags.length > 0;
}

async function searchYouTube(job, yt, track, n = 6) {
  const query = `${track.artist} - ${track.title} official audio`;
  const { out } = await withYouTube(job, yt, () => exec(job, 'yt-dlp', [...ytArgs(yt), '--flat-playlist', '-J', `ytsearch${n}:${query}`]));
  const candidates = scoreCandidates(JSON.parse(out).entries || [], track);
  if (!candidates.length) throw new Error('Kein YouTube-Treffer');
  return candidates;
}

async function videoInfo(job, yt, videoId, track) {
  const { out } = await withYouTube(job, yt, () =>
    exec(job, 'yt-dlp', [...ytArgs(yt), '-J', '--no-playlist', `https://www.youtube.com/watch?v=${videoId}`]),
  );
  return scoreCandidates([JSON.parse(out)], track)[0];
}

// ---------- Download + Umwandlung -------------------------------------------------
function tagArgs(track, extra = {}) {
  const m = {
    title: track.title,
    artist: track.artist,
    album: track.album,
    album_artist: track.albumArtist || '',
    composer: track.composer || '',
    genre: track.genre || '',
    date: track.year ? String(track.year) : '',
    track: track.position ? `${track.position}${track.total ? '/' + track.total : ''}` : '',
    disc: track.disc ? String(track.disc) : '',
    ...extra,
  };
  return Object.entries(m).flatMap(([k, v]) => (v ? ['-metadata', `${k}=${v}`] : []));
}

function progressParser(item, duration, from, to) {
  return (line) => {
    const m = line.match(/^out_time_us=(\d+)/);
    if (m && duration) item.progress = from + Math.min(1, Number(m[1]) / 1e6 / duration) * (to - from);
  };
}

const TRUE_PEAK_LIMIT = -1.5; // dBTP

/**
 * Lautheit messen (EBU R128 über den ebur128-Filter, ~5x schneller als der loudnorm-Messdurchgang)
 * und daraus den Filter zum Angleichen bauen: konstante Verstärkung auf die Ziel-Lautheit,
 * plus Limiter nur dann, wenn der Spitzenpegel sonst über -1,5 dBTP steigen würde.
 * Liefert null bei (fast) stummen Titeln.
 */
async function loudnessFilter(job, src, settings, item, duration) {
  const { err } = await exec(
    job,
    'ffmpeg',
    ['-hide_banner', '-nostats', '-i', src, '-vn', '-af', 'ebur128=peak=true:framelog=quiet', '-progress', 'pipe:1', '-f', 'null', '-'],
    progressParser(item, duration, 0.6, 0.66),
  );
  const summary = err.slice(err.lastIndexOf('Summary:'));
  const integrated = Number(summary.match(/I:\s+(-?[\d.]+)\s+LUFS/)?.[1]);
  const peak = Number(summary.match(/Peak:\s+(-?[\d.]+|-inf)\s+dBFS/)?.[1]);
  if (!Number.isFinite(integrated) || integrated < -70) return null;
  const gain = Math.round((settings.loudness - integrated) * 100) / 100;
  const filters = [`volume=${gain}dB`];
  if (Number.isFinite(peak) && peak + gain > TRUE_PEAK_LIMIT) {
    filters.push(`alimiter=limit=${Math.pow(10, TRUE_PEAK_LIMIT / 20).toFixed(4)}:attack=5:release=50:level=false`);
  }
  return filters.join(',');
}

/**
 * Lädt einen Titel herunter (Suche oder vorgegebenes Video), gleicht die Lautstärke an,
 * kodiert einmalig als MP3 320 kbit/s, bettet Cover + Tags ein und legt die Datei ab.
 */
async function downloadTrack(job, yt, item, track, ctx, chosen = null, releaseYt = () => {}) {
  const tmpDir = path.join(ctx.tmp, track.id);
  await fs.rm(tmpDir, { recursive: true, force: true });
  await fs.mkdir(tmpDir, { recursive: true });
  try {
    let video = chosen;
    let candidates = null;
    if (!video) {
      item.status = 'search';
      candidates = await searchYouTube(job, yt, track);
      video = candidates[0];
    }
    item.youtubeTitle = video.title;

    // 1) Beste Audiospur unverändert laden (keine Zwischen-Umwandlung -> nur ein verlustbehafteter Schritt)
    item.status = 'download';
    item.progress = 0;
    await withYouTube(job, yt, () =>
      exec(
        job,
        'yt-dlp',
        [
          ...ytArgs(yt),
          '-f', 'bestaudio[acodec=opus]/bestaudio/best',
          '--no-playlist', '--newline', '--sleep-interval', '1', '--max-sleep-interval', '3',
          '-o', path.join(tmpDir, 'src.%(ext)s'),
          `https://www.youtube.com/watch?v=${video.id}`,
        ],
        (line) => {
          const m = line.match(/\[download\]\s+([\d.]+)%/);
          if (m) item.progress = Math.min(0.6, (parseFloat(m[1]) / 100) * 0.6);
        },
      ),
    );
    const srcName = (await fs.readdir(tmpDir)).find((f) => f.startsWith('src.') && !f.endsWith('.part'));
    if (!srcName) throw new Error('Download unvollständig');
    // YouTube-Platz freigeben: Messen und Kodieren laufen lokal, der nächste Download kann schon starten
    releaseYt();
    const src = path.join(tmpDir, srcName);
    const duration = video.duration || track.duration;

    // 2) Lautstärke messen
    let filter = null;
    if (ctx.settings.normalize) {
      item.status = 'normalize';
      filter = await loudnessFilter(job, src, ctx.settings, item, duration);
    }

    // 3) Einmal kodieren: MP3 320 kbit/s CBR, 44,1 kHz, Cover + Tags
    item.status = 'encode';
    const coverRel = path.join(COVER_DIR, `${track.id}.jpg`);
    const coverAbs = path.join(ctx.dir, coverRel);
    const hasCover = await exists(coverAbs);
    // ffmpeg schreibt lokal (OneDrive/File Provider blockiert dessen Schreibmuster mit "Resource deadlock avoided");
    // die fertige Datei wird danach in einem Stück in den Zielordner kopiert.
    const localOut = path.join(tmpDir, 'out.mp3');
    const args = ['-y', '-hide_banner', '-nostats', '-loglevel', 'error', '-i', src];
    if (hasCover) args.push('-i', coverAbs, '-map', '0:a', '-map', '1:v', '-c:v', 'copy', '-disposition:v', 'attached_pic', '-metadata:s:v', 'title=Album cover');
    else args.push('-map', '0:a');
    if (filter) args.push('-af', filter);
    args.push(
      '-c:a', 'libmp3lame', '-b:a', '320k', '-ar', '44100',
      '-id3v2_version', '3', '-map_metadata', '-1',
      ...tagArgs(track, { comment: `YouTube: https://youtu.be/${video.id}` }),
      '-progress', 'pipe:1',
      localOut,
    );
    await exec(job, 'ffmpeg', args, progressParser(item, duration, filter ? 0.66 : 0.6, 0.99));
    await placeFile(localOut, ctx.dir, item.file, track.id);

    item.status = 'done';
    item.progress = 1;
    const uncertain = isUncertain(video);
    item.uncertain = uncertain;
    return {
      id: track.id,
      title: track.title,
      artist: track.artist,
      album: track.album,
      albumArtist: track.albumArtist || '',
      genre: track.genre || '',
      year: track.year || null,
      duration: track.duration,
      file: item.file,
      cover: hasCover ? coverRel : null,
      youtubeId: video.id,
      youtubeTitle: video.title,
      youtubeChannel: video.channel || '',
      youtubeDuration: video.duration,
      durationDiff: video.diff,
      uncertain,
      verified: !!chosen, // selbst ausgewählt = geprüft
      loudness: filter ? ctx.settings.loudness : null,
      tagVersion: TAG_VERSION,
      downloadedAt: new Date().toISOString(),
    };
  } finally {
    releaseYt();
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
}

// ---------- Wiederverwendung: Titel aus anderen exportierten Playlists -------------
const norm = (s) =>
  String(s || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s*[([](feat\.?|ft\.?|with)\s[^)\]]*[)\]]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
const songKey = (t) => `${norm(t.artist)}|${norm(t.title)}`;

/**
 * Index aller bereits exportierten Titel (aus allen Playlists außer der aktuellen).
 * Gesucht wird erst über die Apple-ID, dann über Interpret + Titel mit passender Länge,
 * denn derselbe Song hat in abonnierten Playlists oft eine andere ID.
 */
async function buildReuseIndex(excludeFolder, settings) {
  const byId = new Map();
  const byKey = new Map();
  for (const m of await listExports()) {
    if (m.folder === excludeFolder) continue;
    for (const t of m.tracks) {
      // Nur Dateien mit passender Lautstärke-Einstellung übernehmen, sonst wäre die Playlist uneinheitlich
      if (settings.normalize ? t.loudness !== settings.loudness : t.loudness != null) continue;
      const ref = { folder: m.folder, entry: t };
      if (!byId.has(t.id)) byId.set(t.id, ref);
      const k = songKey(t);
      if (!byKey.has(k)) byKey.set(k, []);
      byKey.get(k).push(ref);
    }
  }
  return {
    find(track) {
      const direct = byId.get(track.id);
      if (direct) return direct;
      const list = byKey.get(songKey(track)) || [];
      return list.find((r) => Math.abs((r.entry.duration || 0) - (track.duration || 0)) <= 3) || null;
    },
  };
}

/** Übernimmt eine MP3 aus einer anderen Playlist: lokal kopieren, Tags/Cover neu schreiben, ablegen. */
async function reuseTrack(job, item, track, ctx, ref) {
  const tmpDir = path.join(ctx.tmp, `reuse-${track.id}`);
  await fs.mkdir(tmpDir, { recursive: true });
  try {
    item.status = 'reuse';
    item.reusedFrom = ref.folder;
    item.youtubeTitle = ref.entry.youtubeTitle;
    const src = path.join(tmpDir, 'src.mp3');
    await fs.copyFile(path.join(EXPORT_DIR, ref.folder, ref.entry.file), src);
    item.progress = 0.5;
    const coverRel = path.join(COVER_DIR, `${track.id}.jpg`);
    const hasCover = await exists(path.join(ctx.dir, coverRel));
    const out = path.join(tmpDir, 'out.mp3');
    const args = ['-y', '-hide_banner', '-loglevel', 'error', '-i', src];
    if (hasCover) args.push('-i', path.join(ctx.dir, coverRel), '-map', '0:a', '-map', '1:v', '-c:v', 'copy', '-disposition:v', 'attached_pic', '-metadata:s:v', 'title=Album cover');
    else args.push('-map', '0');
    args.push(
      '-c', 'copy', '-id3v2_version', '3', '-map_metadata', '-1',
      ...tagArgs(track, { comment: ref.entry.youtubeId ? `YouTube: https://youtu.be/${ref.entry.youtubeId}` : '' }),
      out,
    );
    await exec(job, 'ffmpeg', args);
    await placeFile(out, ctx.dir, item.file, track.id);
    item.status = 'done';
    item.progress = 1;
    item.uncertain = !!(ref.entry.uncertain && !ref.entry.verified);
    const e = ref.entry;
    return {
      id: track.id,
      title: track.title,
      artist: track.artist,
      album: track.album,
      albumArtist: track.albumArtist || '',
      genre: track.genre || '',
      year: track.year || null,
      duration: track.duration,
      file: item.file,
      cover: hasCover ? coverRel : e.cover && track.id === e.id ? e.cover : null,
      youtubeId: e.youtubeId,
      youtubeTitle: e.youtubeTitle,
      youtubeChannel: e.youtubeChannel || '',
      youtubeDuration: e.youtubeDuration,
      durationDiff: e.durationDiff,
      uncertain: !!e.uncertain,
      verified: !!e.verified,
      loudness: e.loudness ?? null,
      tagVersion: TAG_VERSION,
      reusedFrom: ref.folder,
      downloadedAt: new Date().toISOString(),
    };
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
}

/** Kopiert eine lokal erzeugte Datei als Ganzes in den Zielordner (erst .part, dann umbenennen). */
async function placeFile(localFile, dir, name, id) {
  const part = path.join(dir, `.${id}.part.mp3`);
  await fs.copyFile(localFile, part);
  await fs.rename(part, path.join(dir, name));
}

/** Entfernt Reste abgebrochener Schreibvorgänge (.part/.retag) im Playlist-Ordner. */
async function cleanupPartials(dir) {
  for (const f of await fs.readdir(dir).catch(() => [])) {
    if (/^\.[0-9A-F]{16}\.(part|retag)\.mp3$/i.test(f)) await fs.rm(path.join(dir, f), { force: true });
  }
}

/** Schreibt die Tags einer vorhandenen MP3 neu (ohne neu zu kodieren). */
async function retag(job, dir, entry, track) {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'mp3export-tag-'));
  try {
    const out = path.join(tmp, 'out.mp3');
    await exec(job, 'ffmpeg', [
      '-y', '-hide_banner', '-loglevel', 'error', '-i', path.join(dir, entry.file),
      '-map', '0', '-c', 'copy', '-id3v2_version', '3', '-map_metadata', '-1',
      ...tagArgs(track, { comment: entry.youtubeId ? `YouTube: https://youtu.be/${entry.youtubeId}` : '' }),
      out,
    ]);
    await placeFile(out, dir, entry.file, entry.id);
  } finally {
    await fs.rm(tmp, { recursive: true, force: true });
  }
}

// ---------- Ordner ----------------------------------------------------------------
async function resolveFolder(playlist) {
  const wanted = sanitize(playlist.name);
  const existing = await findExportByPlaylistId(playlist.id);
  if (existing) {
    if (existing.folder !== wanted && !(await exists(path.join(EXPORT_DIR, wanted)))) {
      await fs.rename(path.join(EXPORT_DIR, existing.folder), path.join(EXPORT_DIR, wanted));
      return { folder: wanted, manifest: { ...existing, folder: wanted } };
    }
    return { folder: existing.folder, manifest: existing };
  }
  let folder = wanted;
  for (let n = 2; await exists(path.join(EXPORT_DIR, folder)); n++) {
    const other = await readManifest(folder);
    const entries = (await fs.readdir(path.join(EXPORT_DIR, folder))).filter((f) => f !== '.DS_Store');
    if (!other && entries.length === 0) break; // leerer Ordner
    folder = `${wanted} (${n})`;
  }
  await fs.mkdir(path.join(EXPORT_DIR, folder, COVER_DIR), { recursive: true });
  return { folder, manifest: null };
}

function updateProgress(job) {
  if (!job.items.length) {
    job.progress = 1;
    return;
  }
  const sum = job.items.reduce((s, it) => s + (it.status === 'error' ? 1 : it.progress), 0);
  job.progress = sum / job.items.length;
}

// ---------- Job: Playlist herunterladen / abgleichen --------------------------------
async function runJob(job) {
  const settings = { ...(await getSettings()) };
  const playlist = await music.getPlaylist(job.playlistId);
  playlist.tracks.forEach((t, i) => Object.assign(t, { position: i + 1, total: playlist.tracks.length }));
  job.playlistName = playlist.name;
  job.total = playlist.tracks.length;

  await fs.mkdir(EXPORT_DIR, { recursive: true });
  const { folder, manifest: old } = await resolveFolder(playlist);
  job.folder = folder;
  const dir = path.join(EXPORT_DIR, folder);
  await fs.mkdir(path.join(dir, COVER_DIR), { recursive: true });
  await cleanupPartials(dir);

  // --- Abgleich mit bereits heruntergeladenem Stand -------------------------
  job.phase = 'diff';
  job.message = 'Vergleiche mit bereits heruntergeladenen Titeln …';
  const byId = new Map(playlist.tracks.map((t) => [t.id, t]));
  const oldTracks = new Map((old?.tracks || []).map((t) => [t.id, t]));

  for (const t of oldTracks.values()) {
    if (byId.has(t.id)) continue;
    await fs.rm(path.join(dir, t.file), { force: true });
    if (t.cover) await fs.rm(path.join(dir, t.cover), { force: true });
    job.removed.push({ title: t.title, artist: t.artist, file: t.file });
    oldTracks.delete(t.id);
  }

  const kept = new Map();
  for (const t of oldTracks.values()) if (await exists(path.join(dir, t.file))) kept.set(t.id, t);
  job.kept = kept.size;

  // Vorhandene Dateien mit neuen Tags versehen (Jahr, Genre, Position …)
  const needsTags = [...kept.values()].filter((t) => (t.tagVersion || 1) < TAG_VERSION);
  if (needsTags.length) {
    job.phase = 'retag';
    for (const [i, t] of needsTags.entries()) {
      job.message = `Aktualisiere Tags vorhandener Titel (${i + 1}/${needsTags.length}) …`;
      const track = byId.get(t.id);
      try {
        await retag(job, dir, t, track);
        kept.set(t.id, { ...t, albumArtist: track.albumArtist, genre: track.genre, year: track.year, tagVersion: TAG_VERSION });
        job.retagged++;
      } catch {
        /* Datei bleibt unverändert */
      }
    }
  }

  const usedNames = new Set([...kept.values()].map((t) => t.file.toLowerCase()));
  const todo = playlist.tracks.filter((t) => !kept.has(t.id));
  job.items = todo.map((t) => {
    let file = `${sanitize(`${t.artist} - ${t.title}`, 150)}.mp3`;
    if (usedNames.has(file.toLowerCase())) file = `${sanitize(`${t.artist} - ${t.title}`, 140)} (${t.id.slice(-6)}).mp3`;
    usedNames.add(file.toLowerCase());
    return { id: t.id, title: t.title, artist: t.artist, album: t.album, file, status: 'waiting', progress: 0, error: null };
  });

  // Speichern nacheinander (mehrere Worker -> sonst gleichzeitige Schreibzugriffe auf dieselbe Datei)
  let saveChain = Promise.resolve();
  const saveManifest = (failed = []) => {
    saveChain = saveChain.catch(() => {}).then(() => writeCurrentManifest(failed));
    return saveChain;
  };
  const writeCurrentManifest = async (failed) => {
    const tracks = playlist.tracks
      .filter((t) => kept.has(t.id))
      .map((t) => ({ ...kept.get(t.id), title: t.title, artist: t.artist, album: t.album }));
    await writeManifest(folder, {
      playlistId: playlist.id,
      name: playlist.name,
      account: job.account || old?.account || null,
      cover: tracks.find((t) => t.cover)?.cover || null,
      createdAt: old?.createdAt || job.startedAt,
      updatedAt: new Date().toISOString(),
      trackCount: playlist.tracks.length,
      tracks,
      failed,
    });
  };

  // --- Cover aus der Musik-App holen ---------------------------------------
  if (todo.length) {
    job.phase = 'artwork';
    job.message = `Lade ${todo.length} Cover aus der Musik-App …`;
    try {
      await music.exportTrackArtwork(playlist.id, path.join(dir, COVER_DIR), todo.map((t) => t.id));
    } catch (e) {
      job.notice = 'Cover konnten nicht exportiert werden: ' + e.message;
    }
  }
  await saveManifest(old?.failed?.filter((f) => byId.has(f.id)) || []);

  // --- Downloads ------------------------------------------------------------
  if (job.paused) job.phaseBeforePause = 'download'; // während der Vorbereitung angehalten
  else {
    job.phase = 'download';
    job.message = todo.length ? `Lade ${todo.length} Titel von YouTube …` : 'Alles aktuell – keine neuen Titel.';
  }
  const ctx = { dir, settings, tmp: await fs.mkdtemp(path.join(os.tmpdir(), 'mp3export-')) };
  const yt = newYtState(settings, job);
  const ticker = setInterval(() => updateProgress(job), 300);

  // Titel, die schon in einer anderen exportierten Playlist liegen, werden kopiert statt geladen
  const reuse = await buildReuseIndex(folder, settings);
  const reuseRefs = new Map();
  for (const it of job.items) {
    const ref = reuse.find(byId.get(it.id));
    if (ref) reuseRefs.set(it.id, ref);
  }
  const reuseQueue = job.items.filter((it) => reuseRefs.has(it.id));
  const ytQueue = job.items.filter((it) => !reuseRefs.has(it.id));
  const downloadMessage = () =>
    reuseRefs.size
      ? `Lade ${ytQueue.length + job.items.filter((i) => i.status !== 'waiting' && !reuseRefs.has(i.id)).length} Titel von YouTube, ${reuseRefs.size} aus anderen Playlists übernommen …`
      : `Lade ${job.items.length} Titel von YouTube …`;
  if (!job.paused && job.items.length) job.message = downloadMessage();

  const worker = async () => {
    for (;;) {
      // Angehalten: warten, bis fortgesetzt oder abgebrochen wird
      while (job.paused && !job.cancelRequested) await sleep(400);
      if (job.cancelRequested || (!reuseQueue.length && !ytQueue.length)) break;

      let item;
      let ref = null;
      let release = null;
      if (reuseQueue.length) {
        // Übernahme braucht keinen YouTube-Platz
        item = reuseQueue.shift();
        ref = reuseRefs.get(item.id);
      } else {
        release = await acquireYt(job, yt);
        if (!release) break;
        if (job.paused) {
          release();
          continue;
        }
        item = ytQueue.shift();
        if (!item) {
          release();
          break;
        }
      }
      if (job.message === 'Wird fortgesetzt …') job.message = downloadMessage();
      const track = byId.get(item.id);
      try {
        let entry;
        if (ref) {
          try {
            entry = await reuseTrack(job, item, track, ctx, ref);
          } catch (e) {
            if (e.paused || job.cancelRequested) throw e;
            // Übernahme gescheitert (z. B. Quelldatei fehlt) -> normal von YouTube laden
            reuseRefs.delete(item.id);
            Object.assign(item, { status: 'waiting', progress: 0, reusedFrom: undefined });
            ytQueue.push(item);
            continue;
          }
        } else {
          if (yt.gaveUp) throw new Error('Übersprungen: YouTube blockiert weitere Downloads');
          entry = await downloadTrack(job, yt, item, track, ctx, null, release);
        }
        kept.set(item.id, entry);
        await saveManifest();
      } catch (e) {
        if (e.paused || (job.paused && !job.cancelRequested)) {
          // Beim Anhalten unterbrochen -> später erneut
          Object.assign(item, { status: 'waiting', progress: 0, error: null });
          (ref ? reuseQueue : ytQueue).unshift(item);
        } else {
          item.status = job.cancelRequested ? 'cancelled' : 'error';
          item.error = e.message;
        }
      } finally {
        release?.();
      }
    }
  };
  try {
    // Mehr Worker als YouTube-Plätze: Messen/Kodieren der fertigen Downloads läuft parallel weiter
    await Promise.all(Array.from({ length: CONCURRENCY * 2 }, worker));
  } finally {
    clearInterval(ticker);
    await fs.rm(ctx.tmp, { recursive: true, force: true });
  }

  const failed = job.items.filter((i) => i.status === 'error').map((i) => ({ id: i.id, title: i.title, artist: i.artist, error: i.error }));
  await saveManifest(failed);
  updateProgress(job);
  job.phase = job.cancelRequested ? 'cancelled' : 'finished';
  job.message = job.cancelRequested ? 'Abgebrochen.' : finishMessage(job);
  job.finishedAt = new Date().toISOString();
}

function finishMessage(job) {
  const added = job.items.filter((i) => i.status === 'done').length;
  const reused = job.items.filter((i) => i.status === 'done' && i.reusedFrom).length;
  const failed = job.items.filter((i) => i.status === 'error').length;
  const uncertain = job.items.filter((i) => i.uncertain).length;
  return `Fertig: ${added} neu${reused ? ` (davon ${reused} aus anderen Playlists übernommen)` : ''}, ${job.kept} unverändert, ${job.removed.length} entfernt, ${failed} fehlgeschlagen` +
    (uncertain ? `, ${uncertain} unsichere Treffer zum Prüfen` : '') + '.';
}

/** Ein geprüfter/ausgetauschter Titel gilt auch in den Export-Berichten nicht mehr als unsicher. */
function clearUncertainInJobs(playlistId, trackId) {
  for (const job of jobs.values()) {
    if (job.playlistId !== playlistId) continue;
    const item = job.items?.find((i) => i.id === trackId);
    if (!item?.uncertain) continue;
    item.uncertain = false;
    if (job.phase === 'finished') job.message = finishMessage(job);
  }
}

// ---------- Einzelne Titel: YouTube-Treffer prüfen / ersetzen ------------------------
const busyFolders = new Set();

async function loadTrackContext(folder, trackId) {
  const manifest = await readManifest(folder);
  if (!manifest) throw Object.assign(new Error('Playlist nicht gefunden'), { status: 404 });
  const entry = manifest.tracks.find((t) => t.id === trackId);
  if (!entry) throw Object.assign(new Error('Titel nicht gefunden'), { status: 404 });
  return { manifest, entry };
}

function pseudoJob() {
  return { procs: new Set(), cancelRequested: false, notice: null };
}

/** Alternative YouTube-Treffer für einen Titel. */
export async function findCandidates(folder, trackId) {
  const { entry } = await loadTrackContext(folder, trackId);
  const job = pseudoJob();
  const yt = newYtState(await getSettings());
  const candidates = await searchYouTube(job, yt, entry, 8);
  return {
    track: { id: entry.id, title: entry.title, artist: entry.artist, duration: entry.duration, youtubeId: entry.youtubeId },
    candidates: candidates.map((c) => ({ ...c, uncertain: isUncertain(c), current: c.id === entry.youtubeId })),
  };
}

export function parseVideoId(input) {
  const s = String(input || '').trim();
  const m = s.match(/(?:v=|youtu\.be\/|shorts\/|embed\/|music\.youtube\.com\/watch\?v=)([\w-]{11})/) || s.match(/^([\w-]{11})$/);
  if (!m) throw Object.assign(new Error('Keine gültige YouTube-Adresse oder Video-ID'), { status: 400 });
  return m[1];
}

/** Ersetzt die MP3 eines Titels durch ein anderes YouTube-Video. */
export async function replaceTrack(folder, trackId, videoInput) {
  const videoId = parseVideoId(videoInput);
  const { manifest, entry } = await loadTrackContext(folder, trackId);
  if (activeJobFor(manifest.playlistId) || busyFolders.has(folder)) {
    throw Object.assign(new Error('Für diese Playlist läuft gerade ein Download. Bitte warten.'), { status: 409 });
  }
  busyFolders.add(folder);
  const job = pseudoJob();
  const dir = path.join(EXPORT_DIR, folder);
  const settings = { ...(await getSettings()) };
  const ctx = { dir, settings, tmp: await fs.mkdtemp(path.join(os.tmpdir(), 'mp3export-')) };
  try {
    // Aktuelle Metadaten aus der Musik-App (Fallback: Manifest)
    let track = { ...entry, position: manifest.tracks.indexOf(entry) + 1, total: manifest.tracks.length };
    try {
      const pl = await music.getPlaylist(manifest.playlistId);
      const idx = pl.tracks.findIndex((t) => t.id === trackId);
      if (idx >= 0) track = { ...pl.tracks[idx], position: idx + 1, total: pl.tracks.length };
    } catch {}
    if (!(await exists(path.join(dir, COVER_DIR, `${trackId}.jpg`)))) {
      await music.exportTrackArtwork(manifest.playlistId, path.join(dir, COVER_DIR), [trackId]).catch(() => {});
    }
    const yt = newYtState(settings);
    const video = await videoInfo(job, yt, videoId, track);
    const item = { file: entry.file, progress: 0 };
    const newEntry = await downloadTrack(job, yt, item, track, ctx, video);

    const fresh = await readManifest(folder);
    fresh.tracks = fresh.tracks.map((t) => (t.id === trackId ? { ...t, ...newEntry } : t));
    fresh.updatedAt = new Date().toISOString();
    await writeManifest(folder, fresh);
    clearUncertainInJobs(manifest.playlistId, trackId);
    return fresh.tracks.find((t) => t.id === trackId);
  } finally {
    busyFolders.delete(folder);
    await fs.rm(ctx.tmp, { recursive: true, force: true });
  }
}

/**
 * Löscht eine exportierte Playlist: Der Ordner wandert in den macOS-Papierkorb (wiederherstellbar).
 * Die Playlist in Apple Music bleibt unverändert.
 */
export async function deleteExport(folder) {
  const manifest = await readManifest(folder);
  if (!manifest) throw Object.assign(new Error('Playlist nicht gefunden'), { status: 404 }); // nur Ordner mit Manifest
  if (activeJobFor(manifest.playlistId) || busyFolders.has(folder)) {
    throw Object.assign(new Error('Für diese Playlist läuft gerade ein Download. Bitte erst abbrechen oder warten.'), { status: 409 });
  }
  const target = path.join(EXPORT_DIR, folder);
  let restore = 'Papierkorb des Macs';
  try {
    await moveToTrash(target);
  } catch (e) {
    // Der Hintergrunddienst (launchd) darf den Papierkorb nicht verwenden (macOS-Fehler 512/-8013).
    // Liegt der Ordner in OneDrive, wird er direkt gelöscht: OneDrive behält ihn 30 Tage in seinem Papierkorb.
    if (!isInOneDrive(target)) throw e;
    await fs.rm(target, { recursive: true, force: true });
    restore = 'OneDrive-Papierkorb (onedrive.live.com, 30 Tage)';
  }
  return { name: manifest.name, tracks: manifest.tracks.length, restore };
}

function isInOneDrive(p) {
  const cloud = path.join(os.homedir(), 'Library', 'CloudStorage') + path.sep;
  return p.startsWith(cloud) && /^OneDrive/i.test(p.slice(cloud.length));
}

/**
 * Legt eine Datei/einen Ordner über die macOS-API (NSFileManager.trashItem) in den Papierkorb.
 * Funktioniert auch für OneDrive-Dateien (File Provider) und ohne Finder-Steuerung, also auch
 * aus dem Hintergrunddienst heraus. Ein direktes Verschieben nach ~/.Trash ist dort nicht erlaubt.
 */
function moveToTrash(target) {
  const script = `ObjC.import('Foundation');
    function run(argv) {
      const err = $();
      const ok = $.NSFileManager.defaultManager.trashItemAtURLResultingItemURLError($.NSURL.fileURLWithPath(argv[0]), $(), err);
      return ok ? 'OK' : 'FEHLER: ' + ObjC.unwrap(err.localizedDescription);
    }`;
  return new Promise((resolve, reject) => {
    const child = spawn('osascript', ['-l', 'JavaScript', '-e', script, target], { env: ENV });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    child.on('error', reject);
    child.on('close', () => {
      if (out.trim() === 'OK') return resolve();
      console.error('Papierkorb fehlgeschlagen:', target, out.trim());
      reject(new Error(`Ordner konnte nicht in den Papierkorb verschoben werden: ${out.trim().replace(/^FEHLER: /, '')}`));
    });
  });
}

/** Markiert einen Treffer als geprüft ("passt so"). */
export async function verifyTrack(folder, trackId, verified = true) {
  const { manifest } = await loadTrackContext(folder, trackId);
  if (activeJobFor(manifest.playlistId)) {
    throw Object.assign(new Error('Für diese Playlist läuft gerade ein Download – bitte danach bestätigen.'), { status: 409 });
  }
  manifest.tracks = manifest.tracks.map((t) => (t.id === trackId ? { ...t, verified } : t));
  await writeManifest(folder, manifest);
  if (verified) clearUncertainInJobs(manifest.playlistId, trackId);
  return manifest.tracks.find((t) => t.id === trackId);
}
