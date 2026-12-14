// Meldet JavaScript-Fehler aus dem Browser an das Fehlerprotokoll (Tabelle client_errors,
// Admin → Fehler). Keine externen Dienste, keine IP-Adressen.
import { supabase } from '@/integrations/supabase/client';
import { isPrerendering } from '@/lib/tracking';

const MAX_REPORTS_PER_PAGE = 10;
// Meldungen ohne Aussagekraft oder von Browser-Erweiterungen
const IGNORE = [/ResizeObserver loop/i, /^Script error\.?$/i, /extension:\/\//i, /AbortError/i];

let reported = 0;
const seen = new Set<string>();

export function reportError(message: string, source?: string, stack?: string): void {
  if (isPrerendering() || reported >= MAX_REPORTS_PER_PAGE) return;
  if ([message, source, stack].some((t) => t && IGNORE.some((re) => re.test(t)))) return;
  const key = `${message}|${source ?? ''}`;
  if (seen.has(key)) return;
  seen.add(key);
  reported++;
  void supabase
    .rpc('log_client_error', {
      p_message: message.slice(0, 500),
      p_source: source?.slice(0, 300),
      p_stack: stack?.slice(0, 4000),
      p_path: window.location.pathname,
      p_user_agent: navigator.userAgent.slice(0, 300),
    })
    .then(({ error }) => {
      if (error) console.debug('Fehlerprotokoll nicht erreichbar:', error.message);
    });
}

const RELOAD_KEY = 'meifort-chunk-reload';

export function installErrorLog(): void {
  // Nach einem Deploy gibt es die Dateien der alten Version nicht mehr. Wer die Seite noch
  // offen hat, bekommt beim Nachladen (z. B. Admin, Filebox) einen Ladefehler – dann einmal
  // neu laden, damit die aktuelle Version kommt (Schutz vor Endlosschleife: höchstens 1× pro Minute).
  window.addEventListener('vite:preloadError', (event) => {
    const last = Number(sessionStorage.getItem(RELOAD_KEY)) || 0;
    if (Date.now() - last < 60_000) return; // Fehler normal melden
    event.preventDefault();
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
    window.location.reload();
  });
  window.addEventListener('error', (event) => {
    // Ladefehler von Bildern/Skripten haben kein ErrorEvent mit Meldung
    if (!(event instanceof ErrorEvent) || !event.message) return;
    const where = event.filename ? `${event.filename}:${event.lineno}:${event.colno}` : undefined;
    reportError(event.message, where, event.error instanceof Error ? event.error.stack : undefined);
  });
  // Von den Sicherheitsregeln (Content-Security-Policy in public/_headers) blockierte Inhalte –
  // zeigt, wenn eine Regel nach einer Änderung zu streng ist
  document.addEventListener('securitypolicyviolation', (event) => {
    if (event.disposition !== 'enforce') return;
    const blocked = event.blockedURI || 'inline';
    reportError(`CSP blockiert (${event.effectiveDirective}): ${blocked}`, event.sourceFile ? `${event.sourceFile}:${event.lineNumber}` : undefined);
  });
  window.addEventListener('unhandledrejection', (event) => {
    const reason: unknown = event.reason;
    if (reason instanceof Error) reportError(`Unbehandelt: ${reason.message}`, undefined, reason.stack);
    else reportError(`Unbehandelt: ${String(reason).slice(0, 300)}`);
  });
}
