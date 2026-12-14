// Cloudflare Worker vor den statischen Dateien von www.meifort.com:
// leitet http:// -> https:// und meifort.com -> www.meifort.com um (301),
// alles andere liefert die gebaute Website aus (inkl. SPA-Fallback).

const CANONICAL_HOST = 'www.meifort.com';
const REDIRECT_HOSTS = new Set(['meifort.com', 'www.meifort.com']);

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (REDIRECT_HOSTS.has(url.hostname) && (url.protocol === 'http:' || url.hostname !== CANONICAL_HOST)) {
      url.protocol = 'https:';
      url.hostname = CANONICAL_HOST;
      return Response.redirect(url.toString(), 301);
    }
    return env.ASSETS.fetch(request);
  }
};
