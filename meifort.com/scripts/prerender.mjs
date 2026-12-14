#!/usr/bin/env node
// Rendert die öffentlichen Seiten nach dem Build in fertiges HTML vor (für Suchmaschinen,
// Link-Vorschauen und schnelleren ersten Bildaufbau). Läuft in "npm run build:prod".
//
//   dist-prod/index.html       → bleibt die leere App-Hülle, wird zu shell.html kopiert
//   dist-prod/index.html       → danach: vorgerenderte Startseite
//   dist-prod/lebenslauf.html  → /lebenslauf usw. (Cloudflare liefert /x aus x.html)
//
// Die übrigen Adressen (/admin, /filebox …) bekommen vom Worker shell.html, damit dort
// nicht kurz die Startseite aufblitzt. React baut die Seite im Browser danach normal auf.
// Ohne Google Chrome (CHROME_PATH) wird das Vorrendern übersprungen – die Website
// funktioniert dann wie bisher als reine App.
//
// Aufruf: node scripts/prerender.mjs [Ausgabeordner]   (Standard: dist-prod)

import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { hasChrome, sleep, withChrome } from './lib/chrome.mjs';

const OUT = resolve(process.argv[2] ?? 'dist-prod');

// Adresse → [Datei, erwartete Überschrift]
const PAGES = {
  '/': ['index.html', 'Ralf Meifort'],
  '/lebenslauf': ['lebenslauf.html', 'Ralf Meifort'],
  '/kontakt': ['kontakt.html', 'Kontakt'],
  '/impressum': ['impressum.html', 'Impressum'],
  '/datenschutz': ['datenschutz.html', 'Datenschutzerklärung'],
};

const escapeAttr = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const escapeText = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

if (!existsSync(join(OUT, 'index.html'))) {
  console.error(`prerender: ${OUT}/index.html fehlt – erst bauen`);
  process.exit(1);
}
// Bei erneutem Lauf ohne neuen Build die ursprüngliche Hülle verwenden
const shellPath = join(OUT, 'shell.html');
if (!existsSync(shellPath) || !readFileSync(join(OUT, 'index.html'), 'utf8').includes('data-prerendered')) {
  copyFileSync(join(OUT, 'index.html'), shellPath);
}
const shell = readFileSync(shellPath, 'utf8');
if (!shell.includes('<div id="root"></div>')) {
  console.error('prerender: <div id="root"></div> nicht in der App-Hülle gefunden');
  process.exit(1);
}
if (!hasChrome()) {
  console.log('prerender: übersprungen (Google Chrome nicht gefunden – CHROME_PATH setzen)');
  process.exit(0);
}

// ---------------------------------------------------------------- kleiner Dateiserver
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain', '.xml': 'application/xml',
};
const server = createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
  let file = join(OUT, path);
  if (!file.startsWith(OUT) || !existsSync(file) || path.endsWith('/') || !extname(path)) file = shellPath;
  res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

// ---------------------------------------------------------------- Chrome
let failures = 0;
try {
  await withChrome({}, async ({ send, evaluate, waitFor }) => {
    await send('Page.addScriptToEvaluateOnNewDocument', { source: 'window.__PRERENDER__ = true;' });
    for (const [path, [file, heading]] of Object.entries(PAGES)) {
      await send('Page.navigate', { url: base + path });
      const h1 = await waitFor(`document.querySelector("h1")?.textContent?.trim() === ${JSON.stringify(heading)}`)
        ? heading : await evaluate('document.querySelector("h1")?.textContent?.trim() || null');
      await sleep(800); // Konfiguration (Seitenname) und Titel nachladen lassen
      if (h1 !== heading) {
        failures++;
        console.log(`  ✗ ${path}: Überschrift "${h1}" statt "${heading}" – Seite wird nicht vorgerendert`);
        continue;
      }
      const page = await evaluate(`({
        root: document.getElementById('root').innerHTML,
        title: document.title,
        description: document.querySelector('meta[name="description"]')?.content ?? '',
        ogTitle: document.querySelector('meta[property="og:title"]')?.content ?? '',
        ogDescription: document.querySelector('meta[property="og:description"]')?.content ?? '',
        ogUrl: document.querySelector('meta[property="og:url"]')?.content ?? '',
      })`);
      let html = shell
        .replace('<div id="root"></div>', `<div id="root" data-prerendered>${page.root}</div>`)
        .replace(/<title>[^<]*<\/title>/, `<title>${escapeText(page.title)}</title>`)
        .replace(/(<meta name="description" content=")[^"]*"/, `$1${escapeAttr(page.description)}"`)
        .replace(/(<meta property="og:title" content=")[^"]*"/, `$1${escapeAttr(page.ogTitle)}"`)
        .replace(/(<meta property="og:description" content=")[^"]*"/, `$1${escapeAttr(page.ogDescription)}"`)
        .replace(/(<meta property="og:url" content=")[^"]*"/, `$1${escapeAttr(page.ogUrl)}"`);
      html = html.replace('</head>', `\t<link rel="canonical" href="${escapeAttr(page.ogUrl)}" />\n\t</head>`);
      writeFileSync(join(OUT, file), html);
      console.log(`  ✓ ${path} → ${file} (${Math.round(html.length / 1024)} KB, "${page.title}")`);
    }
  });
} catch (e) {
  failures++;
  console.log(`  ✗ Vorrendern abgebrochen: ${e.message}`);
} finally {
  server.close();
}
// Fehlende Seiten sind kein Build-Abbruch: sie werden dann wie bisher von der App gerendert.
console.log(failures ? `prerender: ${failures} Seite(n) nicht vorgerendert` : 'prerender: fertig');
