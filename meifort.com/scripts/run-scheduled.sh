#!/usr/bin/env bash
# Startet ein Skript aus dem Zeitplan (launchd, siehe backup-schedule.sh): schreibt Beginn und
# Ende ins Protokoll und zeigt bei einem Fehlschlag eine macOS-Mitteilung.
#   run-scheduled.sh "<Titel>" <Skript> [Argumente…]
TITLE=$1; shift
echo "=== $TITLE: Beginn $(date '+%Y-%m-%d %H:%M:%S') ==="
/bin/bash "$@"
rc=$?
echo "=== $TITLE: Ende $(date '+%Y-%m-%d %H:%M:%S'), Exit-Code $rc ==="
if [[ $rc != 0 ]]; then
  osascript -e "display notification \"Fehlgeschlagen (Exit-Code $rc) – siehe Protokoll in ~/Library/Logs\" with title \"meifort.com: $TITLE\" sound name \"Basso\"" 2>/dev/null || true
fi
exit $rc
