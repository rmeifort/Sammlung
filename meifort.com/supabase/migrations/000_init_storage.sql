-- Lokales Setup: Storage-Buckets vorab anlegen.
--
-- Die Buckets werden hier (statt in den späteren Migrationen) angelegt, damit
-- ein `supabase db reset` idempotent durchläuft. Sichtbarkeit wie in der
-- Produktion (elegant-portfolio-album): alle Buckets PRIVAT.
-- Die Zugriffsrechte (Album-Freigabe, Musik-Rechte, Filebox) kommen
-- ausschließlich aus den nachfolgenden Migrationen.
INSERT INTO storage.buckets (id, name, public) VALUES
  ('photos', 'photos', false),
  ('music', 'music', false),
  ('filebox', 'filebox', false)
ON CONFLICT (id) DO NOTHING;
