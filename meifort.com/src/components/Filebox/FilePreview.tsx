import { useEffect, useRef, useState } from 'react';
import { Download, FileQuestion, Loader2, Music } from 'lucide-react';

/**
 * Dateivorschau der Filebox – alles wird direkt im Browser dargestellt,
 * ohne externe Viewer-Dienste (die könnten lokale/signierte URLs ohnehin nicht abrufen).
 */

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

const TEXT_LIMIT = 2 * 1024 * 1024; // 2 MB Text anzeigen, Rest abschneiden
const TABLE_ROW_LIMIT = 1000;

interface Props {
  name: string;
  url: string;
  mime?: string | null;
  size?: number;
  onDownload: () => void;
}

export default function FilePreview({ name, url, mime, size, onDownload }: Props) {
  const kind = getPreviewKind(name, mime);
  const [failed, setFailed] = useState(false);

  useEffect(() => {setFailed(false);}, [url]);

  const fallback = (reason: string) =>
  <div className="flex flex-col items-center gap-3 text-center text-text-muted py-10 px-4">
      <FileQuestion className="w-12 h-12 opacity-60" />
      <p className="text-text font-medium">Keine Vorschau möglich</p>
      <p className="text-sm max-w-sm">{reason}</p>
      <button
      onClick={onDownload}
      className="mt-2 flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors text-sm">

        <Download className="w-4 h-4" /> Herunterladen
      </button>
    </div>;


  if (!kind) return fallback('Für dieses Dateiformat gibt es keine Vorschau im Browser.');
  if (kind === 'legacy-office') {
    return fallback('Ältere Office- und OpenDocument-Formate (.doc, .xls, .ppt, .odt …) können im Browser nicht angezeigt werden. Bitte herunterladen und lokal öffnen.');
  }
  if (failed) return fallback('Dein Browser kann diese Datei nicht abspielen bzw. anzeigen (z. B. nicht unterstützter Codec).');

  switch (kind) {
    case 'image':
      return <img src={url} alt={name} onError={() => setFailed(true)} className="max-w-full max-h-[60vh] object-contain rounded-lg" />;
    case 'audio':
      return (
        <div className="w-full max-w-md p-6 bg-surface rounded-xl flex flex-col items-center gap-4">
          <div className="w-24 h-24 bg-primary/10 rounded-full flex items-center justify-center">
            <Music className="w-12 h-12 text-primary" />
          </div>
          <p className="text-text font-medium text-center break-all">{name}</p>
          <audio controls autoPlay className="w-full" src={url} onError={() => setFailed(true)} />
        </div>);

    case 'video':
      return <video controls autoPlay playsInline className="max-w-full max-h-[60vh] rounded-lg bg-black" src={url} onError={() => setFailed(true)} />;
    default:
      return <BlobPreview kind={kind} url={url} size={size} onFail={() => setFailed(true)} />;
  }
}

