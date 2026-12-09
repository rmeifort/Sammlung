// Zugriff auf die macOS-Musik-App (Apple Music) per JXA / AppleScript.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const run = promisify(execFile);
const here = path.dirname(fileURLToPath(import.meta.url));
const ARTWORK_SCRIPT = path.join(here, '..', 'scripts', 'export-artwork.applescript');
const TRACK_ARTWORK_SCRIPT = path.join(here, '..', 'scripts', 'track-artwork.applescript');

async function jxa(code) {
  const { stdout } = await run('osascript', ['-l', 'JavaScript', '-e', code], {
    maxBuffer: 64 * 1024 * 1024,
    timeout: 120_000,
  });
  return JSON.parse(stdout);
}

// Persistent IDs sind 16 Hex-Zeichen. Alles andere wird abgelehnt (Schutz vor Script-Injection).
export function assertId(id) {
  if (!/^[0-9A-F]{16}$/i.test(String(id))) throw new Error('Ungültige Playlist-ID');
  return String(id).toUpperCase();
}

/** Prüft, ob die Musik-App per Skript erreichbar ist (löst beim ersten Mal die macOS-Freigabe aus). */
export async function checkAccess() {
  return jxa(`JSON.stringify({ playlists: Application('Music').userPlaylists.length })`);
}

/**
 * Alle eigenen und abonnierten Playlists (ohne Systemlisten wie "Musik" und ohne Ordner).
 *
 * "Zuletzt gehört": Die Musik-App gibt per Skript nicht preis, wann eine Playlist gespielt wurde,
 * nur wann jeder Titel zuletzt lief. Daraus wird es rekonstruiert:
 *  1. Wiedergaben werden zu Hör-Sessions gruppiert (Pause > 30 Min. = neue Session).
 *  2. Jede Session wird der Playlist zugeordnet, die die meisten ihrer Titel enthält, mit Bonus,
 *     wenn die Titel in der Reihenfolge der Playlist liefen. So zieht ein einzelner Titel, der
 *     zufällig auch in anderen Playlists steckt, diese nicht nach oben.
 *  3. lastPlayed = Ende der letzten Session, die der Playlist zugeordnet wurde.
 */
export async function listPlaylists() {
  return jxa(`
    const m = Application('Music');
    const out = [];
    const lists = [];
    for (const [coll, subscribed] of [[m.userPlaylists, false], [m.subscriptionPlaylists, true]]) {
      const ids = coll.persistentID(), names = coll.name(), kinds = coll.specialKind(), fav = coll.favorited();
      const smart = subscribed ? [] : coll.smart();
      for (let i = 0; i < ids.length; i++) {
        if (kinds[i] !== 'none') continue;
        let count = 0, duration = 0, lastAdded = 0, tids = [], played = [];
        try {
          const t = coll[i].tracks;
          count = t.length;
          duration = coll[i].duration();
          if (count) {
            for (const d of t.dateAdded()) if (d && d > lastAdded) lastAdded = d;
            tids = t.persistentID();
            played = t.playedDate().map((d) => (d ? d.getTime() : 0));
          }
        } catch (e) {}
        const pos = new Map();
        tids.forEach((t, j) => { if (!pos.has(t)) pos.set(t, j); });
        lists.push({ pos, size: count || 1, won: 0 });
        out.push({
          id: ids[i], name: names[i], smart: !!smart[i], subscribed, favorited: !!fav[i],
          trackCount: count, duration, order: out.length,
          lastAdded: lastAdded ? lastAdded.toISOString() : null, lastPlayed: null,
        });
        lists[lists.length - 1].played = played;
        lists[lists.length - 1].tids = tids;
      }
    }

    // Letzte Wiedergabe je Titel -> Sessions
    const last = new Map();
    for (const l of lists) l.tids.forEach((t, j) => { if (l.played[j]) last.set(t, l.played[j]); });
    const plays = [...last.entries()].sort((a, b) => a[1] - b[1]);
    const GAP = 30 * 60 * 1000;
    const sessions = [];
    let cur = null;
    for (const [t, ts] of plays) {
      if (!cur || ts - cur.end > GAP) sessions.push((cur = { end: ts, tracks: [] }));
      cur.tracks.push(t);
      cur.end = ts;
    }

    for (const s of sessions) {
      let best = -1, bestScore = 0;
      lists.forEach((l, k) => {
        const idx = [];
        for (const t of s.tracks) if (l.pos.has(t)) idx.push(l.pos.get(t));
        if (!idx.length || (s.tracks.length >= 2 && idx.length < 2)) return;
        let seq = 0;
        for (let j = 1; j < idx.length; j++) { const d = idx[j] - idx[j - 1]; if (d >= 1 && d <= 3) seq++; }
        const score = idx.length + seq + idx.length / l.size;
        if (score > bestScore) { bestScore = score; best = k; }
      });
      if (best >= 0) lists[best].won = Math.max(lists[best].won, s.end);
    }
    lists.forEach((l, k) => { if (l.won) out[k].lastPlayed = new Date(l.won).toISOString(); });
    JSON.stringify(out);
  `);
}

