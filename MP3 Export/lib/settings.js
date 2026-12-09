// Einstellungen der App (data/settings.json).
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'settings.json');

export const BROWSERS = ['chrome', 'safari', 'firefox', 'edge', 'brave'];
export const DEFAULTS = {
  normalize: true, // Lautstärke angleichen (EBU R128 / loudnorm)
  loudness: -14, // Ziel-Lautheit in LUFS (Streaming-Standard)
  cookiesBrowser: null, // Browser, dessen YouTube-Cookies bei Bot-Sperren verwendet werden
};

let cache = null;

export async function getSettings() {
  if (cache) return cache;
  try {
    cache = { ...DEFAULTS, ...JSON.parse(await fs.readFile(FILE, 'utf8')) };
  } catch {
    cache = { ...DEFAULTS };
  }
  return cache;
}

export async function updateSettings(patch) {
  const s = { ...(await getSettings()) };
  if ('normalize' in patch) s.normalize = !!patch.normalize;
  if ('loudness' in patch) {
    const v = Number(patch.loudness);
    if (!Number.isFinite(v) || v < -24 || v > -8) throw new Error('Lautheit muss zwischen -24 und -8 LUFS liegen');
    s.loudness = v;
  }
  if ('cookiesBrowser' in patch) {
    if (patch.cookiesBrowser && !BROWSERS.includes(patch.cookiesBrowser)) throw new Error('Unbekannter Browser');
    s.cookiesBrowser = patch.cookiesBrowser || null;
  }
  await fs.mkdir(path.dirname(FILE), { recursive: true });
  await fs.writeFile(FILE, JSON.stringify(s, null, 2));
  cache = s;
  return s;
}
