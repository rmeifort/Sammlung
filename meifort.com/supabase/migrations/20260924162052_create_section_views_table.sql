-- Section views tracking table
CREATE TABLE public.section_views (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  page_path TEXT NOT NULL,
  section_id TEXT NOT NULL,
  section_name TEXT NOT NULL,
  visitor_id TEXT NOT NULL,
  view_duration_ms INTEGER DEFAULT 0,
  scroll_depth INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.section_views ENABLE ROW LEVEL SECURITY;

-- Allow anyone to insert section views (anonymous tracking)
CREATE POLICY "Anyone can insert section views"
  ON public.section_views FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

-- Only authenticated users can select (for admin stats)
CREATE POLICY "Authenticated users can view section stats"
  ON public.section_views FOR SELECT
  TO authenticated
  USING (true);

-- Create indexes for efficient querying
CREATE INDEX section_views_page_path_idx ON public.section_views (page_path);
CREATE INDEX section_views_section_id_idx ON public.section_views (section_id);
CREATE INDEX section_views_created_at_idx ON public.section_views (created_at);