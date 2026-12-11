#!/bin/bash

# meifort.com Website - Lokaler Start
# Diese Skript startet die Website lokal ohne Docker

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

echo "🚀 meifort.com Website - Lokaler Start"
echo "=================================="
echo ""

# Prüfen ob Python installiert ist
if ! command -v python3 &> /dev/null; then
    echo "❌ Python 3 ist nicht installiert"
    exit 1
fi

echo "✓ Python 3 gefunden: $(python3 --version)"

# Backend-Abhängigkeiten installieren
echo ""
echo "📦 Backend-Abhängigkeiten installieren..."
cd backend
if ! pip3 install -q -r requirements.txt 2>/dev/null; then
    echo "❌ Fehler beim Installieren der Backend-Abhängigkeiten"
    exit 1
fi
echo "✓ Backend-Abhängigkeiten installiert"

# Datenverzeichnis erstellen
echo ""
echo "📁 Datenverzeichnis erstellen..."
mkdir -p ../data/uploads
echo "✓ Datenverzeichnis erstellt"

# Backend im Hintergrund starten
echo ""
echo "🔧 Backend starten auf http://localhost:8001..."
cd backend
python3 app.py &
BACKEND_PID=$!
cd ..

# Warten bis Backend ready ist
sleep 2

echo ""
echo "=================================="
echo "✅ Website ist bereit!"
echo ""
echo "📱 Website: http://localhost:8001"
echo ""
echo "Drücke STRG+C zum Stoppen"
echo "=================================="
echo ""

# Auf Signale warten
trap "kill $BACKEND_PID $FRONTEND_PID 2>/dev/null; exit" INT TERM

# Warten
wait
