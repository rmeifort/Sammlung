#!/usr/bin/env node
// Rauchtest für die angemeldeten Bereiche – nur gegen die LOKALE Supabase-Instanz.
// Legt ein vorübergehendes Admin-Konto an, meldet es im Browser an und prüft:
//   - Administration (alle Reiter), Fotoalbum, Musikbox und Filebox laden ohne Konsolenfehler
//   - das Fehlerprotokoll (Admin → Fehler) zeigt einen gemeldeten Testfehler
//   - Foto-Upload im Fotoalbum: Original wird verkleinert, Vorschaubild entsteht und wird angezeigt
//   - Besuche von Admins zählen nicht in der Besuchsstatistik, Gastbesuche schon
// Danach werden Testkonto, Testfehler und die Test-Besuche wieder gelöscht.
//
// Voraussetzung: "supabase start" läuft und die Website ist gegen die lokale Instanz gebaut
// (npm run build → nginx-Container auf http://localhost:8080, oder npm run dev).
// Aufruf:  node scripts/smoke-test-auth.mjs [http://localhost:8080]

import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { hasChrome, sleep, withChrome } from './lib/chrome.mjs';

const BASE = (process.argv[2] ?? 'http://localhost:8080').replace(/\/$/, '');
// In der CI fehlt der Cloudflare-Zugang: die Statistik-Funktion antwortet dort erwartungsgemäß mit 503
const IGNORE = process.env.SMOKE_NO_CLOUDFLARE ? [/status of 503.*functions\/v1\/cloudflare-stats/] : [];

let failures = 0;
const ok = (msg) => console.log(`  \x1b[32m✓\x1b[0m ${msg}`);
const fail = (msg) => { failures++; console.log(`  \x1b[31m✗\x1b[0m ${msg}`); };

if (!hasChrome()) {
  console.log('Übersprungen: Google Chrome nicht gefunden (CHROME_PATH setzen)');
  process.exit(0);
}

