#!/usr/bin/env node
// Rauchtest für die angemeldeten Bereiche – nur gegen die LOKALE Supabase-Instanz.
// Legt ein vorübergehendes Admin-Konto an, meldet es im Browser an und prüft:
//   - Administration (alle Reiter), Fotoalbum, Musikbox und Filebox laden ohne Konsolenfehler
//   - das Fehlerprotokoll (Admin → Fehler) zeigt einen gemeldeten Testfehler
//   - Besuche von Admins zählen nicht in der Besuchsstatistik, Gastbesuche schon
// Danach werden Testkonto, Testfehler und die Test-Besuche wieder gelöscht.
//
// Voraussetzung: "supabase start" läuft und die Website ist gegen die lokale Instanz gebaut
// (npm run build → nginx-Container auf http://localhost:8080, oder npm run dev).
// Aufruf:  node scripts/smoke-test-auth.mjs [http://localhost:8080]

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { hasChrome, sleep, withChrome } from './lib/chrome.mjs';

const BASE = (process.argv[2] ?? 'http://localhost:8080').replace(/\/$/, '');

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
    `SET session_replication_role = replica; UPDATE public.profiles SET is_admin = true, has_album_access = true WHERE id = '${userId}';`]);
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
    const problems = () => [...new Set(messages)];

    // ---------------------------------------------------------------- Gast wird gezählt
    const beforeGuest = await countVisits(started);
    await send('Page.navigate', { url: `${BASE}/impressum` });
    await h1();
    await sleep(2000);
    const afterGuest = await countVisits(started);
    afterGuest > beforeGuest ? ok('Gastbesuch wird gezählt') : fail(`Gastbesuch nicht gezählt (${beforeGuest} → ${afterGuest})`);

    // ---------------------------------------------------------------- als Admin anmelden
    const storageKey = `sb-${new URL(API).hostname.split('.')[0]}-auth-token`;
    await send('Page.addScriptToEvaluateOnNewDocument', {
      source: `try { localStorage.setItem(${JSON.stringify(storageKey)}, ${JSON.stringify(JSON.stringify(session))}); } catch {}`,
    });

    const PAGES = { '/admin': 'Administration', '/fotoalbum': 'Fotoalbum', '/musikbox': 'Musikbox', '/filebox': 'Filebox', '/': 'Ralf Meifort' };
    for (const [path, heading] of Object.entries(PAGES)) {
      messages.length = 0;
      await send('Page.navigate', { url: BASE + path });
      const found = await waitFor(`document.querySelector("h1")?.textContent?.trim() === ${JSON.stringify(heading)} && !document.querySelector('[aria-label="Wird geladen"]')`, 15000);
      await sleep(1500);
      const text = await evaluate('document.querySelector("h1")?.textContent?.trim() || null');
      if (!found) fail(`${path}: Überschrift "${text}" statt "${heading}"`);
      else if (problems().length) fail(`${path}: Konsolenmeldung(en): ${problems().slice(0, 3).map((p) => p.slice(0, 160)).join(' | ')}`);
      else ok(`${path}: "${heading}" als Admin, keine Konsolenfehler`);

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

    // ---------------------------------------------------------------- Admin wird nicht gezählt
    const afterAdmin = await countVisits(started);
    afterAdmin === afterGuest ? ok('Admin-Besuche werden nicht gezählt') : fail(`Admin-Besuche wurden gezählt (${afterGuest} → ${afterAdmin})`);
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
  if (userId) cleanup.push(api(`/auth/v1/admin/users/${userId}`, { method: 'DELETE' }));
  const results = await Promise.allSettled(cleanup);
  const failed = results.filter((r) => r.status === 'rejected');
  failed.length ? fail(`Aufräumen unvollständig: ${failed.map((r) => r.reason.message).join(' | ')}`) : ok('Testkonto und Testdaten gelöscht');
}

console.log(failures ? `\n\x1b[31m✗ ${failures} Prüfung(en) fehlgeschlagen\x1b[0m` : '\n\x1b[32m✓ Login-Rauchtest bestanden\x1b[0m');
process.exit(failures ? 1 : 0);
