// Gemeinsame Steuerung von Google Chrome ohne Fenster (Chrome DevTools Protocol) für
// Rauchtest, Login-Rauchtest und Vorrendern. Benötigt Node 22+ (WebSocket und fetch eingebaut).
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const CHROME = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const hasChrome = () => existsSync(CHROME);

/**
 * Startet Chrome, ruft fn(browser) auf und räumt danach auf.
 * browser.send(method, params)  – CDP-Befehl
 * browser.evaluate(expr)        – JavaScript in der Seite ausführen, Ergebnis als Wert
 * browser.messages              – gesammelte Fehler/Warnungen der Konsole (zum Leeren: length = 0)
 * browser.waitFor(expr, ms)     – wartet, bis expr einen "truthy" Wert liefert, und gibt ihn zurück
 */
export async function withChrome({ ignoreCertErrors = false } = {}, fn) {
  const profile = mkdtempSync(join(tmpdir(), 'meifort-chrome-'));
  const port = 9400 + Math.floor(Math.random() * 500);
  const chrome = spawn(CHROME, [
    '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    `--user-data-dir=${profile}`, `--remote-debugging-port=${port}`,
    ...(ignoreCertErrors ? ['--ignore-certificate-errors'] : []), 'about:blank',
  ], { stdio: 'ignore' });
  let ws;
  try {
    let targets;
    for (let i = 0; i < 40 && !targets; i++) {
      targets = await fetch(`http://127.0.0.1:${port}/json/list`).then((r) => r.json()).catch(() => null);
      if (!targets) await sleep(250);
    }
    if (!targets) throw new Error('Chrome startet nicht');
    ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
    await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
    let id = 0;
    const pending = new Map();
    const messages = [];
    ws.onmessage = (event) => {
      const m = JSON.parse(event.data);
      if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result); pending.delete(m.id); }
      if (m.method === 'Log.entryAdded' && ['error', 'warning'].includes(m.params.entry.level)) {
        const { text, url } = m.params.entry;
        messages.push(url && !text.includes(url) ? `${text} (${url})` : text);
      }
      if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning', 'assert'].includes(m.params.type)) {
        messages.push(m.params.args.map((a) => a.value ?? a.description).join(' '));
      }
      if (m.method === 'Runtime.exceptionThrown') messages.push(`Exception: ${m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text}`);
    };
    const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
    const evaluate = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }))?.result?.value;
    const waitFor = async (expression, ms = 10000) => {
      for (let t = 0; t < ms; t += 250) {
        const v = await evaluate(expression);
        if (v) return v;
        await sleep(250);
      }
      return await evaluate(expression);
    };
    await send('Log.enable'); await send('Runtime.enable'); await send('Page.enable');
    return await fn({ send, evaluate, waitFor, messages });
  } finally {
    ws?.close();
    chrome.kill();
    await sleep(300);
    rmSync(profile, { recursive: true, force: true });
  }
}
