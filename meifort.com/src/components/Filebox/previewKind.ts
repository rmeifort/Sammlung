// Welche Dateien die Filebox-Vorschau darstellen kann (nach Endung bzw. MIME-Typ)

export type PreviewKind = 'image' | 'audio' | 'video' | 'pdf' | 'text' | 'csv' | 'docx' | 'xlsx' | 'pptx' | 'legacy-office';

const EXT_KIND: Record<string, PreviewKind> = {};
const add = (kind: PreviewKind, exts: string[]) => exts.forEach((e) => {EXT_KIND[e] = kind;});
add('image', ['jpg', 'jpeg', 'jfif', 'png', 'gif', 'webp', 'svg', 'bmp', 'ico', 'avif', 'apng']);
add('audio', ['mp3', 'wav', 'ogg', 'oga', 'opus', 'm4a', 'aac', 'flac', 'weba']);
add('video', ['mp4', 'm4v', 'webm', 'mov', 'ogv', 'mkv']);
add('pdf', ['pdf']);
add('csv', ['csv', 'tsv']);
add('text', [
'txt', 'md', 'markdown', 'log', 'json', 'xml', 'yml', 'yaml', 'toml', 'ini', 'conf', 'cfg', 'env',
'html', 'htm', 'css', 'scss', 'js', 'mjs', 'cjs', 'ts', 'tsx', 'jsx', 'py', 'rb', 'php', 'java', 'kt',
'c', 'h', 'cpp', 'hpp', 'cs', 'go', 'rs', 'swift', 'sh', 'bash', 'zsh', 'ps1', 'bat', 'sql', 'vtt', 'srt']);
add('docx', ['docx']);
add('xlsx', ['xlsx', 'xlsm']);
add('pptx', ['pptx']);
add('legacy-office', ['doc', 'xls', 'ppt', 'odt', 'ods', 'odp', 'rtf']);

export function getPreviewKind(name: string, mime?: string | null): PreviewKind | null {
  const ext = name.includes('.') ? name.split('.').pop()!.toLowerCase() : '';
  if (EXT_KIND[ext]) return EXT_KIND[ext];
  if (!mime) return null;
  if (mime.startsWith('image/') && !mime.includes('heic') && !mime.includes('tiff')) return 'image';
  if (mime.startsWith('audio/')) return 'audio';
  if (mime.startsWith('video/')) return 'video';
  if (mime === 'application/pdf') return 'pdf';
  if (mime === 'text/csv') return 'csv';
  if (mime.startsWith('text/') || mime === 'application/json' || mime === 'application/xml') return 'text';
  return null;
}
