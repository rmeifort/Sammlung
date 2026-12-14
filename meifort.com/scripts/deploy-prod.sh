#!/usr/bin/env bash
# Bringt den aktuellen lokalen Stand auf www.meifort.com:
#   1. Datenbank-Migrationen ins Supabase-Produktivprojekt (nach Rückfrage)
#   2. Edge Functions ins Produktivprojekt (nach Rückfrage)
#   3. Frontend bauen (npm run build:prod) und zu Cloudflare hochladen
#
# Aufruf:  npm run deploy            (normal)
#          npm run deploy -- --dry-run   (zeigt nur, was passieren würde)
#
# Zugangsdaten: supabase/.env.prod (DB-Passwort, nicht im Git) und die Cloudflare-Anmeldung
# von "npx wrangler login" (einmalig, bleibt gespeichert).
set -euo pipefail

cd "$(dirname "$0")/.."
ROOT=$(pwd)
DRY_RUN=false
[[ "${1:-}" == "--dry-run" ]] && DRY_RUN=true

bold() { printf '\n\033[1m%s\033[0m\n' "$*"; }
ask() { local a; read -r -p "$1 [j/N] " a; [[ "$a" =~ ^[jJyY]$ ]]; }
die() { printf '\033[31mFehler: %s\033[0m\n' "$*" >&2; exit 1; }

[[ -f supabase/.env.prod ]] || die "supabase/.env.prod fehlt"
npx --no-install wrangler whoami 2>/dev/null | grep -q "associated with" || die "Nicht bei Cloudflare angemeldet – npx wrangler login"

set -a
# shellcheck disable=SC1091
. ./supabase/.env.prod
set +a

SITE_URL=${SITE_URL:-https://meifort.supabase-react-template.workers.dev}  # nach DNS-Umzug: https://www.meifort.com
PROJECT_REF=$(cat supabase/.temp/project-ref 2>/dev/null || echo dqyijozqhgighwbhvouz)

$DRY_RUN && bold "*** TESTLAUF – es wird nichts verändert ***"

# --- 0. Git-Stand ---------------------------------------------------------
bold "0/3  Git-Stand prüfen"
DIRTY=false
if [[ -n "$(git status --porcelain -- .)" ]]; then
  DIRTY=true
  git status --short -- .
  echo "Es gibt nicht committete Änderungen in meifort.com (siehe oben)."
  ask "Trotzdem diesen Stand veröffentlichen?" || exit 1
else
  echo "Sauber – Commit $(git rev-parse --short HEAD)"
fi

# --- 1. Migrationen -------------------------------------------------------
bold "1/3  Datenbank-Migrationen (Projekt $PROJECT_REF)"
PENDING=$(supabase db push --linked --dry-run --yes 2>/dev/null | grep -E '^ • ' || true)
if [[ -z "$PENDING" ]]; then
  echo "Datenbank ist aktuell."
else
  echo "Ausstehend:"; echo "$PENDING"
  if $DRY_RUN; then echo "(Testlauf: nicht angewendet)"
  elif ask "Diese Migrationen jetzt auf der Produktiv-Datenbank anwenden?"; then
    supabase db push --linked --yes 2>&1 | grep -v PostHog
  else
    echo "Übersprungen."
  fi
fi

# --- 2. Edge Functions ----------------------------------------------------
bold "2/3  Edge Functions"
FUNCS=$(find supabase/functions -mindepth 1 -maxdepth 1 -type d ! -name '_*' -exec basename {} \; | sort | tr '\n' ' ')
echo "Vorhanden: $FUNCS"
if $DRY_RUN; then echo "(Testlauf: nicht deployt)"
elif ask "Alle Edge Functions ins Produktivprojekt deployen?"; then
  supabase functions deploy --project-ref "$PROJECT_REF" --yes 2>&1 | grep -v PostHog
else
  echo "Übersprungen."
fi

# --- 3. Frontend ----------------------------------------------------------
bold "3/3  Frontend bauen und zu Cloudflare hochladen (Worker 'meifort', siehe wrangler.jsonc)"
npm run build:prod >/dev/null
echo "Build fertig: $(du -sh dist-prod | cut -f1)"

if $DRY_RUN; then
  echo "(Testlauf: nicht hochgeladen)"
  bold "Testlauf beendet."
  exit 0
fi

MSG="$(git rev-parse --short HEAD) $(git log -1 --format=%s)"
$DIRTY && MSG="$MSG (+ lokale Änderungen)"
WRANGLER_HIDE_BANNER=true npx --no-install wrangler deploy --message "${MSG:0:100}"

bold "Fertig. Prüfe: $SITE_URL"
sleep 3
curl -s -o /dev/null -w "Startseite: HTTP %{http_code}\n" "$SITE_URL/" || true
curl -s -o /dev/null -w "Unterseite /anmelden: HTTP %{http_code}\n" "$SITE_URL/anmelden" || true
