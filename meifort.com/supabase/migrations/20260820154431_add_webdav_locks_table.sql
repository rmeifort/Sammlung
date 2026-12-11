-- WebDAV Locks table for Windows Explorer compatibility
CREATE TABLE public.webdav_locks (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  resource_path TEXT NOT NULL,
  resource_type TEXT NOT NULL CHECK (resource_type IN ('file', 'folder')),
  resource_id UUID NOT NULL,
  user_id UUID REFERENCES auth.users NOT NULL,
  lock_token TEXT NOT NULL UNIQUE,
  lock_scope TEXT NOT NULL DEFAULT 'exclusive' CHECK (lock_scope IN ('exclusive', 'shared')),
  lock_type TEXT NOT NULL DEFAULT 'write' CHECK (lock_type IN ('write')),
  depth TEXT NOT NULL DEFAULT '0' CHECK (depth IN ('0', 'infinity')),
  timeout_seconds INTEGER NOT NULL DEFAULT 3600,
  owner_info TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT (now() + interval '1 hour')
);

-- Index for fast lookups
CREATE INDEX idx_webdav_locks_resource ON public.webdav_locks(resource_path);
CREATE INDEX idx_webdav_locks_user ON public.webdav_locks(user_id);
CREATE INDEX idx_webdav_locks_token ON public.webdav_locks(lock_token);
CREATE INDEX idx_webdav_locks_expires ON public.webdav_locks(expires_at);

-- RLS: Users can only see and manage their own locks
ALTER TABLE public.webdav_locks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own locks"
  ON public.webdav_locks
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can create own locks"
  ON public.webdav_locks
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can delete own locks"
  ON public.webdav_locks
  FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- Admin can view all locks (for debugging)
CREATE POLICY "Admins can view all locks"
  ON public.webdav_locks
  FOR SELECT
  TO authenticated
  USING (public.is_current_user_admin());