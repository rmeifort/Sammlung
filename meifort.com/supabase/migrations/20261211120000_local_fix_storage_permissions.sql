-- Korrektur für bestehende lokale Datenbanken:
-- Eine frühere Version von 000_init_storage.sql hat die Buckets `photos` und
-- `music` öffentlich gemacht und pauschale Policies angelegt, die JEDEM
-- angemeldeten Benutzer Lesen/Schreiben/Löschen in allen Buckets erlaubten.
-- Damit wären Album-Freigabe und Musik-Rechte wirkungslos.
-- Diese Migration stellt den Zustand der Produktion wieder her. Auf einer
-- frischen Datenbank ist sie ein No-op.

UPDATE storage.buckets SET public = false WHERE id IN ('photos', 'music', 'filebox');

DROP POLICY IF EXISTS "Allow public read access" ON storage.objects;
DROP POLICY IF EXISTS "Allow authenticated insert" ON storage.objects;
DROP POLICY IF EXISTS "Allow authenticated update" ON storage.objects;
DROP POLICY IF EXISTS "Allow authenticated delete" ON storage.objects;

DROP POLICY IF EXISTS "Allow public read access music" ON storage.objects;
DROP POLICY IF EXISTS "Allow authenticated insert music" ON storage.objects;
DROP POLICY IF EXISTS "Allow authenticated update music" ON storage.objects;
DROP POLICY IF EXISTS "Allow authenticated delete music" ON storage.objects;

DROP POLICY IF EXISTS "Allow authenticated read filebox" ON storage.objects;
DROP POLICY IF EXISTS "Allow authenticated insert filebox" ON storage.objects;
DROP POLICY IF EXISTS "Allow authenticated update filebox" ON storage.objects;
DROP POLICY IF EXISTS "Allow authenticated delete filebox" ON storage.objects;
