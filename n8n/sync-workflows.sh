#!/bin/bash
# Exportiert alle (nicht archivierten) n8n-Workflows als JSON nach n8n/workflows/
# und committet + pusht Änderungen automatisch nach GitHub.
# Läuft regelmäßig per launchd (siehe README.md), kann aber auch von Hand gestartet werden.
set -euo pipefail

export PATH="/usr/local/bin:/opt/homebrew/bin:$HOME/.docker/bin:/usr/bin:/bin:/usr/sbin:/sbin"

REPO="$(cd "$(dirname "$0")/.." && pwd)"
TARGET="$REPO/n8n/workflows"
CONTAINER="n8n-n8n-1"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

log() { echo "$(date '+%Y-%m-%d %H:%M:%S') $*"; }

# n8n läuft nicht (z. B. Docker Desktop aus) -> still beenden
if ! docker inspect -f '{{.State.Running}}' "$CONTAINER" 2>/dev/null | grep -q true; then
  log "n8n-Container läuft nicht – übersprungen."
  exit 0
fi

docker exec "$CONTAINER" sh -c 'rm -rf /tmp/wfexp && n8n export:workflow --backup --output=/tmp/wfexp/' >/dev/null
docker cp "$CONTAINER:/tmp/wfexp/." "$TMP/raw/" >/dev/null 2>&1 || mkdir -p "$TMP/raw"

# Dateinamen aus dem Workflow-Namen bilden, archivierte Workflows auslassen
mkdir -p "$TMP/out"
for f in "$TMP"/raw/*.json; do
  [ -e "$f" ] || continue
  [ "$(jq -r '.isArchived // false' "$f")" = "true" ] && continue
  name="$(jq -r '.name' "$f")"
  slug="$(printf '%s' "$name" | iconv -f UTF-8 -t ASCII//TRANSLIT 2>/dev/null \
          | tr '[:upper:]' '[:lower:]' | sed -E 's/[^a-z0-9]+/-/g; s/^-+|-+$//g')"
  [ -n "$slug" ] || slug="$(jq -r '.id' "$f")"
  out="$TMP/out/$slug.json"
  [ -e "$out" ] && out="$TMP/out/$slug-$(jq -r '.id' "$f").json"   # gleicher Name zweimal
  cp "$f" "$out"
done

# Sicherheitsnetz: Repo ist öffentlich -> nichts pushen, was nach Zugangsdaten aussieht
if grep -lEi '"(api[_-]?key|apikey|access[_-]?token|secret|password|authorization)"[[:space:]]*:[[:space:]]*"[^"={][^"]{6,}"|[?&](api[_-]?key|appid|token)=[A-Za-z0-9]{8,}' "$TMP"/out/*.json 2>/dev/null; then
  log "ABBRUCH: Mögliche Zugangsdaten in den oben genannten Workflows gefunden. Bitte in n8n-Credentials auslagern."
  exit 1
fi

# n8n/workflows spiegeln (gelöschte Workflows verschwinden auch im Repo)
mkdir -p "$TARGET"
rsync -a --delete --include='*.json' --exclude='*' "$TMP/out/" "$TARGET/"

cd "$REPO"
git add -A -- n8n/workflows
if git diff --cached --quiet -- n8n/workflows; then
  log "Keine Änderungen."
  exit 0
fi

changed="$(git diff --cached --name-only -- n8n/workflows | xargs -n1 basename | paste -sd, - | sed 's/,/, /g')"
git commit -q -m "n8n-Workflows aktualisiert: $changed" -- n8n/workflows
git push -q origin HEAD
log "Gepusht: $changed"
