# MEIFORT Portfolio - Setup Anleitung

## ✅ Bereits erledigt

- [x] Projektstruktur aus `elegant-portfolio-album` kopiert
- [x] Abhängigkeiten installiert (237 packages)
- [x] Entwicklungsserver läuft auf http://localhost:5173
- [x] README.md erstellt
- [x] Docker-Konfiguration vorbereitet
- [x] .env.local mit lokalen Supabase-Defaults

## 📋 Nächste Schritte

### 1. Supabase einrichten (WÄHLE EINE OPTION)

#### Option A: Supabase Cloud (Empfohlen)

```bash
# 1. Projekt erstellen
# Gehe zu https://supabase.com und erstelle ein neues Projekt

# 2. Konfiguration
cd /Users/ralf_meifort/Sammlung/meifort.com
nano .env.local

# Ersetze die Werte mit deinen Daten:
# VITE_SUPABASE_URL=https://deine-project.supabase.co
# VITE_SUPABASE_ANON_KEY=deine-anon-key

# 3. Migrations anwenden
npx supabase db push
```

#### Option B: Lokale Supabase

```bash
# 1. Supabase CLI installieren
npm install -g supabase

# 2. Lokale Instanz starten
npx supabase start

# 3. Login
npx supabase login

# 4. Migrations anwenden
npx supabase db push
```

### 2. Storage Buckets erstellen

In Supabase Dashboard > Storage:

```
- photos (public: false)
- music (public: false)  
- filebox (public: false)
```

Oder über SQL:

```sql
INSERT INTO storage.buckets (id, name, public) VALUES
  ('photos', 'photos', false),
  ('music', 'music', false),
  ('filebox', 'filebox', false);
```

### 3. Admin-Konto erstellen

```sql
-- Nach der ersten Registrierung, setze dich zum Admin:
UPDATE profiles 
SET is_admin = true 
WHERE email = 'deine@email.com';
```

### 4. Testen

1. Öffne http://localhost:5173
2. Registriere ein Konto unter `/anmelden`
3. Richte Admin-Zugang ein (siehe Schritt 3)
4. Teste die geschützten Bereiche:
   - `/fotoalbum` - Zugriffsanfrage stellen
   - `/musikbox` - Zugriffsanfrage stellen
   - `/admin` - Admin-Dashboard

## 📁 Projektstruktur

```
meifort.com/
├── src/
│   ├── components/       # React Komponenten
│   │   ├── Admin/       # Admin-Panel Komponenten
│   │   ├── MusicBox/    # Musik-Player Komponenten
│   │   ├── PhotoAlbum/  # Fotoalbum-Komponenten
│   │   └── Filebox/     # Dateiablage-Komponenten
│   ├── pages/           # Seiten-Komponenten
│   │   ├── Index.tsx    # Homepage
│   │   ├── Resume.tsx   # Lebenslauf
│   │   ├── PhotoAlbum.tsx
│   │   ├── MusicBox.tsx
│   │   ├── Filebox.tsx
│   │   ├── Contact.tsx
│   │   ├── Auth.tsx     # Login/Registrierung
│   │   └── Admin.tsx    # Admin-Dashboard
│   ├── contexts/        # React Contexts (Auth, Music)
│   ├── hooks/           # Custom Hooks
│   └── integrations/
│       └── supabase/    # Supabase Client & Types
├── supabase/
│   ├── migrations/      # Datenbank-Migrations (29 Dateien)
│   └── functions/       # Edge Functions
├── docker/
│   └── docker-compose.yml
├── public/              # Statische Dateien
└── .env.local           # Konfiguration
```

## 🔧 Entwicklung

```bash
# Server starten
npm run dev

# Build für Produktion
npm run build

# Preview Build
npm run preview

# Linting
npm run lint

# Type-Check
npx tsc --noEmit
```

## 🐛 Bekannte Issues

### Supabase Client ist null

Wenn `supabase` in `client.ts` null zurückgibt:
- `.env.local` prüfen
- Variablen müssen `VITE_` Prefix haben
- Server neu starten nach `.env` Änderungen

### CORS Errors

- Lokale Supabase: http://localhost:54323
- Cloud Supabase: https://deine-project.supabase.co
- In Supabase Dashboard > API > URL konfigurieren

### RLS Policies

RLS (Row Level Security) ist standardmäßig aktiviert.
Policies werden durch Migrations automatisch eingerichtet.

## 📊 Datenbank-Tabellen

- `profiles` - Benutzerprofile
- `album_access_requests` - Fotoalbum-Zugriffsanfragen
- `music_access_requests` - Musikbox-Zugriffsanfragen  
- `music_permissions` - Musik-Berechtigungen
- `photo_albums`, `photos` - Fotoalbum
- `music_albums`, `music_tracks` - Musik
- `contact_messages` - Kontaktformular
- `filebox_*` - Dateiablage
- `page_visits`, `section_views` - Analytics

## 🎨 Features

- **Dark Mode** - Automatisch basierend auf System
- **Responsive Design** - Mobile-first
- **Auth-geschützte Bereiche** - Supabase Auth
- **Upload-Funktionen** - Bilder, Musik, Dateien
- **Admin-Dashboard** - Vollständiges Management
- **Analytics** - Seiten- und Sektions-Tracking

## 📞 Support

Bei Problemen:
1. Checke `npm run lint` für Fehler
2. Checke Browser Console für Fehler
3. Prüfe Supabase Logs (Dashboard > Logs)
4. Stelle sicher dass Migrations angewendet wurden
