#!/usr/bin/env bash
# Prüft, ob sich eine Sicherung (scripts/backup-prod.sh) vollständig wiederherstellen lässt.
#
# Startet dafür einen eigenen, leeren Supabase-Stack (Projekt "meifort-restore-test",
# andere Ports) – die lokale Entwicklungsdatenbank bleibt unberührt. Danach:
#   1. Rollen, Schema und Daten einspielen
#   2. je Tabelle die Zeilenzahl mit der Sicherung vergleichen
#   3. jede Storage-Datei der Sicherung mit dem Eintrag in storage.objects vergleichen (Name, Größe)
#   4. Stack wieder entfernen
#
# Aufruf:  npm run restore-test                 (neueste Sicherung)
#          npm run restore-test -- <Ordner>     (bestimmte Sicherung)
# Voraussetzung: Docker läuft.
set -euo pipefail

BACKUP_ROOT="${BACKUP_DIR:-$HOME/Backups/meifort.com}"
SRC="${1:-$(find "$BACKUP_ROOT" -mindepth 1 -maxdepth 1 -type d -name '20??-??-??_??????' | sort | tail -1)}"
[[ -d "$SRC" && -f "$SRC/data.sql.gz" ]] || { echo "Keine Sicherung gefunden: $SRC" >&2; exit 1; }

WORK=$(mktemp -d "${TMPDIR:-/tmp}/meifort-restore.XXXXXX")
PROJECT=meifort-restore-test
DB_CONTAINER="supabase_db_$PROJECT"
step() { printf '\n\033[1m%s\033[0m\n' "$*"; }
cleanup() {
  (cd "$WORK" && supabase stop --no-backup >/dev/null 2>&1) || true
  rm -rf "$WORK"
}
trap cleanup EXIT

step "Sicherung: $SRC"

step "Leeren Test-Stack starten (Ports 556xx)"
cd "$WORK"
mkdir -p supabase
# Eigene Minimal-Konfiguration (eigener Projektname, eigene Ports, gleiche Postgres-Version)
cat >supabase/config.toml <<EOF
project_id = "$PROJECT"
[api]
port = 55621
[db]
port = 55622
shadow_port = 55620
major_version = 17
[db.pooler]
enabled = false
[studio]
enabled = false
[local_smtp]
enabled = false
[analytics]
enabled = false
[realtime]
enabled = false
[edge_runtime]
enabled = false
EOF
# Nur Datenbank + Auth + Storage: deren Migrationen legen die Tabellen in auth/storage an.
supabase start -x realtime,imgproxy,kong,mailpit,postgrest,postgres-meta,studio,edge-runtime,logflare,vector,supavisor \
  >"$WORK/start.log" 2>&1 || { tail -20 "$WORK/start.log"; exit 1; }

psql_test() { docker exec -i "$DB_CONTAINER" psql -U postgres -d postgres -v ON_ERROR_STOP=0 -q "$@"; }

step "Einspielen: Rollen, Schema, Daten"
ERRS=0
for part in roles schema data; do
  {
    [[ $part == data ]] && echo "SET session_replication_role = replica;"
    gunzip -c "$SRC/$part.sql.gz"
  } | psql_test >"$WORK/$part.out" 2>"$WORK/$part.err" || true
  # Rollen und Supabase-eigene Objekte existieren im frischen Stack schon – diese Meldungen sind erwartet.
  n=$(grep -c 'ERROR' "$WORK/$part.err" | tr -d ' ' || true)
  unexpected=$(grep 'ERROR' "$WORK/$part.err" | grep -vcE 'already exists|must be owner|permission denied to (alter|set|create|grant)|role ".*" does not exist|cannot be altered|reserved role|permission denied for table (buckets_vectors|vector_indexes)|duplicate key value violates unique constraint "(schema_migrations|migrations)_pkey"' | tr -d ' ' || true)
  printf '  %-7s %s Meldungen, davon unerwartet: %s\n' "$part" "${n:-0}" "${unexpected:-0}"
  if [[ "${unexpected:-0}" != 0 ]]; then
    grep 'ERROR' "$WORK/$part.err" | grep -vE 'already exists|must be owner|permission denied to (alter|set|create|grant)|role ".*" does not exist|cannot be altered|reserved role|permission denied for table (buckets_vectors|vector_indexes)|duplicate key value violates unique constraint "(schema_migrations|migrations)_pkey"' | sort | uniq -c | head -10
    ERRS=$((ERRS + unexpected))
  fi
done

step "Zeilen je Tabelle: Sicherung ↔ wiederhergestellt"
EXPECTED="$WORK/expected.tsv"
gunzip -c "$SRC/data.sql.gz" | awk '
  /^COPY / { tbl=$2; n=0; inblock=1; next }
  inblock && /^\\\.$/ { print tbl "\t" n; inblock=0; next }
  inblock { n++ }' >"$EXPECTED"
MISMATCH=0; CHECKED=0
while IFS=$'\t' read -r tbl n; do
  got=$(docker exec "$DB_CONTAINER" psql -U postgres -tAc "select count(*) from $tbl" 2>/dev/null || echo "fehlt")
  CHECKED=$((CHECKED + 1))
  if [[ "$got" != "$n" ]]; then
    printf '  ✗ %-45s Sicherung %s, wiederhergestellt %s\n' "$tbl" "$n" "$got"; MISMATCH=$((MISMATCH + 1))
  elif [[ "$n" != 0 && "$tbl" == \"public\".* || "$tbl" == '"auth"."users"' || "$tbl" == '"storage"."objects"' ]]; then
    printf '  ✓ %-45s %s\n' "$tbl" "$n"
  fi
done <"$EXPECTED"
echo "  $CHECKED Tabellen geprüft, Abweichungen: $MISMATCH"

step "Storage-Dateien ↔ storage.objects"
FMISS=0
OBJECTS=$(docker exec "$DB_CONTAINER" psql -U postgres -tA -F $'\t' -c "select bucket_id, name, coalesce(metadata->>'size','') from storage.objects order by 1,2")
NOBJ=$(printf '%s\n' "$OBJECTS" | grep -c . || true)
while IFS=$'\t' read -r bucket name size; do
  [[ -z "$bucket" ]] && continue
  f="$SRC/storage/$bucket/$name"
  # Ältere Sicherungen liegen eine Ebene tiefer (storage/<bucket>/<bucket>/…)
  [[ -f "$f" ]] || f="$SRC/storage/$bucket/$bucket/$name"
  if [[ ! -f "$f" ]]; then echo "  ✗ fehlt: $bucket/$name"; FMISS=$((FMISS + 1)); continue; fi
  actual=$(stat -f %z "$f")
  if [[ -n "$size" && "$actual" != "$size" ]]; then echo "  ✗ Größe: $bucket/$name ($actual statt $size)"; FMISS=$((FMISS + 1)); fi
done <<<"$OBJECTS"
NFILES=$(find "$SRC/storage" -type f | wc -l | tr -d ' ')
echo "  $NOBJ Einträge in storage.objects, $NFILES Dateien in der Sicherung, Abweichungen: $FMISS"

step "Ergebnis"
if [[ $ERRS == 0 && $MISMATCH == 0 && $FMISS == 0 && "$NOBJ" == "$NFILES" ]]; then
  printf '\033[32m✓ Sicherung %s lässt sich vollständig wiederherstellen.\033[0m\n' "$(basename "$SRC")"
else
  printf '\033[31m✗ Wiederherstellung unvollständig (Fehler %s, Tabellen %s, Dateien %s).\033[0m\n' "$ERRS" "$MISMATCH" "$FMISS"
  exit 1
fi
