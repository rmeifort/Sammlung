#!/bin/bash
# meifort.com – lokaler Betrieb auf Webserver (nginx) + lokalem Supabase-Backend
#
#   ./start.sh          Backend starten, Website bauen, Webserver auf :8080 starten
#   ./start.sh dev      Backend starten, Vite-Entwicklungsserver auf :5173 (Hot Reload)
#   ./start.sh stop     Webserver und Backend stoppen (Daten bleiben erhalten)
set -e
cd "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

SUPABASE="npx --no-install supabase"

case "${1:-web}" in
  stop)
    docker compose -f docker/docker-compose.yml down || true
    $SUPABASE stop
    exit 0
    ;;
esac

command -v docker >/dev/null || { echo "❌ Docker fehlt (Docker Desktop starten/installieren)"; exit 1; }
[ -d node_modules ] || npm install
[ -f supabase/functions/.env ] || cp supabase/functions/.env.example supabase/functions/.env

echo "🗄  Supabase-Backend starten (DB, Auth, Storage, Edge Functions, Mailpit)…"
$SUPABASE start >/dev/null
$SUPABASE migration up --local

if [ "${1:-web}" = "dev" ]; then
  exec npm run dev
fi

echo "🔨 Website bauen…"
npm run build >/dev/null

echo "🌐 Webserver starten…"
docker compose -f docker/docker-compose.yml up -d

cat <<EOF

✅ meifort.com läuft lokal
   Website           http://localhost:8080
   Supabase Studio   http://127.0.0.1:54323
   Mailpit (E-Mails) http://127.0.0.1:54324

   Stoppen: ./start.sh stop
EOF