// Zugangsdaten der lokalen Instanz (nie die Produktion!)
const status = Object.fromEntries(
  execFileSync('supabase', ['status', '-o', 'env'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
    .split('\n').map((l) => l.match(/^(\w+)="?(.*?)"?$/)).filter(Boolean).map((m) => [m[1], m[2]]),
);
const API = status.API_URL;
const ANON = status.ANON_KEY;
const SERVICE = status.SERVICE_ROLE_KEY;
if (!API || !/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(API) || !ANON || !SERVICE) {
  console.error('Lokale Supabase-Instanz nicht gefunden (supabase start?) – Test nur lokal erlaubt.');
  process.exit(1);
}
const admin = { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, 'Content-Type': 'application/json' };
const api = async (path, init = {}) => {
  const res = await fetch(API + path, { ...init, headers: { ...admin, ...init.headers } });
  if (!res.ok) throw new Error(`${init.method ?? 'GET'} ${path} → HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res;
};
const countVisits = async (since) => {
  const res = await api(`/rest/v1/page_visits?select=id&created_at=gte.${encodeURIComponent(since)}`, { method: 'HEAD', headers: { Prefer: 'count=exact' } });
  return Number(res.headers.get('content-range')?.split('/')[1] ?? NaN);
};

const started = new Date().toISOString();
const email = `rauchtest-${Date.now()}@example.test`;
const password = `Rt-${crypto.randomUUID()}`;
const errorText = `Rauchtest-Fehler ${Date.now()}`;
let userId;
let albumId;

console.log(`\nLogin-Rauchtest gegen ${BASE} (Supabase ${API})`);
try {
  // ---------------------------------------------------------------- Testkonto
  const created = await api('/auth/v1/admin/users', { method: 'POST', body: JSON.stringify({ email, password, email_confirm: true }) }).then((r) => r.json());
  userId = created.id;
  await api('/rest/v1/admin_users', { method: 'POST', body: JSON.stringify({ user_id: userId }) });
  // profiles.is_admin schützt ein Trigger (nur Admins dürfen es setzen) – daher direkt in der
  // lokalen Datenbank mit abgeschalteten Triggern
  const projectId = readFileSync(new URL('../supabase/config.toml', import.meta.url), 'utf8').match(/^project_id\s*=\s*"([^"]+)"/m)?.[1];
  execFileSync('docker', ['exec', '-i', `supabase_db_${projectId}`, 'psql', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1', '-qc',
    `SET session_replication_role = replica; UPDATE public.profiles SET is_admin = true, has_album_access = true, full_name = 'Rauch Test' WHERE id = '${userId}';`]);
  const session = await fetch(`${API}/auth/v1/token?grant_type=password`, {
    method: 'POST', headers: { apikey: ANON, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }),
  }).then((r) => r.json());
  if (!session.access_token) throw new Error('Anmeldung des Testkontos fehlgeschlagen');
  ok(`Testkonto angelegt und angemeldet (${email})`);

  // Testfehler über denselben Weg wie die Website melden (als Gast)
  await fetch(`${API}/rest/v1/rpc/log_client_error`, {
    method: 'POST', headers: { apikey: ANON, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_message: errorText, p_source: 'smoke-test-auth.mjs', p_path: '/rauchtest' }),
  });

  await withChrome({}, async ({ send, evaluate, waitFor, messages }) => {
    const h1 = () => waitFor('document.querySelector("h1")?.textContent?.trim() || null');
    const problems = () => [...new Set(messages)].filter((m) => !IGNORE.some((re) => re.test(m)));

    // ---------------------------------------------------------------- Gast wird gezählt
    const beforeGuest = await countVisits(started);
    await send('Page.navigate', { url: `${BASE}/impressum` });
    await h1();
    await sleep(2000);
    const afterGuest = await countVisits(started);
    afterGuest > beforeGuest ? ok('Gastbesuch wird gezählt') : fail(`Gastbesuch nicht gezählt (${beforeGuest} → ${afterGuest})`);

    // ---------------------------------------------------------------- private Kontaktdaten: Gast sieht nichts
    const privateRow = (await api('/rest/v1/private_contact?select=phone_intl').then((r) => r.json()))[0] ?? null;
    const guestContact = await fetch(`${API}/rest/v1/private_contact?select=phone_intl`, { headers: { apikey: ANON } });
    const guestRows = guestContact.ok ? await guestContact.json() : [];
    guestRows.length === 0 ? ok(`Gast liest keine privaten Kontaktdaten (HTTP ${guestContact.status})`) : fail('Gast kann private Kontaktdaten lesen!');
    const guestPdf = await fetch(`${API}/storage/v1/object/documents/Lebenslauf.pdf`, { headers: { apikey: ANON, Authorization: `Bearer ${ANON}` } });
    !guestPdf.ok ? ok(`Gast lädt die Lebenslauf-PDF nicht (HTTP ${guestPdf.status})`) : fail('Gast kann die Lebenslauf-PDF laden!');
    await send('Page.navigate', { url: `${BASE}/lebenslauf` });
    await h1();
    await sleep(1500);
    const guestTel = await evaluate('!!document.querySelector(\'a[href^="tel:"]\')');
    !guestTel ? ok('Lebenslauf als Gast ohne Telefonnummer') : fail('Lebenslauf zeigt Gästen die Telefonnummer');
    await sleep(1000);
    const guestBaseline = await countVisits(started); // inkl. des Gastbesuchs auf /lebenslauf

    // ---------------------------------------------------------------- als Admin anmelden
    const storageKey = `sb-${new URL(API).hostname.split('.')[0]}-auth-token`;
    await send('Page.addScriptToEvaluateOnNewDocument', {
      source: `try { localStorage.setItem(${JSON.stringify(storageKey)}, ${JSON.stringify(JSON.stringify(session))}); } catch {}`,
    });

    const PAGES = { '/admin': 'Administration', '/fotoalbum': 'Fotoalbum', '/musikbox': 'Musikbox', '/filebox': 'Filebox', '/lebenslauf': 'Ralf Meifort', '/': 'Ralf Meifort' };
    for (const [path, heading] of Object.entries(PAGES)) {
      messages.length = 0;
      await send('Page.navigate', { url: BASE + path });
      const found = await waitFor(`document.querySelector("h1")?.textContent?.trim() === ${JSON.stringify(heading)} && !document.querySelector('[aria-label="Wird geladen"]')`, 15000);
      await sleep(1500);
      const text = await evaluate('document.querySelector("h1")?.textContent?.trim() || null');
      if (!found) fail(`${path}: Überschrift "${text}" statt "${heading}"`);
      else if (problems().length) fail(`${path}: Konsolenmeldung(en): ${problems().slice(0, 3).map((p) => p.slice(0, 160)).join(' | ')}`);
      else ok(`${path}: "${heading}" als Admin, keine Konsolenfehler`);

      if (path === '/lebenslauf' && found) {
        if (privateRow) {
          const tel = await waitFor('document.querySelector(\'a[href^="tel:"]\')?.getAttribute("href") || null', 5000);
          tel === `tel:${privateRow.phone_intl}` ? ok('Lebenslauf zeigt angemeldet die Telefonnummer') : fail(`Lebenslauf angemeldet: Telefon-Link "${tel}"`);
        } else {
          ok('Lebenslauf angemeldet: keine privaten Kontaktdaten hinterlegt (übersprungen)');
        }
        const pdf = await fetch(`${API}/storage/v1/object/authenticated/documents/Lebenslauf.pdf`, { headers: { apikey: ANON, Authorization: `Bearer ${session.access_token}` } });
        if (pdf.ok) ok(`Lebenslauf-PDF angemeldet abrufbar (${Math.round((await pdf.arrayBuffer()).byteLength / 1024)} KB)`);
        else if (process.env.SMOKE_NO_CLOUDFLARE) ok(`Lebenslauf-PDF nicht im Bucket (HTTP ${pdf.status}, in CI erwartet)`);
        else fail(`Lebenslauf-PDF angemeldet nicht abrufbar (HTTP ${pdf.status})`);
      }
      if (path === '/' && found) {
        const greeting = await waitFor('[...document.querySelectorAll("p")].map((p) => p.textContent.replace(/\\s+/g, " ").trim()).find((t) => t.startsWith("Willkommen zurück")) || null', 5000);
        greeting === 'Willkommen zurück, Rauch Test' ? ok('Startseite begrüßt mit vollem Namen') : fail(`Begrüßung: "${greeting}"`);
      }
      if (path === '/admin' && found) {
        const tabs = await evaluate('[...document.querySelectorAll(\'[role="tab"]\')].map((t) => t.textContent.trim())');
        if (!tabs?.length) { fail('Administration: keine Reiter gefunden (nicht als Admin angemeldet?)'); continue; }
        const broken = [];
        for (const label of tabs) {
          messages.length = 0;
          await evaluate(`[...document.querySelectorAll('[role="tab"]')].find((t) => t.textContent.trim() === ${JSON.stringify(label)})?.click()`);
          await sleep(1500);
          if (problems().length) broken.push(`${label}: ${problems()[0].slice(0, 120)}`);
        }
        broken.length ? fail(`Admin-Reiter mit Konsolenfehlern: ${broken.join(' | ')}`) : ok(`Alle ${tabs.length} Admin-Reiter ohne Konsolenfehler`);

        await evaluate(`[...document.querySelectorAll('[role="tab"]')].find((t) => t.textContent.trim() === 'Fehler')?.click()`);
        const shown = await waitFor(`document.body.innerText.includes(${JSON.stringify(errorText)})`, 8000);
        shown ? ok('Fehlerprotokoll zeigt den Testfehler') : fail('Testfehler erscheint nicht im Fehlerprotokoll');
      }
    }

    // ---------------------------------------------------------------- Foto-Upload
    const album = await api('/rest/v1/photo_albums', {
      method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ name: `Rauchtest-Album ${Date.now()}` }),
    }).then((r) => r.json());
    albumId = album[0].id;
    // Testbild 3200×2400 (größer als die 2560-px-Grenze), im Browser erzeugt
    const dataUrl = await evaluate(`(() => {
      const c = document.createElement('canvas'); c.width = 3200; c.height = 2400;
      const g = c.getContext('2d');
      const grad = g.createLinearGradient(0, 0, 3200, 2400); grad.addColorStop(0, '#1e3a8a'); grad.addColorStop(1, '#f59e0b');
      g.fillStyle = grad; g.fillRect(0, 0, 3200, 2400);
      for (let i = 0; i < 4000; i++) { g.fillStyle = 'hsl(' + (i * 37 % 360) + ',70%,50%)'; g.fillRect((i * 97) % 3200, (i * 53) % 2400, 40, 40); }
      return c.toDataURL('image/jpeg', 0.95);
    })()`);
    const workDir = mkdtempSync(join(tmpdir(), 'meifort-upload-'));
    const testImage = join(workDir, 'rauchtest.jpg');
    writeFileSync(testImage, Buffer.from(dataUrl.split(',')[1], 'base64'));
    try {
      messages.length = 0;
      await send('Page.navigate', { url: `${BASE}/fotoalbum` });
      await waitFor(`!!document.getElementById('album-card-${albumId}')`, 15000);
      await evaluate(`document.getElementById('album-card-${albumId}').click()`);
      await waitFor(`[...document.querySelectorAll('button')].some((b) => b.textContent.trim() === 'Fotos hochladen')`, 10000);
      await evaluate(`[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Fotos hochladen').click()`);
      await waitFor('!!document.querySelector(\'input[type="file"]\')', 5000);
      const { root } = await send('DOM.getDocument', {});
      const { nodeId } = await send('DOM.querySelector', { nodeId: root.nodeId, selector: 'input[type="file"]' });
      await send('DOM.setFileInputFiles', { nodeId, files: [testImage] });
      await waitFor(`[...document.querySelectorAll('button')].some((b) => b.textContent.trim() === 'Hochladen' && !b.disabled)`, 5000);
      await evaluate(`[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Hochladen').click()`);
      let photo;
      for (let i = 0; i < 40 && !photo; i++) {
        await sleep(500);
        photo = (await api(`/rest/v1/photos?album_id=eq.${albumId}&select=file_path,thumb_path,file_size,mime_type`).then((r) => r.json()))[0];
      }
      if (!photo) throw new Error('kein Foto in der Datenbank angekommen');
      const original = readFileSync(testImage).length;
      const shownThumb = await waitFor(`[...document.querySelectorAll('img')].some((i) => i.src.includes('.thumb.jpg'))`, 10000);
      const okUpload = photo.thumb_path && photo.mime_type === 'image/jpeg' && photo.file_size < original && shownThumb;
      okUpload ? ok(`Foto-Upload: ${Math.round(original / 1024)} KB → ${Math.round(photo.file_size / 1024)} KB, Vorschaubild angezeigt`)
        : fail(`Foto-Upload: ${JSON.stringify(photo)}, Vorschaubild angezeigt: ${shownThumb}`);
      if (problems().length) fail(`Fotoalbum: Konsolenmeldung(en): ${problems().slice(0, 3).map((p) => p.slice(0, 160)).join(' | ')}`);
    } finally {
      rmSync(workDir, { recursive: true, force: true });
    }

    // ---------------------------------------------------------------- Admin wird nicht gezählt
    const afterAdmin = await countVisits(started);
    afterAdmin === guestBaseline ? ok('Admin-Besuche werden nicht gezählt') : fail(`Admin-Besuche wurden gezählt (${guestBaseline} → ${afterAdmin})`);
  });
} catch (e) {
  fail(`Abgebrochen: ${e.message}`);
} finally {
  // ---------------------------------------------------------------- aufräumen
  const cleanup = [
    api(`/rest/v1/client_errors?message=eq.${encodeURIComponent(errorText)}`, { method: 'DELETE' }),
    api(`/rest/v1/page_visits?created_at=gte.${encodeURIComponent(started)}`, { method: 'DELETE' }),
    api(`/rest/v1/section_views?created_at=gte.${encodeURIComponent(started)}`, { method: 'DELETE' }),
  ];
  if (albumId) {
    // Dateien des Testalbums löschen, dann das Album (Fotos per ON DELETE CASCADE)
    cleanup.push((async () => {
      const files = await api(`/rest/v1/photos?album_id=eq.${albumId}&select=file_path,thumb_path`).then((r) => r.json());
      const prefixes = files.flatMap((f) => [f.file_path, f.thumb_path].filter(Boolean));
      if (prefixes.length) await api('/storage/v1/object/photos', { method: 'DELETE', body: JSON.stringify({ prefixes }) });
      await api(`/rest/v1/photo_albums?id=eq.${albumId}`, { method: 'DELETE' });
    })());
  }
  if (userId) cleanup.push(api(`/auth/v1/admin/users/${userId}`, { method: 'DELETE' }));
  const results = await Promise.allSettled(cleanup);
  const failed = results.filter((r) => r.status === 'rejected');
  failed.length ? fail(`Aufräumen unvollständig: ${failed.map((r) => r.reason.message).join(' | ')}`) : ok('Testkonto und Testdaten gelöscht');
}

console.log(failures ? `\n\x1b[31m✗ ${failures} Prüfung(en) fehlgeschlagen\x1b[0m` : '\n\x1b[32m✓ Login-Rauchtest bestanden\x1b[0m');
process.exit(failures ? 1 : 0);
