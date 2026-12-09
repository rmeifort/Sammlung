# MP3 Export

Exportiert Apple-Music-Playlists als MP3 (320 kbit/s, Quelle: YouTube) nach
`OneDrive/Musik/MP3 Export/<Playlist-Name>/` und hält sie synchron.

## Voraussetzungen

- macOS mit der Musik-App, angemeldet mit deiner Apple-ID
- Node.js ≥ 20
- `brew install yt-dlp ffmpeg`

## Starten

**Als Hintergrunddienst (empfohlen):** startet automatisch beim Anmelden und nach einem Absturz neu.

```bash
scripts/install-service.sh     # installieren und starten
scripts/uninstall-service.sh   # entfernen
```

Log: `~/Library/Logs/MP3 Export.log`

**Manuell:** `npm start` oder Doppelklick auf `start.command`. Läuft der Dienst schon, öffnet `start.command` nur den Browser.

Danach <http://localhost:3456> öffnen.

## Ablauf

1. **Login**: Das Konto dieses Macs wird mit Profilbild angezeigt. Beim ersten Klick fragt macOS,
   ob auf „Musik“ zugegriffen werden darf. Das bestätigst du einmal mit OK.
   (Apple erlaubt fremden Apps keine Anmeldung mit Apple-ID und Passwort, deshalb läuft der Zugriff über die Musik-App.)
2. **Playlists**: Eigene und abonnierte Playlists mit Cover. Sortierbar nach „Zuletzt gehört“ (Standard), Neueste,
   Zuletzt exportiert, Name A–Z / Z–A, Anzahl Titel und Reihenfolge der Musik-App.
3. **Fortschritt**: Pro Titel werden das passendste YouTube-Video gesucht, die beste Audiospur geladen,
   die Lautstärke angeglichen und das Ergebnis einmalig als MP3 kodiert (320 kbit/s, 44,1 kHz).
4. **Bibliothek**: Heruntergeladene Playlists mit Covern. Titel lassen sich abspielen, als Datei öffnen
   oder im Finder zeigen. Playlists lassen sich löschen; der Ordner wandert dabei in den Papierkorb.

**Erneuter Download** einer Playlist gleicht sie ab: Titel, die nicht mehr in der Playlist sind, werden gelöscht,
neue werden ergänzt und fehlgeschlagene erneut versucht. Wurde die Playlist umbenannt, wird auch der Ordner umbenannt.

## Funktionen im Detail

- **Titel vorab ansehen**: Ein Klick auf eine Playlist zeigt alle Titel. Bei bereits exportierten Playlists ist jeder Titel
  als „vorhanden“ oder „neu“ markiert, dazu die Titel, die beim Abgleich gelöscht würden.
- **Mehrere Playlists / Warteschlange**: Über den Kreis ◯ auf dem Cover lassen sich mehrere Playlists auswählen.
  Es läuft immer nur ein Export, die übrigen warten. Der Reiter „Downloads“ zeigt laufende, wartende und fertige Exporte.
- **Anhalten / Fortsetzen**: Ein laufender Export lässt sich anhalten und an derselben Stelle fortsetzen.
  Abgebrochene Exporte lassen sich neu starten, dabei werden bereits geladene Titel übersprungen.
- **Songtext**: Beim Abspielen erscheint rechts der Songtext von [LRCLIB](https://lrclib.net). Die aktuelle Zeile ist
  hervorgehoben und füllt sich im Takt. Ein Klick auf eine Zeile springt dorthin. Läuft der Text vor oder nach
  (z. B. weil die YouTube-Version ein längeres Intro hat), lässt er sich in 0,5-s-Schritten verschieben; das wird pro Titel gespeichert.
  An LRCLIB werden nur Interpret, Titel, Album und Länge übertragen.

- **Unsichere Treffer**: Weicht das YouTube-Video um mehr als 8 s ab oder ist es z. B. eine Live- oder Remix-Version,
  wird der Titel mit ⚠️ markiert. Über 🔁 lassen sich Alternativen anhören und austauschen, eine eigene
  YouTube-Adresse einfügen oder der Treffer als „passt“ bestätigen.
- **Lautstärke**: Angleichung nach EBU R128 in zwei Durchgängen. Ziel −14 LUFS, einstellbar unter Einstellungen.
- **Tags**: Titel, Interpret, Album, Album-Interpret, Komponist, Genre, Jahr, Position in der Playlist, Disc,
  Apple-Cover sowie die YouTube-Quelle als Kommentar. Bereits vorhandene Dateien werden beim nächsten Abgleich nachgetaggt.
- **Playlist-Datei**: Jeder Ordner enthält `<Playlist>.m3u8` mit der Reihenfolge der Playlist, z. B. für Autoradio, VLC oder Android.
- **YouTube-Sperren**: Die App fragt gedrosselt an und wiederholt fehlgeschlagene Anfragen. Bei „zu vielen Anfragen“
  pausiert sie und lädt danach einzeln weiter. Ist in den Einstellungen ein Browser gewählt, verwendet sie bei einer
  Bot-Prüfung dessen YouTube-Cookies. Bleibt YouTube gesperrt, werden die restlichen Titel übersprungen und beim
  nächsten Abgleich erneut versucht.

## Dateien

| Pfad | Inhalt |
|---|---|
| `server.js` | lokaler HTTP-Server (nur 127.0.0.1) und API |
| `lib/music.js` | Zugriff auf die Musik-App (JXA/AppleScript) |
| `lib/jobs.js` | Download-/Sync-Jobs, Trefferprüfung, Löschen (yt-dlp, ffmpeg) |
| `lib/library.js` | Exportordner, Manifest `.playlist.json`, `.m3u8` |
| `lib/settings.js` | Einstellungen (`data/settings.json`) |
| `scripts/` | Hintergrunddienst, Cover-Export |
| `public/` | Oberfläche |

Optionen per Umgebungsvariable: `PORT` (Standard 3456), `MP3_EXPORT_DIR`
(Standard `~/Library/CloudStorage/OneDrive-Persönlich/Musik/MP3 Export`).

## Hinweise

- YouTube liefert Audio meist mit etwa 128 bis 160 kbit/s (Opus/AAC). Die 320-kbit/s-MP3 ist die höchste MP3-Stufe
  und verliert dadurch nichts weiter, besser als die Quelle wird sie aber nicht.
- Wenn Downloads plötzlich scheitern, hilft meist `brew upgrade yt-dlp`.
- Das Herunterladen von YouTube verstößt gegen die YouTube-Nutzungsbedingungen. Nutze die App nur für den privaten Gebrauch.
