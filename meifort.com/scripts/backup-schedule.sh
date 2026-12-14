#!/usr/bin/env bash
# Richtet die tägliche automatische Sicherung (scripts/backup-prod.sh) per launchd ein.
#
#   bash scripts/backup-schedule.sh install     täglich um 18:00 (holt verpasste Läufe nach dem Aufwachen nach)
#   bash scripts/backup-schedule.sh uninstall   entfernt den Zeitplan wieder
#   bash scripts/backup-schedule.sh status      zeigt, ob der Zeitplan aktiv ist, und das Protokoll
#
# Voraussetzung: Docker Desktop läuft (pg_dump wird von der Supabase-CLI im Container gestartet).
# Protokoll: ~/Library/Logs/meifort-backup.log
set -euo pipefail

LABEL=com.meifort.backup
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
LOGFILE="$HOME/Library/Logs/meifort-backup.log"
SCRIPT="$(cd "$(dirname "$0")" && pwd)/backup-prod.sh"

case "${1:-status}" in
  install)
    mkdir -p "$HOME/Library/LaunchAgents"
    cat > "$PLIST" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key>
  <array><string>/bin/bash</string><string>$SCRIPT</string></array>
  <key>EnvironmentVariables</key>
  <dict><key>PATH</key><string>/opt/homebrew/bin:/usr/local/bin:$HOME/.docker/bin:/usr/bin:/bin:/usr/sbin:/sbin</string></dict>
  <key>StartCalendarInterval</key>
  <dict><key>Hour</key><integer>18</integer><key>Minute</key><integer>0</integer></dict>
  <key>StandardOutPath</key><string>$LOGFILE</string>
  <key>StandardErrorPath</key><string>$LOGFILE</string>
</dict>
</plist>
EOF
    launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
    launchctl bootstrap "gui/$(id -u)" "$PLIST"
    echo "Zeitplan aktiv: täglich 18:00 → $LOGFILE"
    ;;
  uninstall)
    launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
    rm -f "$PLIST"
    echo "Zeitplan entfernt."
    ;;
  status)
    if launchctl print "gui/$(id -u)/$LABEL" >/dev/null 2>&1; then echo "Zeitplan aktiv."; else echo "Kein Zeitplan eingerichtet."; fi
    if [[ -f "$LOGFILE" ]]; then tail -15 "$LOGFILE"; else echo "Noch kein Lauf protokolliert."; fi
    ;;
  *) echo "Aufruf: $0 install|uninstall|status" >&2; exit 1 ;;
esac
