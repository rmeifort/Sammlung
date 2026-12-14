#!/usr/bin/env bash
# Bringt den aktuellen lokalen Stand auf www.meifort.com:
#   0. Git-Stand und Prüfungen (Typprüfung Frontend/Worker, Deno-Prüfung der Edge Functions)
#   1. Datenbank-Migrationen ins Supabase-Produktivprojekt (nach Rückfrage)
#   2. geänderte Edge Functions ins Produktivprojekt (nach Rückfrage)
#   3. Frontend bauen, lokal per Rauchtest prüfen (wrangler dev + Chrome), zu Cloudflare hochladen
#   4. Rauchtest gegen www.meifort.com (nach 20 s; bei Fehlschlag ein zweiter Versuch nach 30 s)
#
# Aufruf:  npm run deploy                         (normal)
#          npm run deploy -- --dry-run            (zeigt nur, was passieren würde)
#          npm run deploy -- --all-functions      (alle Edge Functions hochladen, nicht nur geänderte)
#
# Zugangsdaten: supabase/.env.prod (DB-Passwort, nicht im Git) und die Cloudflare-Anmeldung
# von "npx wrangler login" (einmalig, bleibt gespeichert).
set -euo pipefail

cd "$(dirname "$0")/.."
ROOT=$(pwd)
DRY_RUN=false
ALL_FUNCTIONS=false
for arg in "$@"; do
  case "$arg" in
    --dry-run) DRY_RUN=true ;;
    --all-functions) ALL_FUNCTIONS=true ;;
    *) echo "Unbekannte Option: $arg" >&2; exit 1 ;;
  esac
done
# Stand der zuletzt hochgeladenen Edge Functions (Prüfsumme je Function, nicht im Git)
FUNCTIONS_STATE=supabase/.temp/deployed-functions.tsv

bold() { printf '\n\033[1m%s\033[0m\n' "$*"; }
ask() { local a; read -r -p "$1 [j/N] " a; [[ "$a" =~ ^[jJyY]$ ]]; }
die() { printf '\033[31mFehler: %s\033[0m\n' "$*" >&2; exit 1; }

[[ -f supabase/.env.prod ]] || die "supabase/.env.prod fehlt"
npx --no-install wrangler whoami 2>/dev/null | grep -q "associated with" || die "Nicht bei Cloudflare angemeldet – npx wrangler login"

set -a
# shellcheck disable=SC1091
. ./supabase/.env.prod
set +a