/** Formate, die erst geladen und im Browser umgewandelt werden müssen. */
function BlobPreview({ kind, url, size, onFail }: {kind: PreviewKind;url: string;size?: number;onFail: () => void;}) {
  const [state, setState] = useState<
    {status: 'loading';} |
    {status: 'pdf';objectUrl: string;} |
    {status: 'text';text: string;truncated: boolean;} |
    {status: 'table';sheets: {name: string;rows: string[][];truncated: boolean;}[];} |
    {status: 'slides';slides: string[][];} |
    {status: 'docx';}>(
    { status: 'loading' });
  const [sheetIndex, setSheetIndex] = useState(0);
  const docxRef = useRef<HTMLDivElement>(null);
  const docxBlob = useRef<Blob | null>(null);

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;
    setState({ status: 'loading' });
    setSheetIndex(0);

    (async () => {
      try {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);

        if (kind === 'text' || kind === 'csv') {
          const blob = await response.blob();
          const truncated = blob.size > TEXT_LIMIT;
          const text = await blob.slice(0, TEXT_LIMIT).text();
          if (cancelled) return;
          if (kind === 'csv') {
            const rows = parseCsv(text);
            setState({ status: 'table', sheets: [{ name: 'Tabelle', rows: rows.slice(0, TABLE_ROW_LIMIT), truncated: truncated || rows.length > TABLE_ROW_LIMIT }] });
          } else {
            setState({ status: 'text', text, truncated });
          }
          return;
        }

        const blob = await response.blob();
        if (cancelled) return;

        if (kind === 'pdf') {
          objectUrl = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
          setState({ status: 'pdf', objectUrl });
        } else if (kind === 'docx') {
          docxBlob.current = blob;
          setState({ status: 'docx' });
        } else if (kind === 'xlsx') {
          const sheets = await readXlsx(blob);
          if (!cancelled) setState({ status: 'table', sheets });
        } else if (kind === 'pptx') {
          const slides = await readPptx(blob);
          if (!cancelled) setState({ status: 'slides', slides });
        }
      } catch (error) {
        console.error('Vorschau fehlgeschlagen:', error);
        if (!cancelled) onFail();
      }
    })();

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, url]);

  // Word-Dokument rendern, sobald der Container im DOM ist
  useEffect(() => {
    if (state.status !== 'docx' || !docxRef.current || !docxBlob.current) return;
    const container = docxRef.current;
    container.innerHTML = '';
    import('docx-preview').
    then(({ renderAsync }) => renderAsync(docxBlob.current!, container, undefined, {
      inWrapper: true,
      ignoreLastRenderedPageBreak: true,
      experimental: true
    })).
    catch((error) => {console.error('Word-Vorschau fehlgeschlagen:', error);onFail();});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.status]);

  if (state.status === 'loading') {
    return (
      <div className="flex flex-col items-center gap-3 text-text-muted py-10">
        <Loader2 className="w-8 h-8 animate-spin" />
        <p>Vorschau wird geladen{size && size > 10 * 1024 * 1024 ? ' (große Datei, bitte etwas Geduld)' : ''} …</p>
      </div>);

  }

  if (state.status === 'pdf') {
    return <iframe src={state.objectUrl} title="PDF-Vorschau" className="w-full h-[65vh] rounded-lg bg-white border-0" />;
  }

  if (state.status === 'text') {
    return (
      <div className="w-full">
        <pre className="w-full max-h-[62vh] overflow-auto p-4 bg-surface rounded-lg text-xs sm:text-sm text-text whitespace-pre-wrap break-words font-mono text-left">
          {state.text}
        </pre>
        {state.truncated && <p className="text-xs text-text-muted mt-2">Nur die ersten 2 MB werden angezeigt.</p>}
      </div>);

  }

  if (state.status === 'docx') {
    return <div ref={docxRef} className="w-full max-h-[65vh] overflow-auto rounded-lg bg-white text-black docx-preview-host" />;
  }

  if (state.status === 'slides') {
    if (state.slides.length === 0) return <p className="text-text-muted py-10">Die Präsentation enthält keinen Text.</p>;
    return (
      <div className="w-full max-h-[65vh] overflow-auto flex flex-col gap-3">
        <p className="text-xs text-text-muted">Textvorschau – Bilder und Layout werden nicht dargestellt.</p>
        {state.slides.map((lines, i) =>
        <div key={i} className="p-4 bg-surface rounded-lg border border-border text-left">
            <p className="text-xs text-text-muted mb-2">Folie {i + 1}</p>
            {lines.length === 0 ?
          <p className="text-sm text-text-muted italic">(kein Text)</p> :
          lines.map((line, j) => <p key={j} className={j === 0 ? 'font-semibold text-text' : 'text-sm text-text'}>{line}</p>)}
          </div>
        )}
      </div>);

  }

  // Tabellen (CSV / Excel)
  const sheet = state.sheets[sheetIndex] ?? state.sheets[0];
  if (!sheet) return <p className="text-text-muted py-10">Die Tabelle ist leer.</p>;
  return (
    <div className="w-full flex flex-col gap-2">
      {state.sheets.length > 1 &&
      <div className="flex gap-1 flex-wrap">
          {state.sheets.map((s, i) =>
        <button
          key={i}
          onClick={() => setSheetIndex(i)}
          className={`px-3 py-1 rounded-md text-xs ${i === sheetIndex ? 'bg-primary text-primary-foreground' : 'bg-muted text-text hover:bg-muted/80'}`}>

              {s.name}
            </button>
        )}
        </div>
      }
      <div className="w-full max-h-[60vh] overflow-auto rounded-lg border border-border bg-surface">
        {sheet.rows.length === 0 ?
        <p className="p-4 text-sm text-text-muted">Dieses Blatt ist leer.</p> :

        <table className="text-xs sm:text-sm text-text border-collapse">
            <tbody>
              {sheet.rows.map((row, r) =>
            <tr key={r} className={r === 0 ? 'font-semibold bg-muted/60' : 'odd:bg-muted/20'}>
                  {row.map((cell, c) =>
              <td key={c} className="px-2 py-1 border border-border/60 whitespace-pre-wrap align-top max-w-xs">{cell}</td>
              )}
                </tr>
            )}
            </tbody>
          </table>
        }
      </div>
      {sheet.truncated && <p className="text-xs text-text-muted">Nur die ersten {TABLE_ROW_LIMIT} Zeilen werden angezeigt.</p>}
    </div>);

}

