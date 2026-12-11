# MEIFORT Website - Lokale Installation

Lokale Nachbildung der Website meifort.com mit allen Bereichen:
- **Homepage** - Öffentliche Startseite
- **Lebenslauf** - Beruflicher Werdegang
- **Kontakt** - Kontaktformular
- **Fotoalbum** - Login-geschützt
- **Musikbox** - Login-geschützt
- **Filebox** - Login-geschützt
- **Admin Dashboard** - Admin-Auswertungen (login-geschützt)

## Technologie-Stack

- **Frontend**: HTML5, CSS3, Vanilla JavaScript
- **Backend**: Python Flask
- **Datenbank**: SQLite
- **Server**: Docker + Nginx

## Schnellstart mit Docker

### 1. Docker Compose starten

```bash
cd ~/Sammlung/MEIFORT
docker-compose up -d
```

Die Website ist dann unter http://localhost:8080 erreichbar.

### 2. Backend-Entwicklungsserver (optional)

Für die Entwicklung kannst du das Backend separat starten:

```bash
cd backend
pip install -r requirements.txt
python app.py
```

Das Backend läuft dann unter http://localhost:5000

## Manuelles Starten (ohne Docker)

### 1. Backend installieren und starten

```bash
cd ~/Sammlung/MEIFORT/backend
pip3 install -r requirements.txt
python3 app.py
```

### 2. Frontend starten

```bash
cd ~/Sammlung/MEIFORT/frontend
python3 -m http.server 8080
```

Oder mit einem anderen Webserver deiner Wahl.

## Login-Daten

Nach der ersten Installation musst du einen Admin-Benutzer anlegen.

### Admin-Benutzer anlegen

```bash
cd ~/Sammlung/MEIFORT/backend
python3 -c "
import sqlite3
import hashlib

conn = sqlite3.connect('/data/site.db')
c = conn.cursor()

username = 'admin'
password = 'dein-passwort'  # Ändere dies!
password_hash = hashlib.sha256(password.encode()).hexdigest()

c.execute('INSERT INTO users (username, password_hash, email) VALUES (?, ?, ?)',
          (username, password_hash, 'admin@meifort.com'))
conn.commit()
conn.close()
print('Admin-Benutzer angelegt')
"
```

## Verzeichnisstruktur

```
MEIFORT/
├── frontend/           # Statische Dateien
│   ├── index.html      # Homepage
│   ├── lebenslauf.html # Lebenslauf
│   ├── kontakt.html    # Kontaktformular
│   ├── anmelden.html   # Login-Seite
│   ├── fotoalbum.html  # Geschützter Bereich
│   ├── musikbox.html   # Geschützter Bereich
│   ├── filebox.html    # Geschützter Bereich
│   ├── admin.html      # Admin Dashboard
│   ├── css/
│   │   └── style.css
│   └── js/
│       └── app.js
├── backend/            # Flask API
│   ├── app.py          # Hauptanwendung
│   ├── requirements.txt
│   └── Dockerfile
├── docker/             # Docker-Konfiguration
│   ├── docker-compose.yml
│   └── nginx.conf
├── data/               # Datenbank & Uploads
│   └── uploads/        # Hochgeladene Dateien
└── README.md
```

## API-Endpunkte

### Authentication
- `POST /api/login` - Benutzer anmelden
- `POST /api/logout` - Benutzer abmelden
- `GET /api/user` - Aktueller Benutzerstatus

### Daten
- `GET /api/photos` - Fotos auflisten
- `POST /api/photos` - Foto hochladen
- `GET /api/music` - Musik auflisten
- `GET /api/files` - Dateien auflisten

### Admin
- `GET /api/admin/stats` - Statistik
- `GET /api/admin/logs` - Aktivitäts-Logs

## Anpassungen

### Design anpassen

Bearbeite `frontend/css/style.css`:

```css
:root {
    --background: #0a0a0a;    /* Hintergrund */
    --surface: #1a1a1a;        /* Karten-Hintergrund */
    --primary: #8b5cf6;        /* Akzentfarbe */
    --text: #ffffff;           /* Textfarbe */
    --text-muted: #a1a1aa;     /* Muted Text */
    --border: #27272a;         /* Rahmen */
}
```

### Inhalte anpassen

Bearbeite die HTML-Dateien im `frontend/` Verzeichnis.

## Produktion

Vor dem Einsatz in Produktion:

1. `SECRET_KEY` in der Backend-Konfiguration ändern
2. HTTPS konfigurieren
3. Passwort-Hashing auf bcrypt oder argon2 upgraden
4. Rate-Limiting für Login aktivieren
5. Regelmäßige Backups der Datenbank

## Lizenz

© 2026 Ralf Meifort. Alle Rechte vorbehalten.
