# Haus-Monitoring mit Grafana

Grafana-Dashboards für die sonnenBatterie (Solar & Batterie, angelehnt an mysonnen.de) und die Homebridge (Raumtemperaturen, Sicherheit, Raumklima, Geräte & System).

```
sonnenBatterie 192.168.178.118 ─┐
                                ├─> collector (:9105/metrics) ─> VictoriaMetrics (Historie, 10 Jahre) ─> Grafana :3000
Homebridge UI 192.168.178.156 ──┘
```

## Betrieb (seit 19.12.2026 auf dem Homebridge-Pi)

Der Stack läuft dauerhaft auf dem Raspberry Pi 4 (192.168.178.156, Raspbian 11, 32-Bit) **ohne Docker** als systemd-Dienste. Installiert wird er mit `pi/install.sh`; das Skript ist mehrfach ausführbar.

| Dienst | Aufgabe | Adresse (nur lokal) |
|---|---|---|
| `victoriametrics` | Historie auf dem USB-Stick `/mnt/hausdaten` (ext4, Label `hausdaten`) | 127.0.0.1:8428 |
| `haus-collector` | sonnen + Homebridge → Metriken (Node 22 des Pi) | 127.0.0.1:9105 |
| `grafana-server` | Grafana (apt.grafana.com) | 127.0.0.1:3001 |
| `go2rtc` | Kamerastreams | 127.0.0.1:1984 |
| nginx (Site `haus-monitoring`) | Eingang Port 3000: `/` Grafana, `/go2rtc/` Kameras | :3000 |
| `cloudflared-haus` | Tunnel für grafana.meifort.com | – |

Zugangsdaten liegen auf dem Pi in `/etc/haus-monitoring/*.env` (nur für root bzw. hausmon lesbar). Im WLAN: http://192.168.178.156:3000. SSH: `ssh homebridge-pi`.

**Schutz vor vollem Stick:** Die Aufbewahrung beträgt 10 Jahre (`-retentionPeriod=10y`); ältere Daten löscht VictoriaMetrics automatisch. Unter 5 GB freiem Platz nimmt es keine neuen Daten mehr an (`-storage.minFreeDiskSpaceBytes`). Füllstand, Zuwachs pro Tag und Restlaufzeit zeigt „Geräte & System“ → „Datenspeicher“. Erwartet werden etwa 1 GB pro Jahr.

**Schonung des Sticks:** `noatime,commit=60`; VictoriaMetrics schreibt neue Daten im Minutentakt (`-inmemoryDataFlushInterval=1m`). Bei Stromausfall kann bis zu eine Minute Messwerte verloren gehen.

**Stick ab- oder umgesteckt:** Der Timer `haus-storage-watchdog.timer` prüft jede Minute, ob der Stick eingehängt und lesbar ist. Fehlt er, wartet der Watchdog. Taucht er wieder auf, führt er `fsck`, `mount` und einen Neustart von VictoriaMetrics aus. Läuft VictoriaMetrics nicht, startet er es neu. Protokoll: `journalctl -t haus-storage-watchdog`. Den Stick trotzdem nicht im laufenden Betrieb abziehen: die Messwerte der Lücke fehlen in der Historie.

**Live-Updates:** nginx gibt den Host mit Port weiter (`$http_host`), und `GF_LIVE_ALLOWED_ORIGINS` erlaubt die IP, `homebridge.local` und grafana.meifort.com. Fehlt das, lehnt Grafana die WebSocket-Verbindung ab, und der Refresh dreht sich endlos.

Der Docker-Stack unten bleibt für die Entwicklung auf dem Mac. Er ist angehalten und sollte nicht gleichzeitig mit dem Pi laufen (Tunnel, doppelte Abfragen).

## Start (Entwicklung mit Docker)

```bash
cp .env.example .env        # Passwörter und Homebridge-Zugang eintragen
docker compose up -d --build
open http://localhost:3000  # Benutzer admin, Passwort aus .env
```

## Zugriff

