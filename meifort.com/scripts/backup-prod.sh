#!/usr/bin/env bash
# Sichert das Supabase-Produktivprojekt von www.meifort.com auf diesen Mac:
#   - Datenbank: Rollen, Schema und Daten (je eine SQL-Datei, gzip-komprimiert)
#   - Storage: alle Dateien der Buckets photos, music, filebox und documents
#   - Konfiguration (scripts/backup-config.sh): Zugangsdaten, Quellcode (Git-Bundle), Word-Vorlage,
#     Cloudflare- und Supabase-Einstellungen; die Zugangsdaten zusätzlich nach iCloud …/Zugangsdaten
#
# Aufruf:  npm run backup
#          BACKUP_DIR=/Volumes/Platte/meifort npm run backup   (anderes Ziel)
#          KEEP=30 npm run backup                              (Anzahl aufbewahrter Sicherungen)
#          MIRROR_DIR= npm run backup                          (ohne Zweitkopie)
#
# Ziel standardmäßig: ~/Backups/meifort.com/<Datum_Uhrzeit>/
# Zweitkopie: iCloud Drive/Backups/meifort.com/ (die letzten MIRROR_KEEP=7 Sicherungen)
# Zugangsdaten: supabase/.env.prod (SUPABASE_DB_PASSWORD, nicht im Git).
#
# Wiederherstellen (Beispiel, in eine leere Datenbank):
#   gunzip -c roles.sql.gz schema.sql.gz data.sql.gz | psql "<Verbindungs-URL>"
#   Dateien: je Bucket mit "supabase storage cp -r <Sicherung>/storage/<bucket>/… ss:///<bucket>/… --remote --experimental"
set -euo pipefail

cd "$(dirname "$0")/.."
BACKUP_ROOT="${BACKUP_DIR:-$HOME/Backups/meifort.com}"
KEEP="${KEEP:-14}"
MIRROR_DIR="${MIRROR_DIR-$HOME/Library/Mobile Documents/com~apple~CloudDocs/Backups/meifort.com}"
MIRROR_KEEP="${MIRROR_KEEP:-7}"
BUCKETS=(photos music filebox documents)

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
  # legt den Ordner storage/<bucket>/ selbst an
  run supabase storage cp -r "ss:///$b" "$PARTIAL/storage" --remote --experimental -j 4
done

step "Konfiguration, Zugangsdaten, Quellcode"
# Fehlende Teile brechen die Sicherung nicht ab, führen aber am Ende zu Exit-Code 3 (Mitteilung)
CONFIG_RC=0
bash scripts/backup-config.sh "$PARTIAL/konfiguration" || CONFIG_RC=$?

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

# Zweitkopie (z. B. iCloud Drive), damit eine Sicherung auch einen Defekt dieses Macs übersteht
prune() { # $1 = Ordner, $2 = Anzahl behalten
  find "$1" -mindepth 1 -maxdepth 1 -type d -name '20??-??-??_??????' | sort -r | tail -n +"$(($2 + 1))" |
    while IFS= read -r d; do echo "  entferne $d"; rm -rf "$d"; done
}
if [[ -n "$MIRROR_DIR" ]]; then
  step "Zweitkopie nach $MIRROR_DIR"
  mkdir -p "$MIRROR_DIR"
  rsync -a "$TARGET" "$MIRROR_DIR/"
  printf 'Kopiert: %s\n' "$(du -sh "$MIRROR_DIR/$(basename "$TARGET")" | cut -f1)"
  prune "$MIRROR_DIR" "$MIRROR_KEEP"
  # Immer aktuelle Zugangsdaten an fester Stelle (unabhängig von den Sicherungsordnern)
  if compgen -G "$TARGET/konfiguration/zugangsdaten/*" >/dev/null; then
    mkdir -p "$MIRROR_DIR/Zugangsdaten" && chmod 700 "$MIRROR_DIR/Zugangsdaten"
    install -m 600 "$TARGET"/konfiguration/zugangsdaten/* "$MIRROR_DIR/Zugangsdaten/"
    echo "Zugangsdaten aktualisiert: $MIRROR_DIR/Zugangsdaten"
  fi
fi

if [[ $CONFIG_RC != 0 ]]; then
  printf '\n\033[33mWarnung: Konfiguration unvollständig – siehe %s/konfiguration/FEHLER.txt\033[0m\n' "$TARGET" >&2
  exit "$CONFIG_RC"
fi
