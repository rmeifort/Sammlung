# meifort.com

Quellcode von **www.meifort.com**: persönliche Website mit Lebenslauf, Kontaktformular und
geschützten Bereichen (Fotoalbum, Musikbox, Filebox, Administration).

Entwickelt wird lokal gegen eine **Testinstanz** (eigene Datenbank auf dem Mac). Live geht
ein Stand erst, wenn er mit `npm run deploy` eingespielt wird.

| Bereich | Pfad | Zugang |
|---|---|---|
| Startseite | `/` | öffentlich |
| Lebenslauf (+ PDF) | `/lebenslauf` | öffentlich |
| Kontakt (Turnstile-Captcha, E-Mail) | `/kontakt` | öffentlich |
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
7. Rauchtest gegen https://www.meifort.com

Einmalig nötig: `npx wrangler login` (Cloudflare) und `supabase login` + `supabase link --project-ref dqyijozqhgighwbhvouz`.

---

## Prüfungen und Tests

| Befehl | Was |
|---|---|
| `npm run typecheck` | Typprüfung von App, Vite-Konfiguration und Worker |
| `npm run lint` | ESLint |
| `npm run smoke-test` | Rauchtest gegen https://www.meifort.com: Statuscodes, Sicherheits-Header, Weiterleitungen, Seiten im Browser ohne Konsolenfehler |
| `node scripts/smoke-test.mjs https://127.0.0.1:8787 --local` | derselbe Test gegen `wrangler dev` |
| `npm run smoke-test:auth` | Test der angemeldeten Bereiche gegen die **lokale** Instanz: legt ein Test-Admin-Konto an, prüft Admin (alle Reiter), Fotoalbum, Musikbox, Filebox, Fehlerprotokoll und dass Admin-Besuche nicht gezählt werden; löscht danach alles wieder |
| `npm run restore-test` | spielt die neueste Sicherung in eine Wegwerf-Datenbank ein und vergleicht Zeilen und Dateien |

**GitHub Actions** (`../.github/workflows/meifort-ci.yml`) prüft jeden Push und Pull Request,
der `meifort.com/` betrifft: Typprüfung, ESLint (ohne Warnungen), Produktions-Build,
Deno-Prüfung, außerdem Migrationen und Login-Rauchtest gegen eine frische lokale Supabase.
**Dependabot** (`../.github/dependabot.yml`) schlägt montags Paket-Updates als Pull Request vor.

---

## Sicherung und Wiederherstellung

| Befehl | Was |
|---|---|
| `npm run backup` | sichert Datenbank (Rollen, Schema, Daten) und alle Speicher-Buckets der Produktion nach `~/Backups/meifort.com/<Zeitstempel>` (14 Stände) und spiegelt nach iCloud Drive → `Backups/meifort.com` (7 Stände) |
| `bash scripts/backup-schedule.sh install` | richtet die tägliche Sicherung um 18 Uhr (launchd) und den monatlichen Wiederherstellungstest ein; `status` / `uninstall` |

Protokolle: `~/Library/Logs/meifort-backup.log` und `~/Library/Logs/meifort-restore-test.log`.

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
                   PostgreSQL + RLS, Auth (mit TOTP), Storage (photos/music/filebox),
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

1. Route in `src/App.tsx`
2. Pfad in `APP_ROUTES` in `worker/index.ts` (sonst antwortet der Worker mit 404)
3. Titel und Beschreibung in `PAGE_META` in `src/hooks/useSiteMeta.ts`
4. Öffentliche Seite? Zusätzlich in `PRERENDERED` (`worker/index.ts`), `PAGES` in
   `scripts/prerender.mjs` und `public/sitemap.xml`
5. Rauchtest-Liste in `scripts/smoke-test.mjs` ergänzen

---

## Wichtige Dateien

| Datei | Zweck |
|---|---|
| `src/App.tsx` | Routen |
| `src/pages/`, `src/components/` | Seiten und Bausteine |
| `src/lib/` | Hilfsfunktionen (Fotos, Fehlerprotokoll, Einstellungen, Tracking) |
| `worker/index.ts`, `wrangler.jsonc` | Cloudflare Worker (Auslieferung, Weiterleitungen, Keep-alive) |
| `public/_headers` | Sicherheits-Header inkl. Content-Security-Policy |
| `supabase/migrations/` | Datenbankschema |
| `supabase/functions/` | Edge Functions |
| `scripts/` | Deploy, Sicherung, Tests, Vorrendern |
| `project_rules.md` | Gestaltungs- und Code-Regeln |

## Unterschiede zwischen Testinstanz und Produktion

- Inhalte (Fotos, Musik, Dateien, Benutzer) der Produktion sind nicht im Git und lokal getrennt.
- Lokal gehen E-Mails an Mailpit statt an echte Empfänger.
- Lokal gilt der Turnstile-Test-Key (Captcha besteht immer).
- Sicherheits-Header (`public/_headers`) wirken nur bei Cloudflare bzw. `wrangler dev`, nicht im nginx-Container.
