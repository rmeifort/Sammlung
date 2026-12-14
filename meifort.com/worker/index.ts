// Cloudflare Worker vor den statischen Dateien von www.meifort.com:
// leitet http:// -> https:// und meifort.com -> www.meifort.com um (301),
// fritzbox.meifort.com -> FritzBox-Fernzugriff über MyFRITZ! (ersetzt die frühere NoIP-Weiterleitung),
// alles andere liefert die gebaute Website aus (inkl. SPA-Fallback).

const CANONICAL_HOST = 'www.meifort.com';
const REDIRECT_HOSTS = new Set(['meifort.com', 'www.meifort.com']);

// Weiterleitungen nach Hause: MyFRITZ!-Name aktualisiert sich selbst bei IP-Wechsel
const MYFRITZ = 'd8p3v2onsl8333ch.myfritz.net';
const HOME_REDIRECTS: Record<string, string> = {
  'fritzbox.meifort.com': `https://${MYFRITZ}:49027`
};

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const home = HOME_REDIRECTS[url.hostname];
    if (home) {
      // 302, damit Browser die Weiterleitung nicht dauerhaft speichern
      return Response.redirect(home + url.pathname + url.search, 302);
    }
    if (REDIRECT_HOSTS.has(url.hostname) && (url.protocol === 'http:' || url.hostname !== CANONICAL_HOST)) {
      url.protocol = 'https:';
      url.hostname = CANONICAL_HOST;
      return Response.redirect(url.toString(), 301);
    }
    return env.ASSETS.fetch(request);
  }
};