| Wo | Adresse | Anmeldung |
|---|---|---|
| Zuhause (WLAN) | `http://<Rechner>:3000` | Grafana-Login |
| Unterwegs | https://grafana.meifort.com | Cloudflare Access (Einmal-PIN per E-Mail, nur freigegebene Adressen), dann Grafana-Login |
| Wand-Tablet | `http://<Rechner>:3000/d/haus-tablet?kiosk` | Benutzer `tablet` (nur Lesen), Passwort `TABLET_PASSWORD` in `.env` |

Der Dienst `web` (nginx) ist der gemeinsame Eingang: Grafana unter `/`, Kamerastreams (go2rtc) unter `/go2rtc/`. Der Tunnel-Connector `cloudflared` läuft im Stack mit (Profil `remote`, Token `CLOUDFLARE_TUNNEL_TOKEN`). Cloudflare: Tunnel `haus-monitoring`, Access-App „Grafana Haus“.

## Kameras

go2rtc holt die EZVIZ-Kameras lokal per RTSP (`go2rtc/go2rtc.yaml`). Dafür in `.env` je Kamera `EZVIZ_CODE_*` eintragen (6-stelliger Bestätigungscode vom Aufkleber bzw. aus der EZVIZ-App) und ggf. `EZVIZ_IP_*` korrigieren, danach `docker compose restart go2rtc`. Test: `http://<Rechner>:3000/go2rtc/`. Im Dashboard „Sicherheit“ liegen die Bilder im zugeklappten Bereich „Live-Kameras“ und werden nur beim Aufklappen gestreamt. Blink und Netatmo Presence haben keinen lokalen Stream.

## Dashboards (Ordner „Haus“)

| Dashboard | Inhalt |
|---|---|
| Solar & Batterie | Energiefluss live wie mysonnen, Ladestand, kWh heute/Monat/Jahr, Autarkie, Eigenverbrauch, Verlauf, Tagesbilanz, Netzfrequenz |
| Raumtemperaturen | alle Temperatursensoren und Thermostate, Soll/Ist, Heizbetrieb, Tagesmittel, Min/Max, Luftfeuchte |
| Sicherheit | Rauch/CO/Wasser, offene Fenster und Türen, Bewegung (Kameras und Melder), Schlösser, Alarmanlage, Akkus der Sicherheitsgeräte |
| Raumklima & Luftqualität | CO₂ mit Lüftungsampel, Luftqualität, Feinstaub, Rollläden/Velux, Fenster offen bei laufender Heizung, Außentemperatur |
| Wand-Tablet | Energiefluss, Tageswerte, Raumtemperaturen, Sicherheitsstatus, CO₂, Außentemperatur (für iPad im Querformat) |
| Geräte & System | Homebridge- und Child-Bridge-Status, Host-CPU/RAM/Temperatur, Batteriestände aller Geräte, Lampen und Steckdosen |
| Kosten & Ersparnis | Stromkosten, Einspeiseerlös, Ersparnis durch PV/Akku und vermiedenes CO₂ für heute, den Monat und das Jahr; Euro pro Tag. Preise oben im Dashboard änderbar |
| Energie-Analyse | Solarüberschuss jetzt mit Empfehlung für Großverbraucher, Grundlast und deren Jahreskosten, Vergleich heute/gestern/vor 7 Tagen, Akku-Zyklen und Wirkungsgrad, Heizstunden je Raum gegen Außentemperatur, größte Verbraucher an den Steckdosen |
| Alles ok? | Ampelseite mit einer Zahl für Kritisches und einer für Hinweise; darunter Sicherheit, Energie/Technik, Klima und Listen der offenen Fenster, eingeschalteten Lampen und schwachen Akkus |

Die Dashboards werden aus `tools/build_dashboards.py` erzeugt: Skript ändern, `python3 tools/build_dashboards.py` ausführen, Grafana lädt sie nach ca. 10 s neu.

## Homebridge-Zugang

Der Collector meldet sich an der Homebridge-UI an (`HOMEBRIDGE_USER`, `HOMEBRIDGE_PASSWORD`). Empfohlen wird ein eigener Benutzer ohne Adminrechte (Homebridge UI > Benutzer > Hinzufügen). Status: `docker compose exec collector wget -qO- localhost:9105/health`.

HomeKit-Räume kennt Homebridge nicht. Die Dashboards verwenden deshalb die Gerätenamen. Eine optionale Zuordnung zu Räumen steht in `config/rooms.json`.

