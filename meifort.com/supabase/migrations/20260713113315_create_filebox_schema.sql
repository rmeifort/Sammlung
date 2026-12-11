-- Filebox Complete Schema

-- 1. Permissions (Admin-controlled access)
CREATE TABLE IF NOT EXISTS public.filebox_permissions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL UNIQUE,
  granted_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  storage_limit_mb INTEGER NOT NULL DEFAULT 1024,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- 2. Folders
CREATE TABLE IF NOT EXISTS public.filebox_folders (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  parent_id UUID REFERENCES public.filebox_folders(id) ON DELETE CASCADE,
  owner_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- 3. Files
CREATE TABLE IF NOT EXISTS public.filebox_files (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  file_path TEXT NOT NULL,
  file_size INTEGER NOT NULL DEFAULT 0,
  mime_type TEXT,
  folder_id UUID REFERENCES public.filebox_folders(id) ON DELETE CASCADE,
  owner_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- 4. Shares
CREATE TABLE IF NOT EXISTS public.filebox_shares (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  item_type TEXT NOT NULL CHECK (item_type IN ('file', 'folder')),
  item_id UUID NOT NULL,
  owner_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  shared_with_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  permission TEXT NOT NULL CHECK (permission IN ('read', 'write', 'admin')) DEFAULT 'read',
  can_reshare BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(item_type, item_id, shared_with_id)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_filebox_permissions_user ON public.filebox_permissions(user_id);
CREATE INDEX IF NOT EXISTS idx_filebox_folders_owner ON public.filebox_folders(owner_id);
CREATE INDEX IF NOT EXISTS idx_filebox_folders_parent ON public.filebox_folders(parent_id);
CREATE INDEX IF NOT EXISTS idx_filebox_files_owner ON public.filebox_files(owner_id);
CREATE INDEX IF NOT EXISTS idx_filebox_files_folder ON public.filebox_files(folder_id);
CREATE INDEX IF NOT EXISTS idx_filebox_shares_owner ON public.filebox_shares(owner_id);
CREATE INDEX IF NOT EXISTS idx_filebox_shares_shared_with ON public.filebox_shares(shared_with_id);

-- Enable RLS
ALTER TABLE public.filebox_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.filebox_folders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.filebox_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.filebox_shares ENABLE ROW LEVEL SECURITY;