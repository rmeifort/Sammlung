#!/bin/zsh
# Doppelklick im Finder: öffnet MP3 Export im Browser.
# Läuft die App bereits (z. B. als Hintergrunddienst), wird nur der Browser geöffnet.
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
PORT="${PORT:-3456}"
if lsof -ti "tcp:$PORT" -sTCP:LISTEN >/dev/null 2>&1; then
  open "http://localhost:$PORT"
  exit 0
fi
(sleep 1 && open "http://localhost:$PORT") &
node server.js
