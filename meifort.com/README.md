# meifort.com

Quellcode von **www.meifort.com**: persönliche Website mit Lebenslauf, Kontaktformular und
geschützten Bereichen (Fotoalbum, Musikbox, Filebox, Administration).

Entwickelt wird lokal gegen eine **Testinstanz** (eigene Datenbank auf dem Mac). Live geht
ein Stand erst, wenn er mit `npm run deploy` eingespielt wird.

| Bereich | Pfad | Zugang |
|---|---|---|
| Startseite | `/` | öffentlich |
| Lebenslauf | `/lebenslauf` | öffentlich; Adresse, Telefon, Geburtsdatum und PDF nur angemeldet |
| Kontakt (Turnstile-Captcha, E-Mail, Visitenkarte) | `/kontakt` | öffentlich; Telefon und Adresse nur angemeldet |
| Impressum, Datenschutz | `/impressum`, `/datenschutz` | öffentlich |
| Anmelden / Registrieren | `/anmelden` | öffentlich |
| Fotoalbum | `/fotoalbum` | Login + Freigabe durch Admin |
| Musikbox | `/musikbox` | Login + Musikrechte |
| Filebox (inkl. WebDAV) | `/filebox` | Login + Freigabe |
| Administration | `/admin` | Admin (mit Zwei-Faktor-Anmeldung, falls eingerichtet) |
| Passwort zurücksetzen / ändern | `/passwort-zuruecksetzen`, `/passwort-aendern` | – |

---

## Die wichtigsten Befehle

Alle Befehle im Ordner `~/Sammlung/meifort.com` ausführen.

