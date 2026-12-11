# meifort.com – lokaler Betrieb

Lokale Kopie von www.meifort.com, gebaut aus dem Repository `elegant-portfolio-album`.
Sie hat alle Unterseiten und Funktionen der Live-Website.

| Bereich | Pfad | Zugang |
|---|---|---|
| Startseite | `/` | öffentlich |
| Lebenslauf (+ PDF) | `/lebenslauf` | öffentlich |
| Kontakt (Turnstile-Captcha, E-Mail) | `/kontakt` | öffentlich |
| Anmelden / Registrieren | `/anmelden` | öffentlich |
| Fotoalbum | `/fotoalbum` | Login + Freigabe durch Admin |
| Musikbox | `/musikbox` | Login + Musikrechte |
| Filebox (inkl. WebDAV) | `/filebox` | Login |
| Admin | `/admin` | Admin |
| Passwort zurücksetzen / ändern | `/passwort-zuruecksetzen`, `/passwort-aendern` | – |

## Architektur

```
Browser ──► nginx (Docker, :8080) ──► dist/  (React-SPA, gebaut mit Vite)
   │
   └──────► lokaler Supabase-Stack (:54321)
              PostgreSQL + RLS, Auth, Storage (photos/music/filebox),
              Edge Functions (send-contact-email, send-access-notification, webdav),
              Mailpit (:54324) für ausgehende E-Mails
```

## Voraussetzungen

- Docker Desktop (läuft)
- Node.js ≥ 20
- Supabase-CLI v3 (wird über `npm install` mitgeliefert und mit `npx supabase` aufgerufen)

## Starten

```bash
cd ~/Sammlung/meifort.com
./start.sh          # Backend + Build + Webserver  ->  http://localhost:8080
./start.sh dev      # Backend + Vite-Dev-Server mit Hot Reload  ->  http://localhost:5173
./start.sh stop     # alles stoppen (Daten bleiben erhalten)
```

| Dienst | URL |
|---|---|
| Website (Webserver) | http://localhost:8080 |
| Website (Entwicklung) | http://localhost:5173 |
| Supabase Studio (DB, Benutzer, Dateien) | http://127.0.0.1:54323 |
| Mailpit (alle lokal versendeten E-Mails) | http://127.0.0.1:54324 |
| WebDAV der Filebox | http://127.0.0.1:54321/functions/v1/webdav |

## Konfiguration

**Frontend:** `.env.local`
- `VITE_SUPABASE_URL` und `VITE_SUPABASE_ANON_KEY`: die lokale Supabase-Instanz
- `VITE_TURNSTILE_SITE_KEY`: lokal der Test-Key von Cloudflare. Der Produktions-Key funktioniert nur auf meifort.com.

**Edge Functions:** `supabase/functions/.env` (Vorlage: `.env.example`, nicht im Git)
- `SITE_URL`, `MAIL_FROM`, `CONTACT_TO_EMAIL`, `TURNSTILE_SECRET_KEY`
- E-Mail-Versand: Ohne weitere Angaben landen alle Mails in **Mailpit**.
  Für echten Versand trägst du entweder `RESEND_API_KEY` (wie in der Produktion) oder `SMTP_HOST`/`SMTP_PORT`/`SMTP_USER`/`SMTP_PASS` ein.
  Nach jeder Änderung `./start.sh stop && ./start.sh` ausführen.

## Benutzer und Admins

Neue Benutzer registrieren sich unter `/anmelden`. Admin-Rechte bestehen aus
zwei Teilen: `profiles.is_admin = true` **und** einem Eintrag in
`public.admin_users`. Die Datenbank-Policies prüfen den Eintrag in `admin_users`.
Ein Trigger verhindert, dass Nicht-Admins diese Spalten ändern. Ein vorhandener
Admin kann im Admin-Bereich weitere Rechte vergeben.

## Datenbank

Die Migrationen liegen in `supabase/migrations/` (Stand wie Produktion). Dazu kommen:
- `000_init_storage.sql`: legt die Buckets privat an, damit `supabase db reset` durchläuft.
- `20261211120000_local_fix_storage_permissions.sql`: entfernt zu weit gefasste Storage-Policies einer früheren lokalen Version.

Neu aufsetzen (**löscht alle lokalen Daten**): `npx supabase db reset`

## Unterschiede zur Live-Website

- Inhalte (Fotos, Musik, Dateien, Benutzer) der Live-Instanz sind nicht im Git
  und müssen lokal neu hochgeladen bzw. angelegt werden.
- E-Mails gehen standardmäßig an Mailpit statt an echte Empfänger.
