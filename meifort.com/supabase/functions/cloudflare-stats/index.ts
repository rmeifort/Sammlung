// Cloudflare-Statistiken für die Admin-Statistikseite (nur für Admins).
//   POST { days: 1..365 }
// Liest die GraphQL Analytics API der Zone meifort.com mit einem reinen Lese-Token
// (Secret CLOUDFLARE_API_TOKEN: Zone Analytics + Account Analytics, jeweils "Lesen").
// Tageswerte reichen im Free-Tarif bis 1 Jahr zurück, Detailwerte (Subdomains, Pfade,
// Firewall) für max. 14 Tage – die Antwort nennt den tatsächlich verwendeten Zeitraum.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { MFA_REQUIRED_MESSAGE, mfaSatisfied } from '../_shared/mfa.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

const ZONE_NAME = 'meifort.com';
// Free-Tarif erlaubt 30 Tage, ab ~3 Wochen liefert Cloudflare aber nur noch Stichproben
// (Firewall-Ereignisse gehen verloren) – daher Detailwerte für max. 14 Tage.
const DETAIL_MAX_DAYS = 14;
const MAX_PATH = 120;

let cachedZoneId: string | null = null;

async function gql(token: string, query: string, variables: Record<string, unknown>) {
  const res = await fetch('https://api.cloudflare.com/client/v4/graphql', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  });
  const body = await res.json();
  if (!res.ok || body.errors?.length) {
    throw new Error(body.errors?.[0]?.message ?? `Cloudflare antwortet mit HTTP ${res.status}`);
  }
  return body.data.viewer.zones[0];
}

