# Lokale n8n-Umgebung

n8n Community Edition (Open Source) mit PostgreSQL, läuft in Docker Desktop.

**Oberfläche:** http://localhost:5678

## Bedienung (im Ordner `n8n/`)

| Aktion | Befehl |
|---|---|
| Starten | `docker compose up -d` |
| Stoppen | `docker compose down` |
| Status | `docker compose ps` |
| Logs ansehen | `docker compose logs -f n8n` |
| n8n aktualisieren | `docker compose pull && docker compose up -d` |

Docker Desktop muss laufen. Die Container starten automatisch mit Docker Desktop.

## Dienste für den n8n Assistant / Agents

Eingerichtet in der n8n-Oberfläche (Einstellungen → n8n Assistant):

| Dienst | URL in n8n | Zugang |
|---|---|---|
| Code-Sandbox (`sandbox-api`, `sandbox-runner-1`) | `http://sandbox-api:8080` | API key = `N8N_SANDBOX_SERVICE_API_KEY` aus `.env` |
| Websuche (`searxng`) | `http://searxng:8080` | kein Key |

Keiner dieser Dienste ist von außen erreichbar. `sandbox-certs` erzeugt beim Start nur
die Zertifikate und beendet sich danach – das ist normal.

## Ordner

- `workflows/` – Workflows als JSON sichern (versionierbar mit git)
- `files/` – Austauschordner, in n8n erreichbar unter `/files` (z. B. für "Read/Write Files from Disk")
- `.env` – Datenbank-Passwort und Verschlüsselungsschlüssel. **Nicht löschen und nicht weitergeben:** ohne den Schlüssel lassen sich gespeicherte Zugangsdaten (Credentials) nicht mehr entschlüsseln.

## Workflows exportieren / importieren

```sh
# alle Workflows nach workflows/ exportieren (eine Datei pro Workflow)
docker compose exec n8n n8n export:workflow --all --separate --output=/workflows/

# alle Workflows aus workflows/ importieren
docker compose exec n8n n8n import:workflow --separate --input=/workflows/
```

## Automatische Sicherung nach GitHub

`sync-workflows.sh` exportiert alle nicht archivierten Workflows nach `workflows/`
(eine Datei pro Workflow, benannt nach dem Workflow-Namen) und committet + pusht
Änderungen automatisch. Ein launchd-Job startet das Skript alle 10 Minuten
(und beim Anmelden). Läuft n8n gerade nicht, passiert nichts.

- Job: `~/Library/LaunchAgents/com.sammlung.n8n-workflow-sync.plist`
- Log: `~/Library/Logs/n8n-workflow-sync.log`
- Sofort ausführen: `./sync-workflows.sh`
- Job stoppen: `launchctl bootout gui/$(id -u) ~/Library/LaunchAgents/com.sammlung.n8n-workflow-sync.plist`

Das Repo ist **öffentlich**. Das Skript bricht ab, wenn ein Workflow nach einem
eingetragenen API-Key/Passwort aussieht – Zugangsdaten gehören in n8n-Credentials
(die werden nicht exportiert).

## Datensicherung

Die Daten liegen in den Docker-Volumes `n8n_postgres_data` und `n8n_n8n_data`.
`docker compose down` behält sie, `docker compose down -v` **löscht sie**.
