import { useCallback, useEffect, useMemo, useState } from 'react';
import { Cloud, Users, Bot, ShieldAlert, HardDrive, Globe, Server, AlertTriangle, FileText, RefreshCw, Loader2, Info } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';

// Daten der Supabase-Funktion "cloudflare-stats" (Cloudflare GraphQL Analytics der Zone meifort.com)
interface CloudflareStats {
  days: number;
  detailDays: number;
  generatedAt: string;
  totals: {
    requests: number; pageViews: number; uniques: number; bytes: number; cachedBytes: number;
    cachedRequests: number; threats: number; botPageViews: number; humanPageViews: number;
  };
  series: {date: string;uniques: number;requests: number;pageViews: number;threats: number;}[];
  countries: {country: string;requests: number;threats: number;}[];
  statuses: {status: number;requests: number;}[];
  browsers: {browser: string;pageViews: number;}[];
  hosts: {host: string;requests: number;}[];
  pages: {path: string;requests: number;}[];
  errors: {path: string;status: number;host: string;requests: number;}[];
  firewall: {
    total: number;
    byAction: {action: string;count: number;}[];
    recent: {action: string;source: string;country: string;host: string;path: string;datetime: string;}[];
  };
}

// Subdomains, die bewusst eingerichtet sind (alles andere sind Scanner, die Namen raten)
const KNOWN_HOSTS: Record<string, string> = {
  'www.meifort.com': 'Website',
  'meifort.com': 'Umleitung auf www',
  'fritzbox.meifort.com': 'FritzBox',
  'plex.meifort.com': 'Plex',
  'airvideo.meifort.com': 'Air Video'
};

const STATUS_LABEL: Record<number, string> = {
  200: 'OK', 204: 'Kein Inhalt', 301: 'Umleitung (dauerhaft)', 302: 'Umleitung', 304: 'Unverändert (Cache)',
  307: 'Umleitung (HTTPS)', 400: 'Fehlerhafte Anfrage', 403: 'Gesperrt', 404: 'Nicht gefunden',
  405: 'Methode nicht erlaubt', 500: 'Serverfehler', 522: 'Ziel nicht erreichbar', 530: 'Unbekannte Subdomain'
};

const ACTION_LABEL: Record<string, string> = {
  block: 'Blockiert', challenge: 'Prüfung', jschallenge: 'JS-Prüfung', managed_challenge: 'Prüfung',
  log: 'Protokolliert', allow: 'Erlaubt', skip: 'Übersprungen'
};

const countryNames = (() => {
  try {
    return new Intl.DisplayNames(['de'], { type: 'region' });
  } catch {
    return null;
  }
})();
const countryName = (code: string) => {
  if (!code || code === 'XX' || code === 'T1') return 'Unbekannt / Tor';
  try {
    return countryNames?.of(code) ?? code;
  } catch {
    return code;
  }
};

const fmt = (n: number) => n.toLocaleString('de-DE');
const fmtBytes = (b: number) => {
  if (b < 1024) return `${b} B`;
  if (b < 1024 ** 2) return `${(b / 1024).toFixed(1)} KB`;
  if (b < 1024 ** 3) return `${(b / 1024 ** 2).toFixed(1)} MB`;
  return `${(b / 1024 ** 3).toFixed(2)} GB`;
};
const pct = (part: number, total: number) => total > 0 ? Math.round(part / total * 100) : 0;
const shortDate = (iso: string) => {
  const [, m, d] = iso.split('-');
  return `${d}.${m}.`;
};

function Card({ icon, color, label, value, sub }: {icon: React.ReactNode;color: string;label: string;value: string;sub?: string;}) {
  return (
    <div className="bg-surface border border-border rounded-xl p-4">
      <div className="flex items-center gap-3">
        <div className={`p-2 rounded-lg ${color}`}>{icon}</div>
        <div className="min-w-0">
          <p className="text-text-muted text-sm">{label}</p>
          <p className="text-2xl font-bold text-text">{value}</p>
          {sub && <p className="text-xs text-text-muted truncate">{sub}</p>}
        </div>
      </div>
    </div>);

}

function Panel({ icon, title, note, children }: {icon: React.ReactNode;title: string;note?: string;children: React.ReactNode;}) {
  return (
    <div className="bg-surface border border-border rounded-xl p-4 min-w-0">
      <h4 className="text-base font-medium text-text mb-1 flex items-center gap-2">{icon}{title}</h4>
      {note && <p className="text-xs text-text-muted mb-3">{note}</p>}
      {!note && <div className="mb-3" />}
      {children}
    </div>);

}

function BarList({ rows, empty = 'Keine Daten' }: {rows: {label: React.ReactNode;title?: string;value: number;extra?: string;}[];empty?: string;}) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (rows.length === 0) return <p className="text-text-muted text-sm text-center py-6">{empty}</p>;
  return (
    <div className="flex flex-col gap-2">
      {rows.map((r, i) =>
      <div key={i} className="flex flex-col gap-1">
          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="text-text truncate min-w-0" title={r.title}>{r.label}</span>
            <span className="text-text-muted shrink-0">{fmt(r.value)}{r.extra ? ` ${r.extra}` : ''}</span>
          </div>
          <div className="h-1.5 bg-muted rounded-full overflow-hidden">
            <div className="h-full bg-primary/70 rounded-full" style={{ width: `${r.value / max * 100}%` }} />
          </div>
        </div>
      )}
    </div>);

}

