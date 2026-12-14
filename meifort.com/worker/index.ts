// Cloudflare Worker vor den statischen Dateien von www.meifort.com:
//  - leitet http:// -> https:// und meifort.com -> www.meifort.com um (301)
//  - liefert die gebaute Website aus. Die öffentlichen Seiten liegen vorgerendert als
//    eigene HTML-Dateien vor (scripts/prerender.mjs); alle anderen Adressen bekommen die
//    leere App-Hülle (shell.html), unbekannte zusätzlich HTTP-Status 404 statt 200
//  - Zeitgesteuert (Cron, täglich): fragt die Supabase-Datenbank kurz ab, damit das
//    kostenlose Supabase-Projekt nicht wegen Inaktivität pausiert wird.

const CANONICAL_HOST = 'www.meifort.com';
const REDIRECT_HOSTS = new Set(['meifort.com', 'www.meifort.com']);

// Routen der React-App (src/App.tsx). Neue Seiten hier ergänzen, sonst antworten sie mit 404.
const APP_ROUTES = new Set([
  '/', '/index.html', '/lebenslauf', '/fotoalbum', '/kontakt', '/musikbox', '/filebox', '/anmelden',
  '/admin', '/passwort-zuruecksetzen', '/passwort-aendern', '/impressum', '/datenschutz',
]);

// Env (Bindings aus wrangler.jsonc) ist in worker-configuration.d.ts erzeugt.

// Seiten, die scripts/prerender.mjs als fertiges HTML ablegt
const PRERENDERED = new Set(['/', '/index.html', '/lebenslauf', '/kontakt', '/impressum', '/datenschutz']);

function normalizePath(pathname: string): string {
  return pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
}

export default {
  async fetch(request, env): Promise<Response> {
    const url = new URL(request.url);
    if (REDIRECT_HOSTS.has(url.hostname) && (url.protocol === 'http:' || url.hostname !== CANONICAL_HOST)) {
      url.protocol = 'https:';
      url.hostname = CANONICAL_HOST;
      return Response.redirect(url.toString(), 301);
    }

    const response = await env.ASSETS.fetch(request);
    // Echte Dateien (JS, Bilder, robots.txt …) sind kein HTML und bleiben unverändert.
    const isHtml = (response.headers.get('content-type') ?? '').includes('text/html');
    const path = normalizePath(url.pathname);
    if (response.status !== 200 || !isHtml || PRERENDERED.has(path)) return response;

    // Der SPA-Fallback liefert sonst die vorgerenderte Startseite aus – stattdessen die leere
    // App-Hülle, damit z. B. /admin nicht kurz die Startseite zeigt.
    const shell = await env.ASSETS.fetch(new Request(new URL('/shell', url)));
    if (!shell.ok) return response; // Build ohne Vorrendern: index.html ist bereits die Hülle
    const headers = new Headers(shell.headers);
    if (APP_ROUTES.has(path)) return new Response(shell.body, { status: 200, headers });
    headers.set('cache-control', 'no-store');
    return new Response(shell.body, { status: 404, statusText: 'Not Found', headers });
  },

  async scheduled(_controller, env): Promise<void> {
    const res = await fetch(`${env.SUPABASE_URL}/rest/v1/site_config?select=id&limit=1`, {
      headers: { apikey: env.SUPABASE_ANON_KEY },
    });
    console.log(`Supabase keep-alive: HTTP ${res.status}`);
    if (!res.ok) throw new Error(`Supabase antwortet mit HTTP ${res.status}`);
  },
} satisfies ExportedHandler<Env>;
