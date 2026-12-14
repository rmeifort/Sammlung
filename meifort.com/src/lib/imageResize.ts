// Verkleinert Fotos vor dem Hochladen im Browser: längste Seite höchstens MAX_SIDE Pixel,
// gespeichert als JPEG. Das spart Speicher und Ladezeit im Fotoalbum und entfernt dabei
// die EXIF-Daten (z. B. GPS-Position) aus der Datei. Die Ausrichtung (Hochformat) bleibt
// erhalten, weil der Browser sie beim Einlesen anwendet.
// PNG/GIF/SVG (Transparenz, Animation, Grafiken) und kleine Dateien bleiben unverändert.

const MAX_SIDE = 2560;
const QUALITY = 0.85;
const MIN_BYTES = 600 * 1024; // kleinere Dateien lohnen den Aufwand nicht
const RESIZABLE = new Set(['image/jpeg', 'image/webp', 'image/heic', 'image/heif', 'image/avif']);

export async function shrinkImage(file: File): Promise<File> {
  if (!RESIZABLE.has(file.type) || typeof createImageBitmap !== 'function') return file;
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    return file; // Format kann der Browser nicht lesen (z. B. HEIC außerhalb von Safari)
  }
  try {
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size < MIN_BYTES) return file;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', QUALITY));
    if (!blob || blob.size >= file.size) return file;
    const name = file.name.replace(/\.[^.]+$/, '') + '.jpg';
    return new File([blob], name, { type: 'image/jpeg', lastModified: file.lastModified });
  } finally {
    bitmap.close();
  }
}
