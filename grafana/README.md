# Haus-Monitoring mit Grafana

Grafana-Dashboards für die sonnenBatterie (Solar & Batterie, angelehnt an mysonnen.de) und die Homebridge (Raumtemperaturen, Sicherheit, Raumklima, Geräte & System).

```
sonnenBatterie 192.168.178.118 ─┐
                                ├─> collector (:9105/metrics) ─> VictoriaMetrics (Historie, 10 Jahre) ─> Grafana :3000
Homebridge UI 192.168.178.156 ──┘
```

## Start

```bash
cp .env.example .env        # Passwörter und Homebridge-Zugang eintragen
docker compose up -d --build
open http://localhost:3000  # Benutzer admin, Passwort aus .env
```

## Dashboards (Ordner „Haus“)

| Dashboard | Inhalt |
|---|---|
| Solar & Batterie | Energiefluss live wie mysonnen, Ladestand, kWh heute/Monat/Jahr, Autarkie, Eigenverbrauch, Verlauf, Tagesbilanz, Netzfrequenz |
| Raumtemperaturen | alle Temperatursensoren und Thermostate, Soll/Ist, Heizbetrieb, Tagesmittel, Min/Max, Luftfeuchte |
| Sicherheit | Rauch/CO/Wasser, offene Fenster und Türen, Bewegung (Kameras und Melder), Schlösser, Alarmanlage, Akkus der Sicherheitsgeräte |
| Raumklima & Luftqualität | CO₂ mit Lüftungsampel, Luftqualität, Feinstaub, Rollläden/Velux, Fenster offen bei laufender Heizung, Außentemperatur |
| Geräte & System | Homebridge- und Child-Bridge-Status, Host-CPU/RAM/Temperatur, Batteriestände aller Geräte, Lampen und Steckdosen |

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