## sonnenBatterie

`/api/v2/status` ist ohne Token lesbar und liefert alle Live-Werte. Mit einem Token (sonnen-Dashboard unter http://192.168.178.118 > Software-Integration > JSON API) liest der Collector zusätzlich `/api/v2/powermeter` (Zählerstände, Phasen) und `/api/v2/battery` (Zyklen, Kapazität). Token in `SONNEN_TOKEN` eintragen.

## Was der Collector aufbereitet

- **Räume:** aus den Gerätenamen abgeleitet („Heizkörperthermostat Bad“ → Bad). Je Raum gibt es eine Temperatur und Luftfeuchte aus dem besten Sensor: Netatmo > Wandthermostat > Heizkörperthermostat.
- **Anzeigenamen:** Netatmo-Präfixe werden gekürzt, generische Kanäle („switch 1“) bekommen den Gerätenamen davor.
- **Einheiten:** Manche Tuya-Steckdosen melden Spannung und Leistung in Zehntel, Netatmo den Luftdruck in Zehntel-hPa. Das wird umgerechnet.
- **sonnen mit Token:** Zählerstände (`sonnen_meter`), Akku-Details (`sonnen_battery_info`), Komponentenstatus und Fehlerbits aus `latestdata`. Die Zählerstände ändern sich nur grob, deshalb werden kWh aus der Leistung berechnet.

## Hinweise

- Tageswerte (kWh) werden aus der Leistung integriert. Läuft der Rechner nicht, fehlt die Zeit in der Historie. Für den Dauerbetrieb läuft der Stack am besten auf einem immer eingeschalteten Gerät (z. B. dem Homebridge-Rechner, falls Docker dort möglich ist).
- Die Balken „kWh pro Tag“ nutzen UTC-Tagesgrenzen (1 h Versatz).
- `.env` enthält Passwörter und wird nicht eingecheckt.

## Wissensbasis für KI-Agenten

- Auf dem Pi liegt dieses Wissen als `/opt/haus-monitoring/AGENTS.md` (gespiegelt als
  `/opt/haus-monitoring/.github/copilot-instructions.md` für GitHub Copilot). Bei Architektur- oder
  Pfadänderungen dieses README und beide Pi-Dateien synchron halten.
- SSH vom Windows-PC: `ssh -i ~/.ssh/id_ed25519_mbp pi@192.168.178.156` — der Schlüssel hat einen
  unüblichen Namen, `-i` ist zwingend; der Alias `homebridge-pi` existiert nur in der Mac-Konfiguration.
- Grafana-Weblogin (admin) liegt im Browser-Tresor von Hermes; Passwörter und Tokens nicht in den Chat
  kopieren. Für API-Automatisierung lieber ein Service-Account-Token in einer gitignoreten Datei
  (`grafana/.pi-token`) ablegen.
- VictoriaMetrics lauscht nur auf 127.0.0.1:8428 — PromQL-Tests per curl auf dem Pi ausführen, nicht vom PC.
- Änderungs-Workflow (verifiziert): `tools/build_dashboards.py` ändern (Source of Truth) →
  `python tools/build_dashboards.py` → Projekt zum Pi kopieren (`scp -r` nach `/tmp/haus-monitoring`) →
  `sudo bash pi/install.sh` (mehrfach ausführbar) oder gezielter `rsync` von nur `dashboards/`.
  Grafana lädt in ~10 s neu. Die JSON-Dateien auf dem Pi sind Deploy-Artefakte.

## Offene Optimierungspunkte (Stand 2026-12-19)

1. `$__range`-Panels mit „Monat/Jahr“-Titel (07-kosten, 01-solar) zeigen den Wert des *eingestellten*
   Zeitfensters (Default: heute) statt fester Monate/Jahre → durch feste Intervalle ersetzen.
2. Doppelte Query: „Solarüberschuss jetzt“ = „Empfehlung“ (08-analyse).
3. Alerting: noch keine provisionierten Regeln; Kandidaten: Rauch/CO, `sonnen_status_flags_active`,
   Akkus < 20 %, Collector-/Bridge-Ausfall.
