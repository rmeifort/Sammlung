-- 1. Add soft delete (trash) support to files and folders
ALTER TABLE public.filebox_files ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMP WITH TIME ZONE DEFAULT NULL;
ALTER TABLE public.filebox_folders ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMP WITH TIME ZONE DEFAULT NULL;

CREATE INDEX IF NOT EXISTS idx_filebox_files_deleted_at ON public.filebox_files(deleted_at);
CREATE INDEX IF NOT EXISTS idx_filebox_folders_deleted_at ON public.filebox_folders(deleted_at);

-- 2. Add favorites table
CREATE TABLE IF NOT EXISTS public.filebox_favorites (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users NOT NULL,
  item_type TEXT NOT NULL CHECK (item_type IN ('file', 'folder')),
  item_id UUID NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_filebox_favorites_unique ON public.filebox_favorites(user_id, item_type, item_id);
CREATE INDEX IF NOT EXISTS idx_filebox_favorites_user ON public.filebox_favorites(user_id);

ALTER TABLE public.filebox_favorites ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own favorites" ON public.filebox_favorites
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can add own favorites" ON public.filebox_favorites
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can remove own favorites" ON public.filebox_favorites
  FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- 3. Add activity log table
CREATE TABLE IF NOT EXISTS public.filebox_activity_log (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('upload', 'download', 'delete', 'restore', 'move', 'rename', 'share', 'unshare', 'create_folder', 'view')),
  item_type TEXT NOT NULL CHECK (item_type IN ('file', 'folder')),
  item_id UUID NOT NULL,
  item_name TEXT NOT NULL,
  details JSONB DEFAULT '{}',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_filebox_activity_user ON public.filebox_activity_log(user_id);
CREATE INDEX IF NOT EXISTS idx_filebox_activity_created ON public.filebox_activity_log(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_filebox_activity_item ON public.filebox_activity_log(item_type, item_id);

ALTER TABLE public.filebox_activity_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own activity" ON public.filebox_activity_log
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can log own activity" ON public.filebox_activity_log
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

-- 4. Add expiration to shares
ALTER TABLE public.filebox_shares ADD COLUMN IF NOT EXISTS expires_at TIMESTAMP WITH TIME ZONE DEFAULT NULL;
ALTER TABLE public.filebox_shares ADD COLUMN IF NOT EXISTS download_count INTEGER DEFAULT 0;
ALTER TABLE public.filebox_shares ADD COLUMN IF NOT EXISTS max_downloads INTEGER DEFAULT NULL;

CREATE INDEX IF NOT EXISTS idx_filebox_shares_expires ON public.filebox_shares(expires_at);

-- 5. Add last_accessed tracking for "recently used"
ALTER TABLE public.filebox_files ADD COLUMN IF NOT EXISTS last_accessed_at TIMESTAMP WITH TIME ZONE DEFAULT NULL;
ALTER TABLE public.filebox_folders ADD COLUMN IF NOT EXISTS last_accessed_at TIMESTAMP WITH TIME ZONE DEFAULT NULL;

CREATE INDEX IF NOT EXISTS idx_filebox_files_last_accessed ON public.filebox_files(last_accessed_at DESC NULLS LAST);
CREATE INDEX IF NOT EXISTS idx_filebox_folders_last_accessed ON public.filebox_folders(last_accessed_at DESC NULLS LAST);