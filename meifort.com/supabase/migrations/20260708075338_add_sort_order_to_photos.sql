-- Add sort_order column to photos table for custom ordering within albums
ALTER TABLE public.photos ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0;

-- Create index for efficient ordering queries
CREATE INDEX idx_photos_album_sort ON public.photos(album_id, sort_order);

-- Initialize sort_order based on created_at for existing photos
-- Each album's photos get sequential sort_order values
WITH ranked_photos AS (
  SELECT id, 
         ROW_NUMBER() OVER (PARTITION BY album_id ORDER BY created_at ASC) as new_order
  FROM public.photos
)
UPDATE public.photos
SET sort_order = ranked_photos.new_order
FROM ranked_photos
WHERE public.photos.id = ranked_photos.id;