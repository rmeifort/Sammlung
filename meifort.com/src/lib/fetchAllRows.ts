/**
 * Lädt ALLE Zeilen einer Abfrage seitenweise.
 *
 * PostgREST/Supabase liefert pro Anfrage höchstens `max_rows` Zeilen (Standard 1000).
 * Statistiken, die Rohdaten im Browser zählen, wären ohne Seitenabruf ab 1000 Einträgen
 * zu niedrig. `build(from, to)` muss die Abfrage inkl. `.order(...)` (stabile Reihenfolge)
 * und `.range(from, to)` liefern.
 */
export async function fetchAllRows<T>(
  build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
  pageSize = 1000
): Promise<{ data: T[]; error: unknown }> {
  const rows: T[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await build(from, from + pageSize - 1);
    if (error) return { data: rows, error };
    const page = data ?? [];
    rows.push(...page);
    if (page.length < pageSize) break;
  }
  return { data: rows, error: null };
}