/** Playlist-Infos inkl. aller Titel in der aktuellen Reihenfolge. */
export async function getPlaylist(id) {
  id = assertId(id);
  return jxa(`
    const m = Application('Music');
    const pl = m.playlists.whose({ persistentID: '${id}' })[0];
    const t = pl.tracks;
    const ids = t.persistentID(), names = t.name(), artists = t.artist(), albums = t.album(), durs = t.duration();
    const years = t.year(), genres = t.genre(), albumArtists = t.albumArtist(), composers = t.composer(), discs = t.discNumber();
    const seen = {};
    const tracks = [];
    for (let i = 0; i < ids.length; i++) {
      if (seen[ids[i]]) continue;
      seen[ids[i]] = true;
      tracks.push({
        id: ids[i], title: names[i], artist: artists[i], album: albums[i], duration: Math.round(durs[i] || 0),
        year: years[i] || null, genre: genres[i] || '', albumArtist: albumArtists[i] || '', composer: composers[i] || '', disc: discs[i] || null,
      });
    }
    JSON.stringify({ id: '${id}', name: pl.name(), tracks });
  `);
}

/** Exportiert die Cover der angegebenen Titel als <outDir>/<TrackID>.jpg. */
export async function exportTrackArtwork(playlistId, outDir, trackIds) {
  if (!trackIds.length) return 0;
  await fs.mkdir(outDir, { recursive: true });
  const { stdout } = await run('osascript', [ARTWORK_SCRIPT, assertId(playlistId), outDir, trackIds.join(',')], {
    timeout: 15 * 60_000,
  });
  return Number(stdout.trim()) || 0;
}

/** Exportiert das Cover eines einzelnen Titels nach outFile. Liefert true, wenn eines vorhanden war. */
export async function exportSingleTrackArtwork(playlistId, trackId, outFile) {
  await fs.mkdir(path.dirname(outFile), { recursive: true });
  const { stdout } = await run('osascript', [TRACK_ARTWORK_SCRIPT, assertId(playlistId), assertId(trackId), outFile], {
    timeout: 30_000,
  });
  return stdout.trim() === '1';
}

/** Exportiert das erste vorhandene Cover der Playlist als <outDir>/<PlaylistID>.jpg. */
export async function exportPlaylistCover(playlistId, outDir) {
  await fs.mkdir(outDir, { recursive: true });
  const { stdout } = await run('osascript', [ARTWORK_SCRIPT, assertId(playlistId), outDir, 'first'], {
    timeout: 60_000,
  });
  return Number(stdout.trim()) > 0;
}

/** Name und Profilbild des macOS-Benutzers (dient als Konto-Icon). */
export async function systemUser() {
  let name = process.env.USER;
  try {
    name = (await run('id', ['-F'])).stdout.trim() || name;
  } catch {}
  return { name };
}

export async function systemUserPicture() {
  try {
    const { stdout } = await run('dscl', ['.', '-read', `/Users/${process.env.USER}`, 'JPEGPhoto'], {
      maxBuffer: 16 * 1024 * 1024,
    });
    const hex = stdout.replace(/^JPEGPhoto:/, '').replace(/\s+/g, '');
    if (!/^[0-9a-f]+$/i.test(hex) || hex.length < 100) return null;
    return Buffer.from(hex, 'hex');
  } catch {
    return null;
  }
}