| Aufgabe | Befehl |
|---|---|
| **Lokal starten** (Webserver, http://localhost:8080) | `./start.sh` |
| Lokal starten mit Hot Reload (http://localhost:5173) | `./start.sh dev` |
| **Lokal stoppen** (Daten bleiben) | `./start.sh stop` |
| Lokalen Stand nach Code-Änderung neu bauen | `npm run build` |
| Lokale Adressen und Schlüssel anzeigen | `npx supabase status` |
| **Deploy-Testlauf** (ändert nichts) | `npm run deploy -- --dry-run` |
| **Auf die Produktion einspielen** | `npm run deploy` |
| Alle Edge Functions neu hochladen | `npm run deploy -- --all-functions` |
| **Sicherung der Produktion** jetzt anlegen | `npm run backup` |
| Zeitplan (Sicherung 18 Uhr, Wiederherstellungstest monatlich) einrichten / prüfen / entfernen | `bash scripts/backup-schedule.sh install` / `status` / `uninstall` |
| Lebenslauf-PDF oder private Kontaktdaten ändern | siehe [Private Kontaktdaten und Lebenslauf-PDF](#private-kontaktdaten-und-lebenslauf-pdf) |
| Datei oder ganze Produktion aus einer Sicherung zurückholen | siehe [Wiederherstellen](#wiederherstellen) |
| Wiederherstellungstest der neuesten Sicherung | `npm run restore-test` |
| Rauchtest gegen die Live-Website | `npm run smoke-test` |
| Test der angemeldeten Bereiche (lokal) | `npm run smoke-test:auth` |
| Typprüfung / ESLint | `npm run typecheck` / `npm run lint` |
| Neue Datenbank-Migration anlegen / lokal einspielen | `npx supabase migration new <name>` / `npx supabase migration up --local` |
| Sicherheitsprüfung der Produktionsdatenbank | `npx supabase db advisors --remote` |
| Vorschaubilder für ältere Fotos nachrüsten | `node scripts/photo-thumbnails.mjs --remote` (vorher mit `--dry-run`) |
| Logs des Workers live ansehen | `npx wrangler tail meifort` |
| Lokale Datenbank komplett neu aufsetzen (**löscht lokale Daten**) | `npx supabase db reset` |

---

## Adressen auf einen Blick

### Lokale Testinstanz (Entwicklung)

| Was | Adresse |
|---|---|
| Website (gebauter Stand, nginx) | http://localhost:8080 |
| Website (Entwicklung mit Hot Reload) | http://localhost:5173 |
| Supabase Studio (Datenbank, Benutzer, Dateien) | http://127.0.0.1:54323 |
| Mailpit (alle lokal versendeten E-Mails) | http://127.0.0.1:54324 |
| Supabase-API | http://127.0.0.1:54321 |
| WebDAV der Filebox | http://127.0.0.1:54321/functions/v1/webdav |

Die Ports stehen in `supabase/config.toml` (Supabase) und `docker/docker-compose.yml` (nginx).
`npx supabase status` zeigt alle lokalen Adressen und Schlüssel.

### Produktion (live)

| Was | Adresse |
|---|---|
| Website | https://www.meifort.com (meifort.com und http leiten dorthin um) |
| Supabase-Projekt `meifort` (Datenbank, Auth, Speicher, Edge Functions) | https://supabase.com/dashboard/project/dqyijozqhgighwbhvouz |
| Cloudflare (Worker `meifort`, DNS der Zone meifort.com) | https://dash.cloudflare.com → Workers & Pages → `meifort` |
| Automatische Prüfung bei jedem Push (GitHub Actions) | https://github.com/rmeifort/Sammlung/actions |

Wo die Produktionsadressen im Code stehen:
- `wrangler.jsonc`: Worker-Name und Domains (`routes`)
- `.env.prod`: Supabase-Adresse und öffentlicher Schlüssel für den Produktions-Build
- `supabase/config.toml` und `supabase/.temp/project-ref`: verknüpftes Supabase-Projekt

---

## Lokale Testinstanz

### Voraussetzungen

- Docker Desktop (muss laufen)
- Node.js ≥ 22
- Google Chrome (für Rauchtests und das Vorrendern; ohne Chrome werden diese Schritte übersprungen)
- Supabase-CLI v3 (`brew install supabase/tap/supabase` oder über `npx supabase`)

### Starten und stoppen

```bash
cd ~/Sammlung/meifort.com
./start.sh          # Backend + Build + Webserver  ->  http://localhost:8080
./start.sh dev      # Backend + Vite-Entwicklungsserver mit Hot Reload  ->  http://localhost:5173
./start.sh stop     # alles stoppen (Daten bleiben erhalten)
```

`./start.sh` startet die lokale Supabase, spielt neue Migrationen ein, baut die Website und
startet den nginx-Container. Nach Code-Änderungen reicht für :8080 ein `npm run build`
(der Container liefert den Ordner `dist/` direkt aus). Mit `./start.sh dev` sieht man
Änderungen sofort.

### Konfiguration

**Frontend:** `.env.local` (lokal) und `.env.prod` (Produktion), beide nur mit öffentlichen Werten
- `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`: Supabase-Instanz
- `VITE_TURNSTILE_SITE_KEY`: lokal der Test-Key von Cloudflare (der Produktions-Key funktioniert nur auf meifort.com)

**Edge Functions:** `supabase/functions/.env` (Vorlage: `.env.example`, nicht im Git)
- `SITE_URL`, `MAIL_FROM`, `CONTACT_TO_EMAIL`, `TURNSTILE_SECRET_KEY`
- E-Mail-Versand: ohne weitere Angaben landen alle Mails in **Mailpit**. Für echten Versand
  `SMTP_HOST`/`SMTP_PORT`/`SMTP_USER`/`SMTP_PASS` (oder `RESEND_API_KEY`) eintragen,
  danach `./start.sh stop && ./start.sh`.
- In der Produktion stehen diese Werte als Secrets im Supabase-Projekt (`supabase secrets list`).

---

## Produktion: einspielen (Deploy)

```bash
npm run deploy -- --dry-run   # Testlauf: zeigt, was passieren würde, ändert nichts
npm run deploy                # einspielen
```

`scripts/deploy-prod.sh` macht der Reihe nach:
1. zeigt nicht committete Änderungen und fragt nach
2. Typprüfung (App, Build-Konfiguration, Worker) und Deno-Prüfung der Edge Functions
3. **Datenbank-Migrationen**: zeigt ausstehende Migrationen und fragt vor dem Anwenden
4. **Edge Functions**: lädt nur geänderte hoch (`-- --all-functions` erzwingt alle)
5. Produktions-Build (`dist-prod/`) mit Vorrendern der öffentlichen Seiten
6. Rauchtest des Builds lokal (`wrangler dev`), dann `wrangler deploy` zu Cloudflare
7. Rauchtest gegen https://www.meifort.com, 20 Sekunden nach dem Hochladen; schlägt er fehl,
   folgt nach 30 Sekunden ein zweiter Versuch (Cloudflare verteilt neue Versionen nicht sofort überall)

Das Skript fragt mehrmals nach (j/N). Schlägt der Rauchtest auch im zweiten Versuch fehl:
`npx wrangler rollback` stellt die vorige Version des Workers wieder her.

Einmalig nötig: `npx wrangler login` (Cloudflare) und `supabase login` + `supabase link --project-ref dqyijozqhgighwbhvouz`.

---

## Prüfungen und Tests

| Befehl | Was |
|---|---|
| `npm run typecheck` | Typprüfung von App, Vite-Konfiguration und Worker |
| `npm run lint` | ESLint |
| `npm run smoke-test` | Rauchtest gegen https://www.meifort.com: Statuscodes, Sicherheits-Header, Weiterleitungen, Seiten im Browser ohne Konsolenfehler |
| `node scripts/smoke-test.mjs https://127.0.0.1:8787 --local` | derselbe Test gegen `wrangler dev` |
| `npm run smoke-test:auth` | Test der angemeldeten Bereiche gegen die **lokale** Instanz: legt ein Test-Admin-Konto an, prüft Admin (alle Reiter), Fotoalbum (inkl. Foto-Upload), Musikbox, Filebox, Lebenslauf, Fehlerprotokoll, dass Gäste weder private Kontaktdaten noch die Lebenslauf-PDF bekommen (angemeldet aber schon) und dass Admin-Besuche nicht gezählt werden; löscht danach alles wieder. Voraussetzung: `npm run build` und laufende lokale Instanz |
| `npm run restore-test` | spielt die neueste Sicherung in eine Wegwerf-Datenbank ein und vergleicht Zeilen und Dateien |

**GitHub Actions** (`../.github/workflows/meifort-ci.yml`) prüft jeden Push und Pull Request,
der `meifort.com/` betrifft: Typprüfung, ESLint (ohne Warnungen), Produktions-Build,
Deno-Prüfung, außerdem Migrationen und Login-Rauchtest gegen eine frische lokale Supabase.
**Dependabot** (`../.github/dependabot.yml`) schlägt montags Paket-Updates als Pull Request vor.

---

## Sicherung und Wiederherstellung

Kurz: Jeden Tag um 18 Uhr sichert der Mac automatisch die komplette Produktion (Datenbank, alle
Dateien, Einstellungen, Zugangsdaten, Quellcode) nach `~/Backups/meifort.com` und zusätzlich nach
iCloud Drive. Einmal im Monat wird geprüft, ob sich die neueste Sicherung wiederherstellen lässt.
Geht etwas schief, erscheint eine macOS-Mitteilung.

### Was gesichert wird

`npm run backup` (`scripts/backup-prod.sh`) legt einen Ordner `<JJJJ-MM-TT_hhmmss>/` an:

| Teil | Datei/Ordner in der Sicherung |
|---|---|
| Datenbank-Rollen | `roles.sql.gz` |
| Datenbank-Schema (Tabellen, Policies, Funktionen, Trigger) | `schema.sql.gz` |
| Datenbank-Inhalte (Benutzer inkl. Passwort-Hashes, Profile, Alben, Musik, Filebox-Einträge, Statistik, private Kontaktdaten …) | `data.sql.gz` |
| Dateien aller Speicher-Buckets: `photos`, `music`, `filebox`, `documents` (Lebenslauf-PDF) | `storage/<bucket>/…` |
| Zugangsdaten: `supabase/.env.prod` und `supabase/functions/.env` | `konfiguration/zugangsdaten/` |
| Quellcode: das ganze Git-Repository mit allen Branches und der Historie | `konfiguration/quellcode/sammlung.bundle` (+ `stand.txt`) |
| Lebenslauf als Word-Vorlage und PDF (Ordner `private/`) | `konfiguration/word-vorlage/` |
| Cloudflare: DNS-Zone (BIND-Format zum Importieren), DNS-Einträge, Zone und wichtige Zoneneinstellungen (SSL, TLS, HTTPS …), Worker `meifort`, Access-Anwendungen und -Richtlinien, Tunnel samt Konfiguration, Benachrichtigungen | `konfiguration/cloudflare/` |
| Supabase: `config.toml`, Abweichungen der Produktion davon (`abweichungen-produktion.txt`), Namen der Secrets, Edge Functions, Projekt, Postgres-Einstellungen | `konfiguration/supabase/` |
| Protokoll des Laufs | `backup.log` |

Den Teil `konfiguration/` erzeugt `scripts/backup-config.sh` (einzeln aufrufbar:
`bash scripts/backup-config.sh <Zielordner>`). Kommt ein neuer Bucket hinzu, muss er in `BUCKETS` in
`scripts/backup-prod.sh` eingetragen werden.

### Wo die Sicherungen liegen

| Ort | Aufbewahrung |
|---|---|
| `~/Backups/meifort.com/<JJJJ-MM-TT_hhmmss>/` | die letzten **14** Sicherungen |
| iCloud Drive → `Backups/meifort.com/<JJJJ-MM-TT_hhmmss>/` (Zweitkopie, übersteht einen Defekt des Macs) | die letzten **7** Sicherungen |
| iCloud Drive → `Backups/meifort.com/Zugangsdaten/` | immer die **aktuellen** Zugangsdaten (`supabase.env.prod`, `supabase-functions.env`), bei jeder Sicherung überschrieben |

Bricht eine Sicherung ab, bleibt ein Ordner `<Zeitstempel>.unvollstaendig` liegen. Er zählt nicht als
Sicherung und kann gelöscht werden.

Anpassbar über Umgebungsvariablen, z. B. `BACKUP_DIR=/Volumes/Platte/meifort npm run backup`:
`BACKUP_DIR` (Ziel), `KEEP` (Anzahl lokal), `MIRROR_DIR` (Zweitkopie; leer = keine), `MIRROR_KEEP`.

Die Sicherungen enthalten Passwörter und persönliche Daten. iCloud Drive ist nur mit eingeschaltetem
**„Erweiterten Datenschutz“** (Systemeinstellungen → Apple-ID → iCloud) Ende-zu-Ende verschlüsselt.
Die Zugangsdaten niemals in Git, E-Mails oder Chats kopieren.

### Zeitplan (automatisch)

`bash scripts/backup-schedule.sh install` richtet zwei launchd-Aufträge ein
(`~/Library/LaunchAgents/com.meifort.backup.plist` und `com.meifort.restore-test.plist`):

| Auftrag | Wann | Protokoll |
|---|---|---|
| Sicherung | täglich 18:00 | `~/Library/Logs/meifort-backup.log` |
| Wiederherstellungstest der neuesten Sicherung | am 1. jedes Monats, 19:00 | `~/Library/Logs/meifort-restore-test.log` |

- `bash scripts/backup-schedule.sh status` zeigt, ob die Aufträge aktiv sind, und das Ende der Protokolle;
  `uninstall` entfernt sie. Nach Änderungen an den Skripten ist kein Neu-Einrichten nötig, nur nach
  Änderungen an `backup-schedule.sh` selbst.
- Gestartet wird über `scripts/run-scheduled.sh`: Beginn, Ende und Exit-Code landen im Protokoll, bei einem
  Fehlschlag erscheint eine **macOS-Mitteilung** („meifort.com: Sicherung – Fehlgeschlagen“).
- **Exit-Code 3** heißt: Datenbank und Dateien sind gesichert, aber ein Teil der Konfiguration fehlt
  (Details in `konfiguration/FEHLER.txt` der Sicherung, meist eine abgelaufene Anmeldung von `cf` oder `supabase`).
- **Voraussetzungen:** Der Mac ist an und du bist angemeldet; **Docker Desktop läuft** (Datenbank-Sicherung
  und Test laufen in Containern); `supabase/.env.prod` enthält `SUPABASE_DB_PASSWORD` sowie die Cloudflare-Kennungen `MEIFORT_CF_ACCOUNT_ID` und `MEIFORT_CF_ZONE_ID` (Konto- und Zonen-ID aus dem Cloudflare-Dashboard); die Kommandozeilen
  sind angemeldet: `supabase login` und `cf auth login` (prüfen mit `cf auth whoami`).
- Schläft der Mac um 18 Uhr, holt launchd die Sicherung nach dem Aufwachen nach. War er ausgeschaltet,
  fällt der Lauf aus; dann bei Bedarf `npm run backup` von Hand starten.

**Kontrolle, ob alles läuft:** `bash scripts/backup-schedule.sh status` – die letzte Zeile je Auftrag
sollte „Exit-Code 0“ zeigen; der neueste Ordner in `~/Backups/meifort.com` sollte von heute oder gestern sein.

### Wiederherstellungstest

`npm run restore-test` (oder `npm run restore-test -- <Sicherungsordner>`) startet einen eigenen, leeren
Supabase-Stack (Projekt `meifort-restore-test`, Ports 556xx; die lokale Entwicklungsdatenbank bleibt
unberührt), spielt Rollen, Schema und Daten ein, vergleicht die Zeilenzahl jeder Tabelle mit der
Sicherung und prüft, ob zu jedem Eintrag in `storage.objects` die Datei mit gleicher Größe in der
Sicherung liegt. Danach wird der Test-Stack wieder entfernt. Meldungen wie „already exists“ beim
Einspielen sind erwartet (Supabase legt Rollen und Systemtabellen selbst an).

### Wiederherstellen

Alle Befehle im Ordner `meifort.com`; `B` ist der gewählte Sicherungsordner (lokal oder aus iCloud Drive):

```bash
B=~/Backups/meifort.com/<Zeitstempel>
```

**Einzelne Datei zurückholen** (z. B. versehentlich gelöschtes Foto oder Filebox-Dokument): Datei im
Ordner `$B/storage/<bucket>/…` suchen und hochladen:

```bash
npx supabase storage cp "$B/storage/filebox/<pfad>" "ss:///filebox/<pfad>" --experimental --remote --yes
```

Die Datei erscheint erst wieder in der Filebox bzw. im Album, wenn auch ihr Datenbankeintrag existiert
(Tabellen `filebox_files` bzw. `photos`). Fehlt er, die passende `INSERT`-Zeile in
`gunzip -c "$B/data.sql.gz" | grep <dateiname>` nachsehen oder die Datei einfach neu hochladen.

**Neuer Mac** (alter Mac defekt):
1. Docker Desktop, Node.js ≥ 22, Supabase-CLI, `cf` (`npm install --global cf`) und Chrome installieren
2. Quellcode holen: `git clone https://github.com/rmeifort/Sammlung.git` – oder ohne GitHub aus der
   Sicherung: `git clone "$B/konfiguration/quellcode/sammlung.bundle" Sammlung`
3. Zugangsdaten zurückkopieren:
   ```bash
   D="$HOME/Library/Mobile Documents/com~apple~CloudDocs/Backups/meifort.com/Zugangsdaten"
   cp "$D/supabase.env.prod" supabase/.env.prod
   cp "$D/supabase-functions.env" supabase/functions/.env
   cp "$B/konfiguration/word-vorlage/"* private/
   ```
4. Anmelden: `supabase login`, `supabase link --project-ref dqyijozqhgighwbhvouz`, `npx wrangler login`, `cf auth login`
5. Lokal starten mit `./start.sh`; Zeitplan neu einrichten mit `bash scripts/backup-schedule.sh install`

**Produktionsdatenbank verloren** – bisher nur als Test (siehe oben) durchgespielt, nicht gegen die
Produktion. Grundsätzlich in ein **neues, leeres** Supabase-Projekt einspielen, nicht über ein bestehendes:

```bash
DB_URL="postgresql://…"                          # Supabase-Dashboard → Connect → Session pooler
gunzip -c "$B/roles.sql.gz"  | psql "$DB_URL"
gunzip -c "$B/schema.sql.gz" | psql "$DB_URL"
{ echo "SET session_replication_role = replica;"; gunzip -c "$B/data.sql.gz"; } | psql "$DB_URL"
```

Danach:
1. Projekt verknüpfen: `npx supabase link --project-ref <neue-ref>`
2. Dateien je Bucket hochladen, z. B.
   `npx supabase storage cp -r "$B/storage/photos" ss:/// --experimental --remote --yes`
   und mit `npx supabase storage ls ss:///photos --experimental --remote` prüfen, dass die Pfade stimmen
3. Secrets der Edge Functions setzen: `npx supabase secrets set --env-file supabase/functions/.env`
4. Auth-Einstellungen mit `$B/konfiguration/supabase/` vergleichen (`config.toml` und
   `abweichungen-produktion.txt`), z. B. SMTP, Weiterleitungsadressen, Zwei-Faktor-Anmeldung
5. `.env.prod` (Supabase-Adresse und öffentlicher Schlüssel) auf das neue Projekt umstellen,
   ebenso `supabase/.temp/project-ref` und ggf. die Projekt-Ref im Deploy-Skript
6. `npm run deploy -- --all-functions`

**Cloudflare-Einstellungen verloren** (z. B. DNS versehentlich geändert): Cloudflare-Dashboard → meifort.com →
DNS → Records → Import mit `$B/konfiguration/cloudflare/dns-zone.txt`. Worker und Domains stellt
`npm run deploy` wieder her (`wrangler.jsonc`); Access, Tunnel und Benachrichtigungen anhand der
JSON-Dateien in `$B/konfiguration/cloudflare/` im Dashboard nachbauen.

### Was nicht gesichert wird

| Was | Hinweis |
|---|---|
| Passwörter der Konten (Apple-ID, GitHub, Cloudflare, Supabase, Network Solutions, UptimeRobot) | im Passwortmanager halten |
| E-Mail-Postfächer von meifort.com (Open-Xchange bei Network Solutions) | Sicherung beim Anbieter |
| Supabase-Einstellungen, die die CLI nicht ausliest (z. B. Organisation, Abrechnung) | im Supabase-Dashboard |
| Werte der Supabase-Secrets in der Produktion | nur ihre Namen; die Werte stehen in `supabase/functions/.env` (gesichert) |

---

## Überwachung

- **Fehlerprotokoll:** JavaScript-Fehler und von der Content-Security-Policy blockierte Inhalte
  aus den Browsern der Besucher → Administration → Reiter **Fehler** (90 Tage aufbewahrt)
- **UptimeRobot:** prüft Startseite, Impressum und den Supabase-Speicher
- **Cloudflare-Benachrichtigung** „meifort-home Tunnel Status“ für den FritzBox-Tunnel
- **Besuchsstatistik:** Administration → Statistik (eigene Daten ohne IP-Adressen und ohne Admin-Besuche,
  dazu Cloudflare-Zahlen)

---

## Architektur

```
Produktion
  Browser ──► Cloudflare Worker "meifort" (worker/index.ts)
                 ├─ Weiterleitungen http→https, meifort.com→www
                 ├─ vorgerenderte Seiten (index.html, lebenslauf.html …) bzw. App-Hülle (shell.html)
                 └─ Sicherheits-Header aus public/_headers
          └────► Supabase-Projekt dqyijozqhgighwbhvouz
                   PostgreSQL + RLS, Auth (mit TOTP), Storage (photos/music/filebox/documents),
                   Edge Functions (send-contact-email, send-access-notification, admin-users,
                   cloudflare-stats, webdav)

Lokal
  Browser ──► nginx (Docker, :8080) ──► dist/   bzw. Vite-Dev-Server (:5173)
          └─► lokaler Supabase-Stack (:54321), Mailpit (:54324)
```

**Vorrendern:** `npm run build:prod` rendert die öffentlichen Seiten mit Chrome zu fertigem
HTML (`scripts/prerender.mjs`). Suchmaschinen und Link-Vorschauen sehen so den Inhalt sofort;
im Browser übernimmt danach React.

**Fotos:** werden beim Hochladen im Browser auf höchstens 2560 px verkleinert (ohne
EXIF/GPS), dazu entsteht ein Vorschaubild (800 px) für die Übersichten.
`node scripts/photo-thumbnails.mjs [--remote] [--dry-run]` rüstet ältere Fotos nach.
Alben haben optional Zeitraum (freier Text, z. B. „Mai 2026“), Ort und Bildausschnitt des
Titelbilds (oben/Mitte/unten); die Großansicht hat eine Diashow (Leertaste).

**Gestaltung:** Die Kopfzeile (`src/components/Navbar.tsx`) zeigt die Navigation mittig, rechts das
Benutzermenü (Initialen; Administration, Passwort ändern, Abmelden); unter 1024 px Breite ein
Menüknopf. Fotoalbum, Musikbox und Filebox nutzen denselben Seitenkopf
(`src/components/Site/PageHeader.tsx`) und die Breite `max-w-6xl`; alle Seiten enden mit
`SiteFooter` (Impressum, Datenschutz).

---

## Benutzer und Admins

Neue Benutzer registrieren sich unter `/anmelden`. Admin-Rechte bestehen aus
zwei Teilen: `profiles.is_admin = true` **und** einem Eintrag in
`public.admin_users`. Die Datenbank-Policies prüfen den Eintrag in `admin_users`.
Ein Trigger verhindert, dass Nicht-Admins diese Spalten ändern. Ein vorhandener
Admin kann im Admin-Bereich weitere Rechte vergeben.

Hat ein Admin die Zwei-Faktor-Anmeldung eingerichtet (Administration → Passwort), gelten
seine Admin-Rechte nur in einer Sitzung mit Code (serverseitig geprüft).

### Private Kontaktdaten und Lebenslauf-PDF

Adresse, Telefon und Geburtsdatum sowie die Lebenslauf-PDF sehen nur **angemeldete** Besucher
(Lebenslauf- und Kontaktseite). Sie stehen deshalb bewusst **nicht im Quellcode**, denn das
Repository ist öffentlich:

- Daten: Tabelle `public.private_contact` (eine Zeile, lesbar nur für angemeldete Benutzer, ändern nur Admins).
- PDF: privater Bucket `documents`, Datei `Lebenslauf.pdf` (die lokale Kopie und die Word-Vorlage `Lebenslauf m. Bild 202612.docx` liegen in `private/`, per `.gitignore` ausgeschlossen). Nach Änderungen in Word als PDF speichern und neu hochladen (Befehl unten).

Ändern (Beispiel Produktion; lokal `--local` statt `--remote`):

```bash
npx supabase db query --remote --yes "UPDATE public.private_contact SET phone_display = '+49 …', phone_intl = '+49…', updated_at = now() WHERE id = 1"
npx supabase storage cp private/Lebenslauf.pdf ss:///documents/Lebenslauf.pdf --experimental --remote --yes --content-type application/pdf
```

Im Impressum und in der Datenschutzerklärung bleiben Anschrift und Telefon öffentlich, weil sie dort vorgeschrieben bzw. üblich sind.

---

## Datenbank

Die Migrationen liegen in `supabase/migrations/` (Stand wie Produktion). Dazu kommen:
- `000_init_storage.sql`: legt die Buckets privat an, damit `supabase db reset` durchläuft.
- `20261211120000_local_fix_storage_permissions.sql`: entfernt zu weit gefasste Storage-Policies einer früheren lokalen Version.

| Befehl | Was |
|---|---|
| `npx supabase migration new <name>` | neue Migration anlegen |
| `npx supabase migration up --local` | neue Migrationen lokal einspielen |
| `npx supabase db advisors --remote` | Sicherheits- und Leistungsprüfung der Produktion |
| `npx supabase db reset` | lokal neu aufsetzen (**löscht alle lokalen Daten**) |

Nach Schemaänderungen die Typen in `src/integrations/supabase/types.ts` anpassen.

---

## Neue Seite hinzufügen – Checkliste

1. Route in `src/App.tsx`, Eintrag in `links` in `src/components/Navbar.tsx`
2. Pfad in `APP_ROUTES` in `worker/index.ts` (sonst antwortet der Worker mit 404)
3. Titel und Beschreibung in `PAGE_META` in `src/hooks/useSiteMeta.ts`
4. Öffentliche Seite? Zusätzlich in `PRERENDERED` (`worker/index.ts`), `PAGES` in
   `scripts/prerender.mjs` und `public/sitemap.xml`
5. Rauchtest-Liste in `scripts/smoke-test.mjs` ergänzen
6. Seite mit `PageHeader` beginnen und mit `SiteFooter` abschließen

---

## Wichtige Dateien

| Datei | Zweck |
|---|---|
| `src/App.tsx` | Routen |
| `src/pages/`, `src/components/` | Seiten und Bausteine |
| `src/lib/` | Hilfsfunktionen (Fotos, Fehlerprotokoll, Einstellungen, Tracking) |
| `src/hooks/usePrivateContact.ts` | private Kontaktdaten laden, öffentliche Angaben, PDF-Download, Visitenkarte |
| `src/components/Navbar.tsx`, `src/components/Site/` | Kopfzeile, Seitenkopf, Fußzeile, Fehlerseite |
| `worker/index.ts`, `wrangler.jsonc` | Cloudflare Worker (Auslieferung, Weiterleitungen, Keep-alive) |
| `public/_headers` | Sicherheits-Header inkl. Content-Security-Policy |
| `supabase/migrations/` | Datenbankschema |
| `supabase/functions/` | Edge Functions |
| `scripts/` | Deploy, Sicherung, Tests, Vorrendern |
| `scripts/backup-prod.sh`, `scripts/backup-config.sh`, `scripts/restore-test.sh`, `scripts/backup-schedule.sh` | tägliche Sicherung, Konfiguration/Zugangsdaten/Quellcode, Wiederherstellungstest, Zeitplan |
| `private/` (nicht im Git) | Lebenslauf-PDF und Word-Vorlage |
| `project_rules.md` | Gestaltungs- und Code-Regeln |

## Unterschiede zwischen Testinstanz und Produktion

- Inhalte (Fotos, Musik, Dateien, Benutzer) der Produktion sind nicht im Git und lokal getrennt.
- Lokal gehen E-Mails an Mailpit statt an echte Empfänger.
- Lokal gilt der Turnstile-Test-Key (Captcha besteht immer).
- Sicherheits-Header (`public/_headers`) wirken nur bei Cloudflare bzw. `wrangler dev`, nicht im nginx-Container.
