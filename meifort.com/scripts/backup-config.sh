#!/usr/bin/env bash
# Sichert alles, was nicht in der Datenbank- und Dateisicherung steckt, in einen Ordner:
#   zugangsdaten/   supabase/.env.prod und supabase/functions/.env (Passwörter, Schlüssel)
#   quellcode/      komplettes Git-Repository als Bundle (alle Branches, ganze Historie)
#   word-vorlage/   Inhalt von private/ (Lebenslauf als Word und PDF)
#   cloudflare/     DNS-Zone (BIND), Zone, wichtige Zoneneinstellungen, Worker, Access, Tunnel, Benachrichtigungen
#   supabase/       config.toml, Abweichungen der Produktion davon, Secret-Namen, Edge Functions, Projekt
#
# Aufruf:  bash scripts/backup-config.sh <Zielordner>
# Wird von scripts/backup-prod.sh bei jeder Sicherung aufgerufen. Einzelne fehlgeschlagene Teile
# brechen nicht ab, sondern werden in <Zielordner>/FEHLER.txt notiert; Exit-Code 3, wenn etwas fehlt.
#
# Wiederherstellen:
#   Quellcode:  git clone quellcode/sammlung.bundle Sammlung   (danach: git remote set-url origin <GitHub-URL>)
#   DNS:        Cloudflare-Dashboard → DNS → Records → Import (cloudflare/dns-zone.txt)
#   übrige Einstellungen: JSON-Dateien als Nachschlagewerk beim Neuanlegen
set -uo pipefail

cd "$(dirname "$0")/.."
OUT="${1:?Zielordner angeben}"
# Cloudflare-Kennungen stehen in supabase/.env.prod (nicht im Git): MEIFORT_CF_ACCOUNT_ID, MEIFORT_CF_ZONE_ID
if [[ -f supabase/.env.prod ]]; then
  # shellcheck disable=SC1091
  . ./supabase/.env.prod
fi
ZONE_ID="${MEIFORT_CF_ZONE_ID:-}"
export CLOUDFLARE_ACCOUNT_ID="${MEIFORT_CF_ACCOUNT_ID:-}"
WORKER=meifort

mkdir -p "$OUT"/{zugangsdaten,quellcode,word-vorlage,cloudflare,supabase}
chmod 700 "$OUT/zugangsdaten"
FAILED=0
note() { echo "  ✗ $*"; echo "$*" >>"$OUT/FEHLER.txt"; FAILED=$((FAILED + 1)); }
# save <Datei> <Befehl…>: Ausgabe des Befehls in Datei schreiben; leere Ausgabe oder Fehler notieren
save() {
  local file=$1; shift
  if "$@" >"$file" 2>"$file.err" && [[ -s "$file" ]]; then
    rm -f "$file.err"; echo "  ✓ ${file#"$OUT"/}"
  else
    note "${file#"$OUT"/}: $(grep -v '^WARN' "$file.err" | head -c 200 | tr '\n' ' ')"
    rm -f "$file" "$file.err"
  fi
}

echo "Zugangsdaten"
for pair in "supabase/.env.prod:supabase.env.prod" "supabase/functions/.env:supabase-functions.env"; do
  src=${pair%%:*}; dst=${pair#*:}
  if [[ -f "$src" ]]; then install -m 600 "$src" "$OUT/zugangsdaten/$dst" && echo "  ✓ zugangsdaten/$dst"
  else note "zugangsdaten: $src fehlt"; fi
done

echo "Quellcode"
save "$OUT/quellcode/sammlung.bundle" git bundle create - --all
git log -1 --format='%H %ci %s' >"$OUT/quellcode/stand.txt" 2>/dev/null
git status --short >>"$OUT/quellcode/stand.txt" 2>/dev/null

echo "Word-Vorlage"
if compgen -G "private/*" >/dev/null; then cp -p private/* "$OUT/word-vorlage/" && echo "  ✓ word-vorlage/ ($(ls private | wc -l | tr -d ' ') Dateien)"
else note "word-vorlage: Ordner private/ ist leer oder fehlt"; fi

echo "Cloudflare"
if [[ -z "$ZONE_ID" || -z "$CLOUDFLARE_ACCOUNT_ID" ]]; then
  note "cloudflare: MEIFORT_CF_ACCOUNT_ID/MEIFORT_CF_ZONE_ID fehlen in supabase/.env.prod"
elif command -v cf >/dev/null; then
  save "$OUT/cloudflare/dns-zone.txt" cf dns records export -z "$ZONE_ID"
  save "$OUT/cloudflare/dns-records.json" cf dns records list -z "$ZONE_ID"
  save "$OUT/cloudflare/zone.json" cf zones get -z "$ZONE_ID"
  for s in ssl min_tls_version always_use_https automatic_https_rewrites tls_1_3 http3 security_level browser_check email_obfuscation; do
    save "$OUT/cloudflare/zoneneinstellung-$s.json" cf zones settings get "$s" -z "$ZONE_ID"
  done
  save "$OUT/cloudflare/worker-$WORKER.json" cf workers get "$WORKER"
  save "$OUT/cloudflare/access-anwendungen.json" cf zero-trust access applications list
  cf zero-trust access policies list >"$OUT/cloudflare/access-richtlinien.json" 2>/dev/null || note "cloudflare/access-richtlinien.json"
  save "$OUT/cloudflare/tunnel.json" cf tunnels list
  for id in $(python3 -c "import json,sys; print(' '.join(t['id'] for t in json.load(open(sys.argv[1])) if not t.get('deleted_at')))" "$OUT/cloudflare/tunnel.json" 2>/dev/null); do
    save "$OUT/cloudflare/tunnel-$id-konfiguration.json" cf tunnels config get "$id"
  done
  save "$OUT/cloudflare/benachrichtigungen.json" cf alerting policies list
else
  note "cloudflare: cf-Kommandozeile nicht gefunden (npm install --global cf)"
fi

echo "Supabase"
cp supabase/config.toml "$OUT/supabase/config.toml" && echo "  ✓ supabase/config.toml"
save "$OUT/supabase/abweichungen-produktion.txt" supabase config diff
save "$OUT/supabase/secrets-namen.json" supabase secrets list -o json
save "$OUT/supabase/edge-functions.json" supabase functions list -o json
save "$OUT/supabase/projekt.json" supabase projects list -o json
save "$OUT/supabase/postgres-einstellungen.json" supabase postgres-config get --experimental -o json

if ((FAILED > 0)); then
  echo "Konfiguration: $FAILED Teil(e) fehlgeschlagen – siehe $OUT/FEHLER.txt"
  exit 3
fi
echo "Konfiguration vollständig gesichert."
