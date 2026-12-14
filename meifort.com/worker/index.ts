// Cloudflare Worker vor den statischen Dateien von www.meifort.com:
//  - leitet http:// -> https:// und meifort.com -> www.meifort.com um (301)
//  - liefert die gebaute Website aus; unbekannte Adressen bekommen die App (die eine
//    "Seite nicht gefunden"-Ansicht zeigt) mit HTTP-Status 404 statt 200
//  - Zeitgesteuert (Cron, täglich): fragt die Supabase-Datenbank kurz ab, damit das
//    kostenlose Supabase-Projekt nicht wegen Inaktivität pausiert wird.

const CANONICAL_HOST = 'www.meifort.com';
const REDIRECT_HOSTS = new Set(['meifort.com', 'www.meifort.com']);

// Routen der React-App (src/App.tsx). Neue Seiten hier ergänzen, sonst antworten sie mit 404.
const APP_ROUTES = new Set([
  '/', '/index.html', '/lebenslauf', '/fotoalbum', '/kontakt', '/musikbox', '/filebox', '/anmelden',
  '/admin', '/passwort-zuruecksetzen', '/passwort-aendern', '/impressum', '/datenschutz',
]);

interface Env {
  ASSETS: { fetch(request: Request | string): Promise<Response> };
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
}

function isAppRoute(pathname: string): boolean {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  return APP_ROUTES.has(path);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (REDIRECT_HOSTS.has(url.hostname) && (url.protocol === 'http:' || url.hostname !== CANONICAL_HOST)) {
      url.protocol = 'https:';
      url.hostname = CANONICAL_HOST;
      return Response.redirect(url.toString(), 301);
    }

    const response = await env.ASSETS.fetch(request);
    // Der SPA-Fallback liefert für jede unbekannte Adresse index.html mit 200 aus.
    // Echte Dateien (JS, Bilder, robots.txt …) sind kein HTML und bleiben unverändert.
    const isHtml = (response.headers.get('content-type') ?? '').includes('text/html');
    if (response.status === 200 && isHtml && !isAppRoute(url.pathname)) {
      const headers = new Headers(response.headers);
      headers.set('cache-control', 'no-store');
      return new Response(response.body, { status: 404, statusText: 'Not Found', headers });
    }
    return response;
  },

  async scheduled(_controller: unknown, env: Env): Promise<void> {
    const res = await fetch(`${env.SUPABASE_URL}/rest/v1/site_config?select=id&limit=1`, {
      headers: { apikey: env.SUPABASE_ANON_KEY },
    });
    console.log(`Supabase keep-alive: HTTP ${res.status}`);
    if (!res.ok) throw new Error(`Supabase antwortet mit HTTP ${res.status}`);
  },
};