SITE_URL=${SITE_URL:-https://www.meifort.com}
PROJECT_REF=$(cat supabase/.temp/project-ref 2>/dev/null || echo dqyijozqhgighwbhvouz)

$DRY_RUN && bold "*** TESTLAUF – es wird nichts verändert ***"

# --- 0. Git-Stand ---------------------------------------------------------
bold "Git-Stand"
DIRTY=false
if [[ -n "$(git status --porcelain -- .)" ]]; then
  DIRTY=true
  git status --short -- .
  echo "Es gibt nicht committete Änderungen in meifort.com (siehe oben)."
  ask "Trotzdem diesen Stand veröffentlichen?" || exit 1
else
  echo "Sauber – Commit $(git rev-parse --short HEAD)"
fi

# --- Prüfungen -----------------------------------------------------------
bold "Prüfungen"
npm run --silent typecheck >/dev/null || die "Typprüfung fehlgeschlagen – npm run typecheck"
echo "Typprüfung Frontend, Vite-Konfiguration, Worker: OK"
if command -v deno >/dev/null; then
  deno check --quiet --no-lock --node-modules-dir=none supabase/functions/*/index.ts || die "Deno-Prüfung der Edge Functions fehlgeschlagen"
  echo "Deno-Prüfung Edge Functions: OK"
else
  echo "Deno nicht installiert – Edge Functions ungeprüft (brew install deno)"
fi

# --- 1. Migrationen -------------------------------------------------------
bold "1/3  Datenbank-Migrationen (Projekt $PROJECT_REF)"
PENDING=$(supabase db push --linked --dry-run --yes 2>&1 | grep -E '^ • ' || true)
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
# Prüfsumme: Dateien der Function + gemeinsamer Code (_shared) + ihr Abschnitt in config.toml
fn_hash() {
  {
    find "supabase/functions/$1" supabase/functions/_shared -type f -print0 | sort -z | xargs -0 shasum
    awk -v s="[functions.$1]" '$0==s{p=1;print;next} /^\[/{p=0} p' supabase/config.toml
  } | shasum | cut -c1-16
}
FUNCS=$(find supabase/functions -mindepth 1 -maxdepth 1 -type d ! -name '_*' -exec basename {} \; | sort)
CHANGED=()
for fn in $FUNCS; do
  h=$(fn_hash "$fn")
  old=$(awk -F'\t' -v f="$fn" '$1==f{print $2}' "$FUNCTIONS_STATE" 2>/dev/null || true)
  if $ALL_FUNCTIONS || [[ "$h" != "$old" ]]; then CHANGED+=("$fn"); fi
done
if [[ ${#CHANGED[@]} -eq 0 ]]; then
  echo "Keine Änderungen seit dem letzten Hochladen ($(echo $FUNCS | wc -w | tr -d ' ') Functions)."
else
  echo "Geändert bzw. noch nie mit diesem Skript hochgeladen: ${CHANGED[*]}"
  if $DRY_RUN; then echo "(Testlauf: nicht deployt)"
  elif ask "Diese Edge Functions ins Produktivprojekt deployen?"; then
    supabase functions deploy "${CHANGED[@]}" --project-ref "$PROJECT_REF" --yes 2>&1 | grep -v PostHog
    mkdir -p "$(dirname "$FUNCTIONS_STATE")"
    for fn in $FUNCS; do
      if printf '%s\n' "${CHANGED[@]}" | grep -qx "$fn"; then
        printf '%s\t%s\n' "$fn" "$(fn_hash "$fn")"
      else
        awk -F'\t' -v f="$fn" '$1==f' "$FUNCTIONS_STATE" 2>/dev/null || true
      fi
    done >"$FUNCTIONS_STATE.new"
    mv "$FUNCTIONS_STATE.new" "$FUNCTIONS_STATE"
  else
    echo "Übersprungen."
  fi
fi

# --- 3. Frontend ----------------------------------------------------------
bold "3/3  Frontend bauen, lokal prüfen und zu Cloudflare hochladen (Worker 'meifort')"
npm run build:prod >/dev/null
echo "Build fertig: $(du -sh dist-prod | cut -f1)"

echo "Rauchtest des Builds lokal (wrangler dev, Port 8799) …"
WD_LOG=$(mktemp)
npx --no-install wrangler dev --port 8799 --ip 127.0.0.1 --local-protocol https >"$WD_LOG" 2>&1 &
WD_PID=$!
trap 'kill $WD_PID 2>/dev/null || true' EXIT
for _ in $(seq 1 60); do curl -sk -o /dev/null https://127.0.0.1:8799/ && break; sleep 1; done
if ! node scripts/smoke-test.mjs https://127.0.0.1:8799 --local; then
  kill $WD_PID 2>/dev/null || true
  die "Rauchtest des lokalen Builds fehlgeschlagen – nichts hochgeladen"
fi
kill $WD_PID 2>/dev/null || true

if $DRY_RUN; then
  echo "(Testlauf: nicht hochgeladen)"
  bold "Testlauf beendet."
  exit 0
fi

MSG="$(git rev-parse --short HEAD) $(git log -1 --format=%s)"
$DIRTY && MSG="$MSG (+ lokale Änderungen)"
WRANGLER_HIDE_BANNER=true npx --no-install wrangler deploy --message "${MSG:0:100}"

bold "Rauchtest gegen $SITE_URL"
# Cloudflare verteilt die neue Version erst nach einigen Sekunden überall; bis dahin kommen
# alte HTML-Seiten mit neuen Dateinamen zusammen (404 auf /assets/…). Daher erst warten und
# einen Fehlschlag nach weiteren 30 Sekunden noch einmal prüfen.
sleep 20
if ! node scripts/smoke-test.mjs "$SITE_URL"; then
  echo "Rauchtest fehlgeschlagen – vermutlich verteilt Cloudflare noch. Zweiter Versuch in 30 Sekunden …"
  sleep 30
  node scripts/smoke-test.mjs "$SITE_URL" || die "Rauchtest der Produktivseite auch im zweiten Versuch fehlgeschlagen – bitte prüfen (ggf. vorherige Version: npx wrangler rollback)"
fi
bold "Fertig."
