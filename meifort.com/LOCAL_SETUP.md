# MEIFORT.com - Lokale Installation

## Aktueller Status

✅ **Supabase Local Stack läuft**
- API URL: http://127.0.0.1:54321
- Studio URL: http://127.0.0.1:54323
- Database: postgresql://postgres:postgres@127.0.0.1:54322/postgres

✅ **React Frontend läuft**
- Development Server: http://localhost:5173

✅ **Database Schema eingerichtet**
- 29 Migrationen angewendet
- Storage Buckets: photos (public), music (public), filebox (private)

## Erste Schritte

### 1. Benutzer registrieren

Gehe zu http://localhost:5173 und klicke auf "Login" oder "Register".

Oder nutze die Supabase Auth API direkt:
```bash
curl -X POST http://127.0.0.1:54321/auth/v1/signup \
  -H "Content-Type: application/json" \
  -d '{
    "email": "admin@meifort.com",
    "password": "dein-passwort",
    "options": {
      "data": {
        "full_name": "Admin User"
      }
    }
  }'
```

### 2. Admin-Rechte setzen

Nach der Registrierung, setze Admin-Rechte via SQL (über Supabase Studio oder psql):

```sql
-- Finde deine User-ID
SELECT id, email, created_at FROM auth.users WHERE email = 'admin@meifort.com';

-- Setze Admin-Flag im profiles table
UPDATE profiles 
SET is_admin = true, full_name = 'Admin User'
WHERE id = '<deine-user-id>';
```

### 3. Storage Buckets nutzen

- **Photos**: http://127.0.0.1:54321/storage/v1/object/public/photos/
- **Music**: http://127.0.0.1:54321/storage/v1/object/public/music/
- **Filebox**: Nur authentifiziert zugänglich

## Supabase Studio

Öffne http://127.0.0.1:54323 für:
- Database Explorer (Tabellen, Queries)
- Authentication (Users, Policies)
- Storage (Buckets, Files)
- API Documentation

## Wichtige URLs

| Service | URL |
|---------|-----|
| Frontend | http://localhost:5173 |
| Supabase API | http://127.0.0.1:54321 |
| Supabase Studio | http://127.0.0.1:54323 |
| REST Docs | http://127.0.0.1:54321/rest/v1/ |

## Start-Skripte

```bash
# Frontend starten
cd /Users/ralf_meifort/Sammlung/meifort.com
npm run dev

# Supabase starten (falls gestoppt)
supabase start

# Supabase Status prüfen
supabase status

# Supabase stoppen
supabase stop
```

## API Keys für lokale Entwicklung

Die Keys sind in `.env.local` konfiguriert:
- `VITE_SUPABASE_URL=http://127.0.0.1:54321`
- `VITE_SUPABASE_ANON_KEY` = `sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH`

## Datenbank-Tabellen

- `profiles` - Benutzer-Profile
- `photo_albums`, `photos` - Fotoalbum
- `music_albums`, `music_tracks` - Musik
- `filebox_files`, `filebox_folders` - Dateiablage
- `album_access_requests`, `music_access_requests` - Zugriffsanfragen
- `page_visits`, `section_views` - Analytics

## Probleme lösen

### Supabase nicht erreichbar
```bash
supabase stop
supabase start
```

### Database resetten
```bash
supabase db reset
```

### Migrationen neu anwenden
```bash
supabase db push --include-all
```

## Nächste Schritte

1. Benutzer registrieren via Frontend
2. Admin-Rechte setzen
3. Fotos/Musik hochladen
4. Zugriffsanfragen prüfen
5. Admin-Dashboard testen
