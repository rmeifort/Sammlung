/**
 * Läuft die Seite gerade im Build-Vorrendern (scripts/prerender.mjs)? Dann keine Statistik,
 * kein Captcha und nichts, was nur im echten Browser eines Besuchers passieren soll.
 */
export function isPrerendering(): boolean {
  return typeof window !== 'undefined' && (window as unknown as { __PRERENDER__?: boolean }).__PRERENDER__ === true;
}
