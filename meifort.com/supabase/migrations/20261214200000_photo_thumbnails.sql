-- Vorschaubilder für das Fotoalbum: Pfad im Bucket "photos" (neben dem Foto, <name>.thumb.jpg).
-- NULL bei älteren Fotos – dann zeigt die Website das Original.
ALTER TABLE public.photos ADD COLUMN IF NOT EXISTS thumb_path text;
