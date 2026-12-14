/**
 * Anonyme Besucher-ID für die eigene Statistik – bewusst OHNE Speicherung im Browser
 * (kein localStorage, kein Cookie). Die ID lebt nur im Arbeitsspeicher dieses Tabs:
 * Seitenwechsel innerhalb der Website zählen als ein Besuch, ein Neuladen oder ein neuer
 * Tab ergibt einen neuen Besuch. Dadurch ist keine Einwilligung nach § 25 TDDDG nötig.
 */
let visitorId: string | null = null;

export function getVisitorId(): string {
  if (!visitorId) {
    visitorId = crypto.randomUUID();
    // Frühere Versionen haben die ID dauerhaft gespeichert – Altbestand entfernen.
    try {
      localStorage.removeItem('visitor_id');
      localStorage.removeItem('photo_visitor_id');
    } catch {
      /* Speicher nicht verfügbar – nichts zu tun */
    }
  }
  return visitorId;
}
