-- WebDAV tokens table for secure access
CREATE TABLE public.webdav_tokens (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users NOT NULL UNIQUE,
  token TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  last_used_at TIMESTAMP WITH TIME ZONE,
  is_active BOOLEAN NOT NULL DEFAULT true
);

-- Index for token lookup
CREATE INDEX idx_webdav_tokens_token ON public.webdav_tokens(token);
CREATE INDEX idx_webdav_tokens_user_id ON public.webdav_tokens(user_id);

-- Enable RLS
ALTER TABLE public.webdav_tokens ENABLE ROW LEVEL SECURITY;

-- Users can only see and manage their own tokens
CREATE POLICY "Users can view own tokens"
  ON public.webdav_tokens
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can create own tokens"
  ON public.webdav_tokens
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can update own tokens"
  ON public.webdav_tokens
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can delete own tokens"
  ON public.webdav_tokens
  FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);