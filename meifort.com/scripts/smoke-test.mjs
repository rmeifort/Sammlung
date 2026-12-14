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

import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const BASE = (process.argv[2] ?? 'https://www.meifort.com').replace(/\/$/, '');
const LOCAL = process.argv.includes('--local');
if (LOCAL) process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
process.removeAllListeners('warning');

const CHROME = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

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
  '/gibtsnicht': 404, '/assets/gibtsnicht.js': 404,
};
const HEADERS = ['content-security-policy', 'strict-transport-security', 'x-content-type-options', 'referrer-policy', 'x-frame-options', 'permissions-policy'];
// Meldungen, die lokal erwartet sind (Turnstile kennt die Domain 127.0.0.1 nicht)
const IGNORE = LOCAL ? [/Turnstile\] Error: 110200/, /challenges\.cloudflare\.com.*(401|403)/] : [];

let failures = 0;
const ok = (msg) => console.log(`  \x1b[32m✓\x1b[0m ${msg}`);
const fail = (msg) => { failures++; console.log(`  \x1b[31m✗\x1b[0m ${msg}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------- HTTP
console.log(`\nHTTP-Prüfungen gegen ${BASE}`);
for (const [path, expected] of Object.entries(STATUS)) {
  try {
    const res = await fetch(BASE + path, { redirect: 'manual' });
    res.status === expected ? ok(`${path} → ${res.status}`) : fail(`${path} → ${res.status}, erwartet ${expected}`);
    if (path === '/') {
      const missing = HEADERS.filter((h) => !res.headers.get(h));
      missing.length ? fail(`Header fehlen: ${missing.join(', ')}`) : ok(`Sicherheits-Header vollständig (${HEADERS.length})`);
    }
  } catch (e) {
    fail(`${path} → nicht erreichbar (${e.cause?.code ?? e.message})`);
  }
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
if (!existsSync(CHROME)) {
  console.log('  (übersprungen: Google Chrome nicht gefunden – CHROME_PATH setzen)');
} else {
  const profile = mkdtempSync(join(tmpdir(), 'meifort-smoke-'));
  const port = 9400 + Math.floor(Math.random() * 400);
  const chrome = spawn(CHROME, [
    '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    `--user-data-dir=${profile}`, `--remote-debugging-port=${port}`,
    ...(LOCAL ? ['--ignore-certificate-errors'] : []), 'about:blank',
  ], { stdio: 'ignore' });
  try {
    let targets;
    for (let i = 0; i < 40 && !targets; i++) {
      targets = await fetch(`http://127.0.0.1:${port}/json/list`).then((r) => r.json()).catch(() => null);
      if (!targets) await sleep(250);
    }
    const ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
    await new Promise((r) => { ws.onopen = r; });
    let id = 0;
    const pending = new Map();
    const messages = [];
    ws.onmessage = (event) => {
      const m = JSON.parse(event.data);
      if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result); pending.delete(m.id); }
      if (m.method === 'Log.entryAdded' && ['error', 'warning'].includes(m.params.entry.level)) messages.push(m.params.entry.text);
      if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning', 'assert'].includes(m.params.type)) {
        messages.push(m.params.args.map((a) => a.value ?? a.description).join(' '));
      }
      if (m.method === 'Runtime.exceptionThrown') messages.push(`Exception: ${m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text}`);
    };
    const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
    const evaluate = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true }))?.result?.value;
    await send('Log.enable'); await send('Runtime.enable'); await send('Page.enable');

    for (const [path, heading] of Object.entries(PAGES)) {
      messages.length = 0;
      await send('Page.navigate', { url: BASE + path });
      let h1 = null;
      for (let i = 0; i < 40 && !h1; i++) { await sleep(250); h1 = await evaluate('document.querySelector("h1")?.textContent?.trim() || null'); }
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
    ws.close();
  } catch (e) {
    fail(`Browser-Test abgebrochen: ${e.message}`);
  } finally {
    chrome.kill();
    await sleep(300);
    rmSync(profile, { recursive: true, force: true });
  }
}

console.log(failures ? `\n\x1b[31m✗ ${failures} Prüfung(en) fehlgeschlagen\x1b[0m` : '\n\x1b[32m✓ Rauchtest bestanden\x1b[0m');
process.exit(failures ? 1 : 0);
