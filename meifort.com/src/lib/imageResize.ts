// Verkleinert Fotos vor dem Hochladen im Browser: längste Seite höchstens MAX_SIDE Pixel,
// gespeichert als JPEG. Das spart Speicher und Ladezeit im Fotoalbum und entfernt dabei
// die EXIF-Daten (z. B. GPS-Position) aus der Datei. Die Ausrichtung (Hochformat) bleibt
// erhalten, weil der Browser sie beim Einlesen anwendet.
// PNG/GIF/SVG (Transparenz, Animation, Grafiken) und kleine Dateien bleiben unverändert.
// Zusätzlich entsteht für jedes Foto ein Vorschaubild (makeThumbnail) für Übersichten.

const MAX_SIDE = 2560;
const QUALITY = 0.85;
const MIN_BYTES = 600 * 1024; // kleinere Dateien lohnen den Aufwand nicht
const RESIZABLE = new Set(['image/jpeg', 'image/webp', 'image/heic', 'image/heif', 'image/avif']);

const THUMB_SIDE = 800;
const THUMB_QUALITY = 0.8;

async function readBitmap(file: Blob): Promise<ImageBitmap | null> {
  if (typeof createImageBitmap !== 'function') return null;
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    return null; // Format kann der Browser nicht lesen (z. B. HEIC außerhalb von Safari)
  }
}

function toJpeg(bitmap: ImageBitmap, maxSide: number, quality: number): Promise<Blob | null> {
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) return Promise.resolve(null);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
}

export async function shrinkImage(file: File): Promise<File> {
  if (!RESIZABLE.has(file.type)) return file;
  const bitmap = await readBitmap(file);
  if (!bitmap) return file;
  try {
    const needsScaling = Math.max(bitmap.width, bitmap.height) > MAX_SIDE;
    if (!needsScaling && file.size < MIN_BYTES) return file;
    const blob = await toJpeg(bitmap, MAX_SIDE, QUALITY);
    if (!blob || blob.size >= file.size) return file;
    const name = file.name.replace(/\.[^.]+$/, '') + '.jpg';
    return new File([blob], name, { type: 'image/jpeg', lastModified: file.lastModified });
  } finally {
    bitmap.close();
  }
}

/** Kleines Vorschaubild (längste Seite 800 px, JPEG) für Übersichten; null, wenn nicht lesbar */
export async function makeThumbnail(file: Blob): Promise<Blob | null> {
  const bitmap = await readBitmap(file);
  if (!bitmap) return null;
  try {
    return await toJpeg(bitmap, THUMB_SIDE, THUMB_QUALITY);
  } finally {
    bitmap.close();
  }
}
