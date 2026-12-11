-- Create storage buckets (only if they don't exist)
INSERT INTO storage.buckets (id, name, public) VALUES
  ('photos', 'photos', true),
  ('music', 'music', true),
  ('filebox', 'filebox', false)
ON CONFLICT (id) DO NOTHING;

-- Set up storage policies for photos (public)
DROP POLICY IF EXISTS "Allow public read access" ON storage.objects;
CREATE POLICY "Allow public read access" ON storage.objects FOR SELECT USING (bucket_id = 'photos');

DROP POLICY IF EXISTS "Allow authenticated insert" ON storage.objects;
CREATE POLICY "Allow authenticated insert" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'photos' AND auth.role() = 'authenticated');

DROP POLICY IF EXISTS "Allow authenticated update" ON storage.objects;
CREATE POLICY "Allow authenticated update" ON storage.objects FOR UPDATE USING (bucket_id = 'photos' AND auth.role() = 'authenticated');

DROP POLICY IF EXISTS "Allow authenticated delete" ON storage.objects;
CREATE POLICY "Allow authenticated delete" ON storage.objects FOR DELETE USING (bucket_id = 'photos' AND auth.role() = 'authenticated');

-- Set up storage policies for music (public)
DROP POLICY IF EXISTS "Allow public read access music" ON storage.objects;
CREATE POLICY "Allow public read access music" ON storage.objects FOR SELECT USING (bucket_id = 'music');

DROP POLICY IF EXISTS "Allow authenticated insert music" ON storage.objects;
CREATE POLICY "Allow authenticated insert music" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'music' AND auth.role() = 'authenticated');

DROP POLICY IF EXISTS "Allow authenticated update music" ON storage.objects;
CREATE POLICY "Allow authenticated update music" ON storage.objects FOR UPDATE USING (bucket_id = 'music' AND auth.role() = 'authenticated');

DROP POLICY IF EXISTS "Allow authenticated delete music" ON storage.objects;
CREATE POLICY "Allow authenticated delete music" ON storage.objects FOR DELETE USING (bucket_id = 'music' AND auth.role() = 'authenticated');

-- Set up storage policies for filebox (private)
DROP POLICY IF EXISTS "Allow authenticated read filebox" ON storage.objects;
CREATE POLICY "Allow authenticated read filebox" ON storage.objects FOR SELECT USING (bucket_id = 'filebox' AND auth.role() = 'authenticated');

DROP POLICY IF EXISTS "Allow authenticated insert filebox" ON storage.objects;
CREATE POLICY "Allow authenticated insert filebox" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'filebox' AND auth.role() = 'authenticated');

DROP POLICY IF EXISTS "Allow authenticated update filebox" ON storage.objects;
CREATE POLICY "Allow authenticated update filebox" ON storage.objects FOR UPDATE USING (bucket_id = 'filebox' AND auth.role() = 'authenticated');

DROP POLICY IF EXISTS "Allow authenticated delete filebox" ON storage.objects;
CREATE POLICY "Allow authenticated delete filebox" ON storage.objects FOR DELETE USING (bucket_id = 'filebox' AND auth.role() = 'authenticated');
