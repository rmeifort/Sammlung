#!/usr/bin/env bash
# Sichert das Supabase-Produktivprojekt von www.meifort.com auf diesen Mac:
#   - Datenbank: Rollen, Schema und Daten (je eine SQL-Datei, gzip-komprimiert)
#   - Storage: alle Dateien der Buckets photos, music und filebox
#
# Aufruf:  npm run backup
#          BACKUP_DIR=/Volumes/Platte/meifort npm run backup   (anderes Ziel)
#          KEEP=30 npm run backup                              (Anzahl aufbewahrter Sicherungen)
#
# Ziel standardmäßig: ~/Backups/meifort.com/<Datum_Uhrzeit>/
# Zugangsdaten: supabase/.env.prod (SUPABASE_DB_PASSWORD, nicht im Git).
#
# Wiederherstellen (Beispiel, in eine leere Datenbank):
#   gunzip -c roles.sql.gz schema.sql.gz data.sql.gz | psql "<Verbindungs-URL>"
#   supabase storage cp -r <Sicherung>/storage/photos ss:///photos --remote --experimental
set -euo pipefail

cd "$(dirname "$0")/.."
BACKUP_ROOT="${BACKUP_DIR:-$HOME/Backups/meifort.com}"
KEEP="${KEEP:-14}"
BUCKETS=(photos music filebox)

die() { printf '\033[31mFehler: %s\033[0m\n' "$*" >&2; exit 1; }
step() { printf '\n\033[1m%s\033[0m\n' "$*"; }

[[ -f supabase/.env.prod ]] || die "supabase/.env.prod fehlt"
set -a
# shellcheck disable=SC1091
. ./supabase/.env.prod
set +a
[[ -n "${SUPABASE_DB_PASSWORD:-}" ]] || die "SUPABASE_DB_PASSWORD fehlt in supabase/.env.prod"
export SUPABASE_YES=1

TARGET="$BACKUP_ROOT/$(date +%Y-%m-%d_%H%M%S)"
PARTIAL="$TARGET.unvollstaendig"
mkdir -p "$PARTIAL/storage"
trap 'printf "\nSicherung abgebrochen – Reste liegen in %s\n" "$PARTIAL" >&2' ERR

LOG="$PARTIAL/backup.log"
run() { # führt einen Befehl aus, protokolliert die Ausgabe und bricht bei Fehlern ab
  if ! "$@" >>"$LOG" 2>&1; then
    tail -20 "$LOG" >&2
    die "Befehl fehlgeschlagen: $1 $2 $3"
  fi
}

dump() { # $1 = Dateiname, Rest = zusätzliche Flags
  local name=$1; shift
  run supabase db dump --remote -p "$SUPABASE_DB_PASSWORD" -f "$PARTIAL/$name" "$@"
  [[ -s "$PARTIAL/$name" ]] || die "Dump $name ist leer"
  gzip -9 "$PARTIAL/$name"
}

step "Datenbank: Rollen"
dump roles.sql --role-only
step "Datenbank: Schema"
dump schema.sql
step "Datenbank: Daten"
dump data.sql --data-only --use-copy

for b in "${BUCKETS[@]}"; do
  step "Storage: $b"
  mkdir -p "$PARTIAL/storage/$b"
  run supabase storage cp -r "ss:///$b" "$PARTIAL/storage/$b" --remote --experimental -j 4
done

mv "$PARTIAL" "$TARGET"
trap - ERR

step "Fertig: $TARGET"
du -sh "$TARGET"/* "$TARGET"/storage/* 2>/dev/null || true
printf 'Dateien im Storage: %s\n' "$(find "$TARGET/storage" -type f | wc -l | tr -d ' ')"

# Alte vollständige Sicherungen aufräumen (nur Ordner mit Datumsnamen)
OLD=$(find "$BACKUP_ROOT" -mindepth 1 -maxdepth 1 -type d -name '20??-??-??_??????' | sort -r | tail -n +"$((KEEP + 1))")
if [[ -n "$OLD" ]]; then
  step "Entferne alte Sicherungen (behalte $KEEP)"
  while IFS= read -r d; do echo "  $d"; rm -rf "$d"; done <<< "$OLD"
fi