export default function CloudflareStatistics({ days }: {days: number;}) {
  const [stats, setStats] = useState<CloudflareStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);
    try {
      const { data, error: fnError } = await supabase.functions.invoke('cloudflare-stats', { body: { days } });
      if (fnError) {
        // Fehlermeldung der Funktion aus dem Antworttext holen
        const ctx = (fnError as {context?: Response;}).context;
        let msg = fnError.message;
        try {
          const body = await ctx?.json();
          if (body?.error) msg = body.error;
        } catch {/* Standardmeldung */}
        throw new Error(msg);
      }
      if (data?.error) throw new Error(data.error);
      setStats(data as CloudflareStats);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cloudflare-Daten konnten nicht geladen werden');
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => {
    load();
  }, [load]);

  const hostGroups = useMemo(() => {
    if (!stats) return { known: [], scannerRequests: 0, scannerHosts: 0 };
    const known: {host: string;label: string;requests: number;}[] = [];
    let scannerRequests = 0;
    let scannerHosts = 0;
    for (const h of stats.hosts) {
      if (KNOWN_HOSTS[h.host]) known.push({ host: h.host, label: KNOWN_HOSTS[h.host], requests: h.requests });else
      {
        scannerRequests += h.requests;
        scannerHosts++;
      }
    }
    return { known, scannerRequests, scannerHosts };
  }, [stats]);

  const maxDay = useMemo(() => Math.max(1, ...(stats?.series ?? []).map((d) => d.pageViews)), [stats]);

  const t = stats?.totals;
  const detailNote = stats ?
  stats.detailDays < stats.days ?
  `Letzte ${stats.detailDays} Tage (Cloudflare liefert Details im kostenlosen Tarif nur für kurze Zeiträume genau)` :
  `Letzte ${stats.detailDays} Tage` :
  undefined;

  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <h3 className="text-lg font-semibold text-text flex items-center gap-2">
          <Cloud className="w-5 h-5 text-orange-500" />
          Cloudflare – gesamter Datenverkehr
        </h3>
        <button
          onClick={load}
          disabled={loading}
          className="p-2 text-text-muted hover:text-primary hover:bg-primary/10 rounded-lg transition-colors disabled:opacity-50"
          title="Cloudflare-Daten aktualisieren">
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>
      <p className="text-sm text-text-muted flex items-start gap-2 -mt-2">
        <Info className="w-4 h-4 shrink-0 mt-0.5" />
        Alle Anfragen an meifort.com und die Subdomains, wie Cloudflare sie sieht – auch von Bots und Besuchern ohne
        JavaScript. Länder stammen aus der IP-Adresse. Besucher sind eindeutige IP-Adressen je Tag, über den Zeitraum summiert.
      </p>

      {loading && !stats &&
      <div className="flex items-center justify-center py-10 text-text-muted gap-2">
          <Loader2 className="w-5 h-5 animate-spin" /> Cloudflare-Daten werden geladen …
        </div>
      }

      {error &&
      <div className="bg-red-500/10 border border-red-500/30 text-red-600 rounded-xl p-4 text-sm">
          Cloudflare-Daten konnten nicht geladen werden: {error}
        </div>
      }

      {stats && t &&
      <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card
            icon={<Users className="w-5 h-5 text-green-500" />} color="bg-green-500/10"
            label="Besucher" value={fmt(t.uniques)}
            sub={`${fmt(t.humanPageViews)} Seitenaufrufe von Browsern`} />
            <Card
            icon={<Bot className="w-5 h-5 text-purple-500" />} color="bg-purple-500/10"
            label="Bot-Anteil" value={`${pct(t.botPageViews, t.pageViews)} %`}
            sub={`${fmt(t.botPageViews)} von ${fmt(t.pageViews)} Seitenaufrufen`} />
            <Card
            icon={<ShieldAlert className="w-5 h-5 text-red-500" />} color="bg-red-500/10"
            label="Abgewehrte Angriffe" value={fmt(t.threats)}
            sub={`${fmt(t.requests)} Anfragen insgesamt`} />
            <Card
            icon={<HardDrive className="w-5 h-5 text-blue-500" />} color="bg-blue-500/10"
            label="Datenmenge" value={fmtBytes(t.bytes)}
            sub={`${pct(t.cachedBytes, t.bytes)} % aus dem Cloudflare-Cache`} />
          </div>

          {/* Verlauf */}
          <Panel icon={<Cloud className="w-4 h-4 text-primary" />} title="Seitenaufrufe pro Tag" note="Hell: Bots und Skripte eingeschlossen · Dunkel: eindeutige Besucher">
            {stats.series.length === 0 ?
          <p className="text-text-muted text-sm text-center py-6">Noch keine Tageswerte</p> :

          <div className="flex items-end gap-1 h-40">
                {stats.series.map((d) =>
            <div key={d.date} className="flex-1 h-full flex flex-col justify-end items-center gap-1 min-w-0">
                    <div className="w-full relative bg-primary/25 rounded-t" style={{ height: `${d.pageViews / maxDay * 100}%`, minHeight: d.pageViews ? '4px' : 0 }} title={`${d.date}: ${fmt(d.pageViews)} Seitenaufrufe, ${fmt(d.uniques)} Besucher, ${fmt(d.threats)} Angriffe`}>
                      <div className="absolute bottom-0 inset-x-0 bg-primary rounded-t" style={{ height: `${Math.min(100, d.uniques / Math.max(1, d.pageViews) * 100)}%` }} />
                    </div>
                    {stats.series.length <= 14 && <span className="text-[10px] text-text-muted">{shortDate(d.date)}</span>}
                  </div>
            )}
              </div>
          }
          </Panel>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Panel icon={<Globe className="w-4 h-4 text-primary" />} title="Länder (nach IP-Adresse)">
              <BarList rows={stats.countries.slice(0, 10).map((c) => ({
              label: countryName(c.country), value: c.requests,
              extra: c.threats ? `· ${fmt(c.threats)} Angriffe` : undefined
            }))} />
            </Panel>

            <Panel icon={<Server className="w-4 h-4 text-primary" />} title="Subdomains" note={detailNote}>
              <BarList rows={[
            ...hostGroups.known.map((h) => ({ label: <>{h.label} <span className="text-text-muted">({h.host})</span></>, title: h.host, value: h.requests })),
            ...(hostGroups.scannerRequests ? [{
              label: <span className="text-text-muted">Geratene Subdomains von Scannern ({hostGroups.scannerHosts})</span>,
              value: hostGroups.scannerRequests
            }] : [])]
            } />
            </Panel>

            <Panel icon={<FileText className="w-4 h-4 text-primary" />} title="Aufgerufene Seiten (www.meifort.com)" note={detailNote}>
              <BarList rows={stats.pages.slice(0, 10).map((p) => ({ label: <code className="text-xs">{p.path}</code>, title: p.path, value: p.requests }))} />
            </Panel>

            <Panel icon={<AlertTriangle className="w-4 h-4 text-amber-500" />} title="Antworten nach Statuscode" note={`Gesamter Zeitraum (${stats.days} Tage)`}>
              <BarList rows={stats.statuses.slice(0, 10).map((s) => ({ label: <><span className="font-mono">{s.status}</span> <span className="text-text-muted">{STATUS_LABEL[s.status] ?? ''}</span></>, value: s.requests }))} />
            </Panel>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Panel icon={<AlertTriangle className="w-4 h-4 text-amber-500" />} title="Fehler-Aufrufe" note={detailNote ? `${detailNote} · meist Scanner, die nach Sicherheitslücken suchen` : undefined}>
              {stats.errors.length === 0 ?
            <p className="text-text-muted text-sm text-center py-6">Keine Fehler</p> :

            <div className="flex flex-col divide-y divide-border text-sm">
                  {stats.errors.slice(0, 10).map((e, i) =>
              <div key={i} className="py-1.5 flex items-center gap-2 min-w-0">
                      <span className="font-mono text-xs px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-600 shrink-0">{e.status}</span>
                      <code className="text-xs text-text truncate min-w-0 flex-1" title={`${e.host}${e.path}`}>{e.host !== 'www.meifort.com' ? e.host : ''}{e.path}</code>
                      <span className="text-text-muted shrink-0">{fmt(e.requests)}</span>
                    </div>
              )}
                </div>
            }
            </Panel>

            <Panel icon={<ShieldAlert className="w-4 h-4 text-red-500" />} title={`Firewall: ${fmt(stats.firewall.total)} Ereignisse`} note={detailNote}>
              {stats.firewall.recent.length === 0 ?
            <p className="text-text-muted text-sm text-center py-6">Keine Firewall-Ereignisse</p> :

            <div className="flex flex-col divide-y divide-border text-sm">
                  {stats.firewall.recent.slice(0, 10).map((e, i) =>
              <div key={i} className="py-1.5 flex items-center gap-2 min-w-0">
                      <span className="text-xs px-1.5 py-0.5 rounded bg-red-500/10 text-red-600 shrink-0">{ACTION_LABEL[e.action] ?? e.action}</span>
                      <code className="text-xs text-text truncate min-w-0 flex-1" title={`${e.host}${e.path}`}>{e.path}</code>
                      <span className="text-xs text-text-muted shrink-0" title={countryName(e.country)}>{e.country}</span>
                      <span className="text-xs text-text-muted shrink-0">
                        {new Date(e.datetime).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
              )}
                </div>
            }
            </Panel>
          </div>

          <p className="text-xs text-text-muted text-right">
            Stand: {new Date(stats.generatedAt).toLocaleString('de-DE')} · Quelle: Cloudflare Analytics
          </p>
        </>
      }
    </section>);

}
