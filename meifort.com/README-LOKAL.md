# MEIFORT.com - Lokale Installation

## ✅ Installation abgeschlossen

Die Website **www.meifort.com** wurde erfolgreich lokal reengineert und installiert.

### 🚀 Laufende Services

| Service | URL | Status |
|---------|-----|--------|
| **Frontend** | http://localhost:5173 | ✅ Läuft |
| **Supabase API** | http://127.0.0.1:54321 | ✅ Läuft |
| **Supabase Studio** | http://127.0.0.1:54323 | ✅ Läuft |
| **PostgreSQL** | postgresql://127.0.0.1:54322/postgres | ✅ Läuft |

### 📁 Projektstruktur

```
~/Sammlung/meifort.com/
├── src/                    # React Frontend (aus elegant-portfolio-album)
├── supabase/
│   ├── config.toml        # Supabase Konfiguration
│   └── migrations/        # 29 SQL-Migrationen
│       ├── 001_init_storage.sql
│       ├── 20260520091554_create_profiles_and_access_requests.sql
│       └── ... (27 weitere)
├── .env.local             # Lokale Supabase Keys
├── package.json           # 237 npm-Pakete
└── docker/
    └── docker-compose.yml # Production Stack (optional)
```

### 🗄️ Datenbank-Schema

**Tabellen:**
- `profiles` - Benutzer-Profile mit Admin-Flag
- `photo_albums`, `photos` - Fotoalbum
- `music_albums`, `music_tracks` - Musikbibliothek
- `filebox_files`, `filebox_folders` - Dateiablage
- `album_access_requests`, `music_access_requests` - Zugriffsanfragen
- `page_visits`, `section_views` - Analytics

**Storage Buckets:**
- `photos` (public) - Öffentliche Fotos
- `music` (public) - Öffentliche Musik
- `filebox` (private) - Geschützte Dateiablage

### 🔧 Tech Stack

**Frontend:**
- React 18 + TypeScript
- Vite (Build Tool)
- Tailwind CSS v4
- Supabase Client

**Backend (lokal):**
- Supabase Local Stack
- PostgreSQL 15
- Auth (Benutzerverwaltung)
- Storage (Dateiablage)
- Realtime (WebSocket)

### 📝 Nächste Schritte

1. **Website öffnen:** http://localhost:5173

2. **Benutzer registrieren:**
   - Klicke auf "Login" oder "Register"
   - Oder nutze Supabase Studio: http://127.0.0.1:54323/auth

3. **Admin-Rechte setzen:**
   ```sql
   -- Finde deine User-ID
   SELECT id, email FROM auth.users WHERE email = 'deine@email.com';
   
   -- Setze Admin-Flag
   UPDATE profiles 
   SET is_admin = true, full_name = 'Dein Name'
   WHERE id = '<deine-user-id>';
   ```

4. **Inhalt hochladen:**
   - Fotos: Über das Fotoalbum-Interface oder Storage API
   - Musik: Über die Musikbox oder Storage API
   - Dateien: Über die Filebox (nach Login)

### 🛠️ Start/Stop Commands

```bash
# Supabase Local Stack
supabase start          # Starten
supabase stop           # Stoppen
supabase status         # Status prüfen

# Frontend Entwicklungsserver
cd /Users/ralf_meifort/Sammlung/meifort.com
npm run dev             # Starten auf Port 5173
npm run build           # Production Build
npm run lint            # Code prüfen

# Datenbank
supabase db reset       # Datenbank komplett zurücksetzen
supabase db push        # Migrationen anwenden
```

### 🔐 API Keys (lokal)

In `.env.local` konfiguriert:
- `VITE_SUPABASE_URL=http://127.0.0.1:54321`
- `VITE_SUPABASE_ANON_KEY=sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH`

### 📚 Wichtige Links

- **Supabase Docs:** http://127.0.0.1:54321/rest/v1/
- **GraphQL:** http://127.0.0.1:54321/graphql/v1
- **Edge Functions:** http://127.0.0.1:54321/functions/v1

### 🐛 Probleme lösen

**Supabase nicht erreichbar?**
```bash
supabase stop
supabase start
```

**Frontend nicht erreichbar?**
```bash
cd /Users/ralf_meifort/Sammlung/meifort.com
npm run dev
```

**Datenbank resetten (alle Daten verloren!):**
```bash
supabase db reset
```

---

**Quellcode:** Original aus `~/Sammlung/elegant-portfolio-album`  
**Installation:** `/Users/ralf_meifort/Sammlung/meifort.com`  
**Datum:** 2026-12-11
