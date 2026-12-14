#!/usr/bin/env node
// Rauchtest für www.meifort.com – prüft eine laufende Instanz der Website:
//   - HTTP: Statuscodes der Seiten, 404 für unbekannte Adressen, robots.txt/sitemap.xml,
//     Sicherheits-Header (CSP, HSTS, …)
//   - Browser (Chrome ohne Fenster): jede öffentliche Seite lädt, zeigt ihre Überschrift und
//     erzeugt keine Fehler in der Konsole (auch keine CSP-Verstöße)
//
// Aufruf:  node scripts/smoke-test.mjs https://www.meifort.com
//          node scripts/smoke-test.mjs https://127.0.0.1:8787 --local   (wrangler dev mit --local-protocol https)
// Mit --local werden selbstsignierte Zertifikate akzeptiert und Turnstile-Domainfehler ignoriert.
// Exit-Code 0 = alles in Ordnung, 1 = mindestens eine Prüfung fehlgeschlagen.

import { hasChrome, sleep, withChrome } from './lib/chrome.mjs';

const BASE = (process.argv[2] ?? 'https://www.meifort.com').replace(/\/$/, '');
const LOCAL = process.argv.includes('--local');
if (LOCAL) process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
process.removeAllListeners('warning');

// Seite → erwartete Überschrift (h1)
const PAGES = {
  '/': 'Ralf Meifort',
  '/lebenslauf': 'Ralf Meifort',
  '/kontakt': 'Kontakt',
  '/fotoalbum': 'Fotoalbum',
  '/anmelden': 'Anmelden',
  '/impressum': 'Impressum',
  '/datenschutz': 'Datenschutzerklärung',
  '/gibtsnicht': 'Seite nicht gefunden',
};
const STATUS = {
  '/': 200, '/lebenslauf': 200, '/kontakt': 200, '/fotoalbum': 200, '/musikbox': 200, '/filebox': 200,
  '/anmelden': 200, '/admin': 200, '/impressum': 200, '/datenschutz': 200,
  '/robots.txt': 200, '/sitemap.xml': 200, '/og-image.jpg': 200, '/favicon.ico': 200,
  '/favicon-32.png': 200, '/favicon-192.png': 200, '/apple-touch-icon.png': 200, '/apple-touch-icon-precomposed.png': 200,
  '/gibtsnicht': 404, '/assets/gibtsnicht.js': 404,
};
const HEADERS = ['content-security-policy', 'strict-transport-security', 'x-content-type-options', 'referrer-policy', 'x-frame-options', 'permissions-policy'];
// Meldungen, die lokal erwartet sind (Turnstile kennt die Domain 127.0.0.1 nicht)
const IGNORE = LOCAL ? [/Turnstile\] Error: 110200/, /challenges\.cloudflare\.com.*(401|403)/] : [];

let failures = 0;
const ok = (msg) => console.log(`  \x1b[32m✓\x1b[0m ${msg}`);
const fail = (msg) => { failures++; console.log(`  \x1b[31m✗\x1b[0m ${msg}`); };

// ---------------------------------------------------------------- HTTP
console.log(`\nHTTP-Prüfungen gegen ${BASE}`);
for (const [path, expected] of Object.entries(STATUS)) {
  try {
    const res = await fetch(BASE + path, { redirect: 'manual' });
    const type = res.headers.get('content-type') ?? '';
    if (res.status !== expected) fail(`${path} → ${res.status}, erwartet ${expected}`);
    else if (/\.(ico|png|jpg)$/.test(path) && expected === 200 && !type.startsWith('image/')) fail(`${path} → ${type} statt Bild`);
    else ok(`${path} → ${res.status}`);
    if (path === '/') {
      const missing = HEADERS.filter((h) => !res.headers.get(h));
      missing.length ? fail(`Header fehlen: ${missing.join(', ')}`) : ok(`Sicherheits-Header vollständig (${HEADERS.length})`);
    }
  } catch (e) {
    fail(`${path} → nicht erreichbar (${e.cause?.code ?? e.message})`);
  }
}
// Öffentliche Seiten kommen vorgerendert (fertiges HTML), private nur als leere App-Hülle
for (const [path, prerendered] of [['/', true], ['/lebenslauf', true], ['/impressum', true], ['/admin', false], ['/gibtsnicht', false]]) {
  const html = await fetch(BASE + path).then((r) => r.text()).catch(() => '');
  const has = html.includes('data-prerendered');
  has === prerendered ? ok(`${path}: ${prerendered ? 'vorgerendert' : 'App-Hülle'}`) : fail(`${path}: ${has ? 'unerwartet vorgerendert' : 'nicht vorgerendert'}`);
}
if (!LOCAL) {
  for (const from of ['http://www.meifort.com/', 'https://meifort.com/']) {
    const res = await fetch(from, { redirect: 'manual' }).catch(() => null);
    const loc = res?.headers.get('location');
    res?.status === 301 && loc === 'https://www.meifort.com/' ? ok(`${from} → 301 www`) : fail(`${from} → ${res?.status} ${loc ?? ''}`);
  }
}

// ---------------------------------------------------------------- Browser
console.log('\nBrowser-Prüfungen (Chrome ohne Fenster)');
if (!hasChrome()) {
  console.log('  (übersprungen: Google Chrome nicht gefunden – CHROME_PATH setzen)');
} else {
  try {
    await withChrome({ ignoreCertErrors: LOCAL }, async ({ send, evaluate, waitFor, messages }) => {
      for (const [path, heading] of Object.entries(PAGES)) {
        messages.length = 0;
        await send('Page.navigate', { url: BASE + path });
        const h1 = await waitFor('document.querySelector("h1")?.textContent?.trim() || null');
        await sleep(1500); // nachladende Skripte (Turnstile, Statistik) abwarten
        const problems = [...new Set(messages)]
          .filter((m) => !IGNORE.some((re) => re.test(m)))
          // 404 der absichtlich unbekannten Seite selbst ist kein Fehler
          .filter((m) => !(path === '/gibtsnicht' && /status of 404/.test(m)));
        if (h1 !== heading) fail(`${path}: Überschrift "${h1}" statt "${heading}"`);
        else if (problems.length) fail(`${path}: ${problems.length} Konsolenmeldung(en): ${problems.slice(0, 3).map((p) => p.slice(0, 160)).join(' | ')}`);
        else ok(`${path}: "${h1}", keine Konsolenfehler`);
      }
      // Schriften kommen von der eigenen Domain
      await send('Page.navigate', { url: BASE + '/' }); await sleep(2500);
      const fonts = await evaluate('[...document.fonts].filter(f => f.status === "loaded").map(f => f.family).join(", ")');
      /Inter Variable/.test(fonts ?? '') ? ok(`Schriften geladen: ${fonts}`) : fail(`Schriften nicht geladen (${fonts || 'keine'})`);
    });
  } catch (e) {
    fail(`Browser-Test abgebrochen: ${e.message}`);
  }
}

console.log(failures ? `\n\x1b[31m✗ ${failures} Prüfung(en) fehlgeschlagen\x1b[0m` : '\n\x1b[32m✓ Rauchtest bestanden\x1b[0m');
process.exit(failures ? 1 : 0);
