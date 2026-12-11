-- Create page_visits table for tracking website statistics
CREATE TABLE IF NOT EXISTS public.page_visits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  page_path TEXT NOT NULL,
  visitor_id TEXT NOT NULL,
  user_agent TEXT,
  referrer TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.page_visits ENABLE ROW LEVEL SECURITY;

-- Anyone can insert visits (for tracking)
CREATE POLICY "Anyone can insert page visits"
  ON public.page_visits FOR INSERT
  TO authenticated, anon
  WITH CHECK (true);

-- Only admin can read visits
CREATE POLICY "Admin can read page visits"
  ON public.page_visits FOR SELECT
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = (select auth.uid()))
  );

-- Only admin can delete visits
CREATE POLICY "Admin can delete page visits"
  ON public.page_visits FOR DELETE
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = (select auth.uid()))
  );

-- Create indexes for common queries
CREATE INDEX idx_page_visits_created_at ON public.page_visits(created_at DESC);
CREATE INDEX idx_page_visits_page_path ON public.page_visits(page_path);
CREATE INDEX idx_page_visits_visitor_id ON public.page_visits(visitor_id);