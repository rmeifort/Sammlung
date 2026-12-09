#!/bin/zsh
# Installiert MP3 Export als macOS-Hintergrunddienst (launchd):
# startet automatisch beim Anmelden und wird bei Absturz neu gestartet.
set -euo pipefail

LABEL="local.mp3export"
APP_DIR="$(cd "$(dirname "$0")/.." && pwd)"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
LOG="$HOME/Library/Logs/MP3 Export.log"
NODE="$(command -v node || true)"
PORT="${PORT:-3456}"

if [[ -z "$NODE" ]]; then
  echo "node wurde nicht gefunden (brew install node)." >&2
  exit 1
fi

# Läuft schon ein anderer Server auf dem Port (z. B. per start.command)? Dann zuerst beenden.
if lsof -ti "tcp:$PORT" -sTCP:LISTEN >/dev/null 2>&1 && ! launchctl print "gui/$(id -u)/$LABEL" >/dev/null 2>&1; then
  echo "Auf Port $PORT läuft bereits ein Server. Bitte zuerst beenden (Ctrl+C im Terminal)." >&2
  exit 1
fi

xml_escape() { sed -e 's/&/\&amp;/g' -e 's/</\&lt;/g' -e 's/>/\&gt;/g' <<<"$1"; }

mkdir -p "$HOME/Library/LaunchAgents" "$HOME/Library/Logs"
cat >"$PLIST" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key>
  <array>
    <string>$(xml_escape "$NODE")</string>
    <string>$(xml_escape "$APP_DIR/server.js")</string>
  </array>
  <key>WorkingDirectory</key><string>$(xml_escape "$APP_DIR")</string>
  <key>EnvironmentVariables</key>
  <dict>
    <key>PATH</key><string>/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin</string>
    <key>PORT</key><string>$PORT</string>
    <key>MP3_EXPORT_SERVICE</key><string>1</string>
    <key>LANG</key><string>de_DE.UTF-8</string>
  </dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>ThrottleInterval</key><integer>10</integer>
  <key>ProcessType</key><string>Background</string>
  <key>StandardOutPath</key><string>$(xml_escape "$LOG")</string>
  <key>StandardErrorPath</key><string>$(xml_escape "$LOG")</string>
</dict>
</plist>
EOF

launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
launchctl bootstrap "gui/$(id -u)" "$PLIST"
launchctl enable "gui/$(id -u)/$LABEL"

echo "MP3 Export läuft jetzt als Hintergrunddienst: http://localhost:$PORT"
echo "Log: $LOG"
echo "Hinweis: Beim ersten Start fragt macOS evtl., ob „node“ auf „Musik“ bzw. OneDrive zugreifen darf – bitte erlauben."
