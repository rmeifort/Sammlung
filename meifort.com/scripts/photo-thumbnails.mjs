#!/usr/bin/env node
// Rüstet vorhandene Fotos nach: erzeugt Vorschaubilder (photos.thumb_path) und verkleinert
// zu große Originale auf höchstens 2560 px – mit denselben Werten wie der Upload im Browser
// (src/lib/imageResize.ts). Die Umrechnung läuft in Chrome ohne Fenster, daher werden
// EXIF-Daten (z. B. GPS) entfernt und die Ausrichtung bleibt richtig.
//
// Aufruf:  node scripts/photo-thumbnails.mjs             lokale Supabase-Instanz
//          node scripts/photo-thumbnails.mjs --remote    Produktion (verknüpftes Projekt)
//          … --dry-run                                   nur anzeigen, nichts ändern
// Bearbeitet nur Fotos ohne Vorschaubild; ein erneuter Lauf ist daher unschädlich.

import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { hasChrome, withChrome } from './lib/chrome.mjs';

const REMOTE = process.argv.includes('--remote');
const DRY = process.argv.includes('--dry-run');
const target = REMOTE ? ['--remote'] : [];
const MAX_SIDE = 2560, QUALITY = 0.85, MIN_BYTES = 600 * 1024, THUMB_SIDE = 800, THUMB_QUALITY = 0.8;
const RESIZABLE = new Set(['image/jpeg', 'image/webp', 'image/heic', 'image/heif', 'image/avif']);

const supabase = (args) => execFileSync('supabase', [...args, ...target], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 << 20 });
const sql = (query) => JSON.parse(supabase(['db', 'query', '--read-only', '-o', 'json', query])).rows ?? [];
// Schreibende Befehle: die CLI verlangt für die Produktion eine Bestätigung (--yes)
const write = (args) => supabase([...args, '--yes']);
const exec = (query) => write(['db', 'query', query]);
const lit = (v) => (v === null ? 'NULL' : `'${String(v).replace(/'/g, "''")}'`);

if (!hasChrome()) {
  console.error('Google Chrome nicht gefunden (CHROME_PATH setzen)');
  process.exit(1);
}

const photos = sql('SELECT id, file_path, mime_type FROM public.photos WHERE thumb_path IS NULL ORDER BY created_at');
console.log(`${REMOTE ? 'Produktion' : 'Lokal'}: ${photos.length} Foto(s) ohne Vorschaubild${DRY ? ' (Testlauf)' : ''}`);
if (photos.length === 0) process.exit(0);

const work = mkdtempSync(join(tmpdir(), 'meifort-thumbs-'));
let done = 0, failed = 0;
try {
  await withChrome({}, async ({ send, evaluate }) => {
    await send('Page.navigate', { url: 'about:blank' });
    for (const photo of photos) {
      const local = join(work, 'original');
      try {
        supabase(['storage', 'cp', `ss:///photos/${photo.file_path}`, local, '--experimental']);
        const bytes = readFileSync(local);
        const mime = photo.mime_type || (/\.png$/i.test(photo.file_path) ? 'image/png' : 'image/jpeg');
        const shrink = RESIZABLE.has(mime);
        const result = await evaluate(`(async () => {
          const bin = Uint8Array.from(atob(${JSON.stringify(bytes.toString('base64'))}), (c) => c.charCodeAt(0));
          const bitmap = await createImageBitmap(new Blob([bin], { type: ${JSON.stringify(mime)} }), { imageOrientation: 'from-image' });
          const encode = async (maxSide, quality) => {
            const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
            const canvas = new OffscreenCanvas(Math.round(bitmap.width * scale), Math.round(bitmap.height * scale));
            const ctx = canvas.getContext('2d');
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
            const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality });
            const buf = new Uint8Array(await blob.arrayBuffer());
            let s = ''; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
            return btoa(s);
          };
          const big = Math.max(bitmap.width, bitmap.height) > ${MAX_SIDE};
          const full = ${shrink} && (big || ${bytes.length} >= ${MIN_BYTES}) ? await encode(${MAX_SIDE}, ${QUALITY}) : null;
          return { width: bitmap.width, height: bitmap.height, full, thumb: await encode(${THUMB_SIDE}, ${THUMB_QUALITY}) };
        })()`);
        if (!result?.thumb) throw new Error('Bild nicht lesbar');

        const base = photo.file_path.replace(/\.[^./]+$/, '');
        const thumbPath = `${base}.thumb.jpg`;
        const thumbFile = join(work, 'thumb.jpg');
        writeFileSync(thumbFile, Buffer.from(result.thumb, 'base64'));

        let newPath = null, newSize = null;
        const fullBytes = result.full ? Buffer.from(result.full, 'base64') : null;
        if (fullBytes && fullBytes.length < bytes.length) {
          newPath = `${base}-k.jpg`;
          newSize = fullBytes.length;
          writeFileSync(join(work, 'full.jpg'), fullBytes);
        }
        const info = `${photo.file_path}: ${result.width}×${result.height}, ${Math.round(bytes.length / 1024)} KB` +
          (newPath ? ` → verkleinert ${Math.round(newSize / 1024)} KB` : ' (Original bleibt)') +
          `, Vorschau ${Math.round(statSync(thumbFile).size / 1024)} KB`;
        if (DRY) { console.log(`  · ${info}`); continue; }

        write(['storage', 'cp', thumbFile, `ss:///photos/${thumbPath}`, '--content-type', 'image/jpeg', '--experimental']);
        if (newPath) write(['storage', 'cp', join(work, 'full.jpg'), `ss:///photos/${newPath}`, '--content-type', 'image/jpeg', '--experimental']);
        exec(`UPDATE public.photos SET thumb_path = ${lit(thumbPath)}` +
          (newPath ? `, file_path = ${lit(newPath)}, file_size = ${newSize}, mime_type = 'image/jpeg'` : '') +
          ` WHERE id = ${lit(photo.id)}`);
        if (newPath) write(['storage', 'rm', `ss:///photos/${photo.file_path}`, '--experimental']);
        console.log(`  ✓ ${info}`);
        done++;
      } catch (e) {
        failed++;
        const detail = (e.stderr?.toString() || e.message).split('\n').filter((l) => l.trim() && !/^Loading config|^Target:/.test(l)).slice(-3).join(' | ');
        console.log(`  ✗ ${photo.file_path}: ${detail} ${e.stdout ? '| ' + e.stdout.toString().trim().slice(0, 300) : ''}`);
      } finally {
        rmSync(local, { force: true });
      }
    }
  });
} finally {
  rmSync(work, { recursive: true, force: true });
}
console.log(DRY ? 'Testlauf beendet.' : `Fertig: ${done} bearbeitet, ${failed} fehlgeschlagen.`);
process.exit(failed ? 1 : 0);
