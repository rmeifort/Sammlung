-- Private Kontaktdaten (Adresse, Telefon, Geburtsdatum) und der Lebenslauf als PDF
-- sind nur für angemeldete Besucher sichtbar. Die Werte stehen bewusst NICHT in dieser
-- Migration (das Repository ist öffentlich), sondern werden direkt in der Datenbank gepflegt
-- (siehe README, Abschnitt "Private Kontaktdaten").

CREATE TABLE IF NOT EXISTS public.private_contact (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  street text,
  postal_code text,
  city text,
  phone_display text,
  phone_intl text,
  birth_date text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.private_contact ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.private_contact FROM anon;
REVOKE ALL ON public.private_contact FROM PUBLIC;
GRANT SELECT ON public.private_contact TO authenticated;
GRANT UPDATE, INSERT ON public.private_contact TO authenticated;

DROP POLICY IF EXISTS "Angemeldete lesen private Kontaktdaten" ON public.private_contact;
CREATE POLICY "Angemeldete lesen private Kontaktdaten" ON public.private_contact
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Admins pflegen private Kontaktdaten" ON public.private_contact;
CREATE POLICY "Admins pflegen private Kontaktdaten" ON public.private_contact
  FOR UPDATE TO authenticated
  USING ((SELECT public.is_current_user_admin()))
  WITH CHECK ((SELECT public.is_current_user_admin()));

DROP POLICY IF EXISTS "Admins legen private Kontaktdaten an" ON public.private_contact;
CREATE POLICY "Admins legen private Kontaktdaten an" ON public.private_contact
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.is_current_user_admin()));

-- Privater Speicher für Dokumente (Lebenslauf.pdf): lesen nur angemeldet, ändern nur Admins
INSERT INTO storage.buckets (id, name, public)
VALUES ('documents', 'documents', false)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Documents lesen angemeldet" ON storage.objects;
CREATE POLICY "Documents lesen angemeldet" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'documents');

DROP POLICY IF EXISTS "Documents hochladen Admin" ON storage.objects;
CREATE POLICY "Documents hochladen Admin" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'documents' AND (SELECT public.is_current_user_admin()));

DROP POLICY IF EXISTS "Documents ändern Admin" ON storage.objects;
CREATE POLICY "Documents ändern Admin" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'documents' AND (SELECT public.is_current_user_admin()));

DROP POLICY IF EXISTS "Documents löschen Admin" ON storage.objects;
CREATE POLICY "Documents löschen Admin" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'documents' AND (SELECT public.is_current_user_admin()));

-- Fotoalben: Zeitraum (freier Text, z. B. "Mai 2026"), Ort und Bildausschnitt des Titelbilds
ALTER TABLE public.photo_albums ADD COLUMN IF NOT EXISTS period text;
ALTER TABLE public.photo_albums ADD COLUMN IF NOT EXISTS location text;
ALTER TABLE public.photo_albums ADD COLUMN IF NOT EXISTS cover_position text NOT NULL DEFAULT 'center'
  CHECK (cover_position IN ('top', 'center', 'bottom'));
