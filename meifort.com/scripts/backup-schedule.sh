#!/usr/bin/env bash
# Richtet die geplanten Läufe per launchd ein (holen verpasste Läufe nach dem Aufwachen nach):
#   - täglich 18:00   Sicherung der Produktion (scripts/backup-prod.sh)
#   - monatlich am 1. um 19:00   Wiederherstellungstest der neuesten Sicherung (scripts/restore-test.sh)
# Schlägt ein Lauf fehl, erscheint eine macOS-Mitteilung (scripts/run-scheduled.sh).
#
#   bash scripts/backup-schedule.sh install     Zeitpläne einrichten (bzw. aktualisieren)
#   bash scripts/backup-schedule.sh uninstall   Zeitpläne entfernen
#   bash scripts/backup-schedule.sh status      zeigt, ob die Zeitpläne aktiv sind, und die Protokolle
#
# Voraussetzung: Docker Desktop läuft (pg_dump und die Test-Datenbank laufen in Containern).
# Protokolle: ~/Library/Logs/meifort-backup.log, ~/Library/Logs/meifort-restore-test.log
set -euo pipefail

DIR="$(cd "$(dirname "$0")" && pwd)"
RUNNER="$DIR/run-scheduled.sh"
PATH_VALUE="/opt/homebrew/bin:/usr/local/bin:$HOME/.docker/bin:/usr/bin:/bin:/usr/sbin:/sbin"

# Name | Titel | Skript | Kalender (plist-Schlüssel) | Protokoll
JOBS=(
  "com.meifort.backup|Sicherung|$DIR/backup-prod.sh|<key>Hour</key><integer>18</integer><key>Minute</key><integer>0</integer>|$HOME/Library/Logs/meifort-backup.log"
  "com.meifort.restore-test|Wiederherstellungstest|$DIR/restore-test.sh|<key>Day</key><integer>1</integer><key>Hour</key><integer>19</integer><key>Minute</key><integer>0</integer>|$HOME/Library/Logs/meifort-restore-test.log"
)

case "${1:-status}" in
  install)
    mkdir -p "$HOME/Library/LaunchAgents"
    for job in "${JOBS[@]}"; do
      IFS='|' read -r label title script calendar logfile <<<"$job"
      plist="$HOME/Library/LaunchAgents/$label.plist"
      cat > "$plist" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$label</string>
  <key>ProgramArguments</key>
  <array><string>/bin/bash</string><string>$RUNNER</string><string>$title</string><string>$script</string></array>
  <key>EnvironmentVariables</key>
  <dict><key>PATH</key><string>$PATH_VALUE</string></dict>
  <key>StartCalendarInterval</key>
  <dict>$calendar</dict>
  <key>StandardOutPath</key><string>$logfile</string>
  <key>StandardErrorPath</key><string>$logfile</string>
</dict>
</plist>
EOF
      launchctl bootout "gui/$(id -u)/$label" 2>/dev/null || true
      launchctl bootstrap "gui/$(id -u)" "$plist"
      echo "Zeitplan aktiv: $title → $logfile"
    done
    ;;
  uninstall)
    for job in "${JOBS[@]}"; do
      IFS='|' read -r label title _ _ _ <<<"$job"
      launchctl bootout "gui/$(id -u)/$label" 2>/dev/null || true
      rm -f "$HOME/Library/LaunchAgents/$label.plist"
      echo "Zeitplan entfernt: $title"
    done
    ;;
  status)
    for job in "${JOBS[@]}"; do
      IFS='|' read -r label title _ _ logfile <<<"$job"
      echo "── $title"
      if launchctl print "gui/$(id -u)/$label" >/dev/null 2>&1; then echo "Zeitplan aktiv."; else echo "Kein Zeitplan eingerichtet."; fi
      if [[ -f "$logfile" ]]; then tail -8 "$logfile"; else echo "Noch kein Lauf protokolliert."; fi
    done
    ;;
  *) echo "Aufruf: $0 install|uninstall|status" >&2; exit 1 ;;
esac