async function zoneId(token: string): Promise<string> {
  if (cachedZoneId) return cachedZoneId;
  const res = await fetch(`https://api.cloudflare.com/client/v4/zones?name=${ZONE_NAME}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const body = await res.json();
  const id = body.result?.[0]?.id;
  if (!id) throw new Error('Zone meifort.com nicht gefunden (Token-Berechtigung prüfen)');
  cachedZoneId = id;
  return id;
}

const DAILY_QUERY = `query($z: String!, $s: Date!, $e: Date!) { viewer { zones(filter: { zoneTag: $z }) {
  httpRequests1dGroups(limit: 400, filter: { date_geq: $s, date_leq: $e }, orderBy: [date_ASC]) {
    dimensions { date }
    uniq { uniques }
    sum {
      requests pageViews bytes cachedBytes cachedRequests threats
      countryMap { clientCountryName requests threats }
      responseStatusMap { edgeResponseStatus requests }
      browserMap { uaBrowserFamily pageViews }
    }
  }
} } }`;

const DETAIL_QUERY = `query($z: String!, $s: Time!, $e: Time!) { viewer { zones(filter: { zoneTag: $z }) {
  hosts: httpRequestsAdaptiveGroups(limit: 50, filter: { datetime_geq: $s, datetime_leq: $e }, orderBy: [count_DESC]) {
    count dimensions { clientRequestHTTPHost }
  }
  pages: httpRequestsAdaptiveGroups(limit: 15, orderBy: [count_DESC], filter: {
    datetime_geq: $s, datetime_leq: $e, clientRequestHTTPHost: "www.meifort.com",
    edgeResponseStatus: 200, edgeResponseContentTypeName: "html" }) {
    count dimensions { clientRequestPath }
  }
  errors: httpRequestsAdaptiveGroups(limit: 15, orderBy: [count_DESC], filter: {
    datetime_geq: $s, datetime_leq: $e, edgeResponseStatus_geq: 400 }) {
    count dimensions { clientRequestPath edgeResponseStatus clientRequestHTTPHost }
  }
  firewall: firewallEventsAdaptive(limit: 1000, filter: { datetime_geq: $s, datetime_leq: $e }, orderBy: [datetime_DESC]) {
    action source clientCountryName clientRequestPath clientRequestHTTPHost datetime
  }
} } }`;

const shortPath = (p: string) => {
  let s = p;
  try { s = decodeURIComponent(p); } catch { /* Rohwert behalten */ }
  return s.length > MAX_PATH ? s.slice(0, MAX_PATH) + '…' : s;
};

const isoDate = (d: Date) => d.toISOString().slice(0, 10);

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Nur POST erlaubt' }, 405);

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // --- Aufrufer prüfen (nur Admins)
  const authToken = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!authToken) return json({ error: 'Nicht angemeldet' }, 401);
  const { data: callerData, error: callerError } = await admin.auth.getUser(authToken);
  const caller = callerData?.user;
  if (callerError || !caller) return json({ error: 'Nicht angemeldet' }, 401);
  const [{ data: callerProfile }, { data: adminRow }] = await Promise.all([
    admin.from('profiles').select('is_admin').eq('id', caller.id).maybeSingle(),
    admin.from('admin_users').select('user_id').eq('user_id', caller.id).maybeSingle(),
  ]);
  if (!callerProfile?.is_admin && !adminRow) return json({ error: 'Nur für Admins' }, 403);
  if (!(await mfaSatisfied(authToken))) return json({ error: MFA_REQUIRED_MESSAGE }, 403);

  const cfToken = Deno.env.get('CLOUDFLARE_API_TOKEN');
  if (!cfToken) return json({ error: 'CLOUDFLARE_API_TOKEN ist nicht eingerichtet' }, 503);

  let days = 7;
  try {
    const body = await req.json();
    days = Math.min(365, Math.max(1, Math.round(Number(body?.days) || 7)));
  } catch { /* Standard 7 Tage */ }

  try {
    const z = await zoneId(cfToken);
    const now = new Date();
    const dailyStart = new Date(now.getTime() - (days - 1) * 86400000);
    const detailDays = Math.min(days, DETAIL_MAX_DAYS);
    const detailStart = new Date(now.getTime() - detailDays * 86400000);

    const [daily, detail] = await Promise.all([
      gql(cfToken, DAILY_QUERY, { z, s: isoDate(dailyStart), e: isoDate(now) }),
      gql(cfToken, DETAIL_QUERY, { z, s: detailStart.toISOString(), e: now.toISOString() }),
    ]);

    // --- Tageswerte zusammenfassen
    type Day = { date: string; uniques: number; requests: number; pageViews: number; bytes: number; cachedBytes: number; threats: number };
    const series: Day[] = [];
    const countries = new Map<string, { requests: number; threats: number }>();
    const statuses = new Map<number, number>();
    const browsers = new Map<string, number>();
    const totals = { requests: 0, pageViews: 0, uniques: 0, bytes: 0, cachedBytes: 0, cachedRequests: 0, threats: 0 };

    for (const g of daily.httpRequests1dGroups ?? []) {
      const s = g.sum;
      series.push({
        date: g.dimensions.date, uniques: g.uniq.uniques, requests: s.requests, pageViews: s.pageViews,
        bytes: s.bytes, cachedBytes: s.cachedBytes, threats: s.threats,
      });
      totals.requests += s.requests; totals.pageViews += s.pageViews; totals.uniques += g.uniq.uniques;
      totals.bytes += s.bytes; totals.cachedBytes += s.cachedBytes; totals.cachedRequests += s.cachedRequests;
      totals.threats += s.threats;
      for (const c of s.countryMap ?? []) {
        const cur = countries.get(c.clientCountryName) ?? { requests: 0, threats: 0 };
        cur.requests += c.requests; cur.threats += c.threats;
        countries.set(c.clientCountryName, cur);
      }
      for (const r of s.responseStatusMap ?? []) statuses.set(r.edgeResponseStatus, (statuses.get(r.edgeResponseStatus) ?? 0) + r.requests);
      for (const b of s.browserMap ?? []) browsers.set(b.uaBrowserFamily, (browsers.get(b.uaBrowserFamily) ?? 0) + b.pageViews);
    }

    // Bots: Seitenaufrufe ohne erkennbaren Browser (Cloudflare meldet "Unknown", curl, Skripte)
    const BOT_FAMILIES = new Set(['Unknown', 'Curl', 'Wget', 'Python', 'Go-http-client', 'Java', 'Other']);
    let botPageViews = 0;
    for (const [fam, n] of browsers) if (BOT_FAMILIES.has(fam)) botPageViews += n;

    // --- Detailwerte (max. 30 Tage)
    const hosts = (detail.hosts ?? [])
      .map((h: { count: number; dimensions: { clientRequestHTTPHost: string } }) => ({ host: h.dimensions.clientRequestHTTPHost, requests: h.count }));
    const firewallEvents = detail.firewall ?? [];
    const fwByAction = new Map<string, number>();
    for (const e of firewallEvents) fwByAction.set(e.action, (fwByAction.get(e.action) ?? 0) + 1);

    return json({
      zone: ZONE_NAME,
      days,
      detailDays,
      generatedAt: now.toISOString(),
      totals: { ...totals, botPageViews, humanPageViews: Math.max(0, totals.pageViews - botPageViews) },
      series,
      countries: [...countries].map(([country, v]) => ({ country, ...v })).sort((a, b) => b.requests - a.requests).slice(0, 15),
      statuses: [...statuses].map(([status, requests]) => ({ status, requests })).sort((a, b) => b.requests - a.requests),
      browsers: [...browsers].map(([browser, pageViews]) => ({ browser, pageViews })).sort((a, b) => b.pageViews - a.pageViews).slice(0, 10),
      hosts,
      pages: (detail.pages ?? []).map((p: { count: number; dimensions: { clientRequestPath: string } }) =>
        ({ path: shortPath(p.dimensions.clientRequestPath), requests: p.count })),
      errors: (detail.errors ?? []).map((e: { count: number; dimensions: { clientRequestPath: string; edgeResponseStatus: number; clientRequestHTTPHost: string } }) =>
        ({ path: shortPath(e.dimensions.clientRequestPath), status: e.dimensions.edgeResponseStatus, host: e.dimensions.clientRequestHTTPHost, requests: e.count })),
      firewall: {
        total: firewallEvents.length,
        byAction: [...fwByAction].map(([action, count]) => ({ action, count })),
        recent: firewallEvents.slice(0, 15).map((e: { action: string; source: string; clientCountryName: string; clientRequestPath: string; clientRequestHTTPHost: string; datetime: string }) => ({
          action: e.action, source: e.source, country: e.clientCountryName, host: e.clientRequestHTTPHost,
          path: shortPath(e.clientRequestPath), datetime: e.datetime,
        })),
      },
    });
  } catch (err) {
    console.error('cloudflare-stats:', err);
    return json({ error: err instanceof Error ? err.message : 'Cloudflare-Abfrage fehlgeschlagen' }, 502);
  }
});