// ---------------------------------------------------------------------------
// Hilfsfunktionen

function parseCsv(text: string): string[][] {
  const firstLine = text.slice(0, text.indexOf('\n') >>> 0);
  const delimiter = ['\t', ';', ','].map((d) => ({ d, n: firstLine.split(d).length })).sort((a, b) => b.n - a.n)[0].d;
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {cell += '"';i++;} else quoted = false;
      } else cell += ch;
    } else if (ch === '"') quoted = true;else
    if (ch === delimiter) {row.push(cell);cell = '';} else
    if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);rows.push(row);row = [];cell = '';
      if (rows.length > TABLE_ROW_LIMIT) break;
    } else cell += ch;
  }
  if (cell || row.length) {row.push(cell);rows.push(row);}
  return rows;
}

function parseXml(xml: string): Document {
  return new DOMParser().parseFromString(xml, 'application/xml');
}

/** Elemente nach lokalem Namen (ohne Namespace-Präfix) */
function byTag(root: Document | Element, tag: string): Element[] {
  return Array.from(root.getElementsByTagNameNS('*', tag));
}

function columnIndex(ref: string): number {
  const letters = ref.replace(/[0-9]/g, '');
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

async function readXlsx(blob: Blob) {
  const { default: JSZip } = await import('jszip');
  const zip = await JSZip.loadAsync(blob);
  const read = async (path: string) => zip.file(path)?.async('string');

  const sharedXml = await read('xl/sharedStrings.xml');
  const shared = sharedXml ?
  byTag(parseXml(sharedXml), 'si').map((si) => byTag(si, 't').map((t) => t.textContent ?? '').join('')) :
  [];

  const workbook = parseXml((await read('xl/workbook.xml')) ?? '<workbook/>');
  const relsXml = parseXml((await read('xl/_rels/workbook.xml.rels')) ?? '<Relationships/>');
  const targets = new Map(byTag(relsXml, 'Relationship').map((r) => [r.getAttribute('Id'), r.getAttribute('Target') ?? '']));

  const sheets: {name: string;rows: string[][];truncated: boolean;}[] = [];
  for (const sheetEl of byTag(workbook, 'sheet')) {
    const relId = sheetEl.getAttribute('r:id') ?? sheetEl.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
    let target = targets.get(relId) ?? '';
    if (!target) continue;
    target = target.startsWith('/') ? target.slice(1) : `xl/${target}`;
    const xml = await read(target);
    if (!xml) continue;

    const rows: string[][] = [];
    const rowEls = byTag(parseXml(xml), 'row');
    for (const rowEl of rowEls.slice(0, TABLE_ROW_LIMIT)) {
      const row: string[] = [];
      for (const c of byTag(rowEl, 'c')) {
        const idx = c.getAttribute('r') ? columnIndex(c.getAttribute('r')!) : row.length;
        const type = c.getAttribute('t');
        const v = byTag(c, 'v')[0]?.textContent ?? '';
        let value = v;
        if (type === 's') value = shared[parseInt(v, 10)] ?? '';else
        if (type === 'inlineStr') value = byTag(c, 't').map((t) => t.textContent ?? '').join('');else
        if (type === 'b') value = v === '1' ? 'WAHR' : 'FALSCH';
        row[idx] = value;
      }
      rows.push(Array.from(row, (x) => x ?? ''));
    }
    // Spaltenzahl angleichen
    const width = Math.max(0, ...rows.map((r) => r.length));
    sheets.push({
      name: sheetEl.getAttribute('name') ?? `Blatt ${sheets.length + 1}`,
      rows: rows.map((r) => [...r, ...Array(width - r.length).fill('')]),
      truncated: rowEls.length > TABLE_ROW_LIMIT
    });
  }
  return sheets;
}

async function readPptx(blob: Blob): Promise<string[][]> {
  const { default: JSZip } = await import('jszip');
  const zip = await JSZip.loadAsync(blob);
  const slidePaths = Object.keys(zip.files).
  filter((p) => /^ppt\/slides\/slide\d+\.xml$/.test(p)).
  sort((a, b) => parseInt(a.match(/\d+/)![0], 10) - parseInt(b.match(/\d+/)![0], 10));
  const slides: string[][] = [];
  for (const path of slidePaths) {
    const doc = parseXml(await zip.file(path)!.async('string'));
    const lines = byTag(doc, 'p').
    map((p) => byTag(p, 't').map((t) => t.textContent ?? '').join('').trim()).
    filter(Boolean);
    slides.push(lines);
  }
  return slides;
}
