import { useEffect, useState } from 'react';
import { AlertTriangle, Database, Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';

/** Speicherkontingent des Supabase Free Tier */
const LIMIT_BYTES = 1024 ** 3;
const WARN_RATIO = 0.8;

const BUCKET_LABELS: Record<string, string> = { photos: 'Fotoalbum', music: 'Musikbox', filebox: 'Filebox' };
const BUCKET_COLORS: Record<string, string> = { photos: 'bg-blue-500', music: 'bg-pink-500', filebox: 'bg-amber-500' };

interface BucketUsage { bucket: string; files: number; bytes: number }

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB'];
  let v = bytes / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
  return `${v.toLocaleString('de-DE', { maximumFractionDigits: 1 })} ${units[i]}`;
}

/** Belegung des Supabase-Speichers je Bereich, mit Warnung ab 80 % des 1-GB-Kontingents. */
export default function StorageUsage() {
  const [usage, setUsage] = useState<BucketUsage[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data, error: rpcError } = await supabase.rpc('admin_storage_usage');
      if (cancelled) return;
      if (rpcError) setError(rpcError.message);
      else setUsage((data ?? []).map((r) => ({ bucket: r.bucket, files: Number(r.files), bytes: Number(r.bytes) })));
    })();
    return () => { cancelled = true; };
  }, []);

  if (error) return <p className="text-sm text-red-400">Speicherbelegung nicht verfügbar: {error}</p>;
  if (!usage) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    );
  }

  const total = usage.reduce((s, u) => s + u.bytes, 0);
  const ratio = total / LIMIT_BYTES;
  const warn = ratio >= WARN_RATIO;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Database className="w-5 h-5 text-primary" />
        <h3 className="text-lg font-semibold text-text">Speicherbelegung</h3>
      </div>

      <div className={`bg-surface border rounded-xl p-5 space-y-4 ${warn ? 'border-amber-500/60' : 'border-border'}`}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-text">
            <span className="text-2xl font-bold">{formatBytes(total)}</span>
            <span className="text-text-muted text-sm"> von 1 GB ({(ratio * 100).toLocaleString('de-DE', { maximumFractionDigits: 1 })} %)</span>
          </p>
          <p className="text-text-muted text-xs">Supabase Free Tier · max. 50 MB je Datei</p>
        </div>

        <div className="h-3 w-full rounded-full bg-border/60 overflow-hidden flex" role="img" aria-label={`Speicher zu ${Math.round(ratio * 100)} Prozent belegt`}>
          {usage.map((u) => (
            <div key={u.bucket} className={BUCKET_COLORS[u.bucket] ?? 'bg-gray-500'} style={{ width: `${Math.min(100, (u.bytes / LIMIT_BYTES) * 100)}%` }} />
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {usage.map((u) => (
            <div key={u.bucket} className="flex items-center gap-2 text-sm">
              <span className={`w-2.5 h-2.5 rounded-full ${BUCKET_COLORS[u.bucket] ?? 'bg-gray-500'}`} />
              <span className="text-text">{BUCKET_LABELS[u.bucket] ?? u.bucket}</span>
              <span className="text-text-muted ml-auto">{formatBytes(u.bytes)} · {u.files} Dateien</span>
            </div>
          ))}
        </div>

        {warn && (
          <div className="flex gap-2 text-sm text-amber-400 bg-amber-500/10 rounded-lg p-3">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Der Speicher ist zu über {Math.round(WARN_RATIO * 100)} % belegt. Ist das Kontingent voll, schlagen
              weitere Uploads fehl – alte Dateien (auch im Filebox-Papierkorb) löschen oder auf Supabase Pro wechseln.
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
