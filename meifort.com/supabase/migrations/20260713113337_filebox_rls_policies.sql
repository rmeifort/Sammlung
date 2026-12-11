-- RLS Policies for filebox_permissions
CREATE POLICY "Users view own permission" ON public.filebox_permissions
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

CREATE POLICY "Admins view all permissions" ON public.filebox_permissions
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = (SELECT auth.uid()) AND is_admin = true));

CREATE POLICY "Admins insert permissions" ON public.filebox_permissions
  FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.profiles WHERE id = (SELECT auth.uid()) AND is_admin = true));

CREATE POLICY "Admins update permissions" ON public.filebox_permissions
  FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = (SELECT auth.uid()) AND is_admin = true))
  WITH CHECK (EXISTS (SELECT 1 FROM public.profiles WHERE id = (SELECT auth.uid()) AND is_admin = true));

CREATE POLICY "Admins delete permissions" ON public.filebox_permissions
  FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = (SELECT auth.uid()) AND is_admin = true));

-- RLS Policies for filebox_folders
CREATE POLICY "Users view own folders" ON public.filebox_folders
  FOR SELECT TO authenticated USING (owner_id = (SELECT auth.uid()));

CREATE POLICY "Users view shared folders" ON public.filebox_folders
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.filebox_shares WHERE item_type = 'folder' AND item_id = filebox_folders.id AND shared_with_id = (SELECT auth.uid())));

CREATE POLICY "Admins view all folders" ON public.filebox_folders
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = (SELECT auth.uid()) AND is_admin = true));

CREATE POLICY "Users insert own folders" ON public.filebox_folders
  FOR INSERT TO authenticated
  WITH CHECK (owner_id = (SELECT auth.uid()) AND EXISTS (SELECT 1 FROM public.filebox_permissions WHERE user_id = (SELECT auth.uid())));

CREATE POLICY "Users update own folders" ON public.filebox_folders
  FOR UPDATE TO authenticated
  USING (owner_id = (SELECT auth.uid()))
  WITH CHECK (owner_id = (SELECT auth.uid()));

CREATE POLICY "Users delete own folders" ON public.filebox_folders
  FOR DELETE TO authenticated USING (owner_id = (SELECT auth.uid()));

-- RLS Policies for filebox_files
CREATE POLICY "Users view own files" ON public.filebox_files
  FOR SELECT TO authenticated USING (owner_id = (SELECT auth.uid()));

CREATE POLICY "Users view shared files" ON public.filebox_files
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.filebox_shares WHERE ((item_type = 'file' AND item_id = filebox_files.id) OR (item_type = 'folder' AND item_id = filebox_files.folder_id)) AND shared_with_id = (SELECT auth.uid())));

CREATE POLICY "Admins view all files" ON public.filebox_files
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = (SELECT auth.uid()) AND is_admin = true));

CREATE POLICY "Users insert own files" ON public.filebox_files
  FOR INSERT TO authenticated
  WITH CHECK (owner_id = (SELECT auth.uid()) AND EXISTS (SELECT 1 FROM public.filebox_permissions WHERE user_id = (SELECT auth.uid())));

CREATE POLICY "Users update own files" ON public.filebox_files
  FOR UPDATE TO authenticated
  USING (owner_id = (SELECT auth.uid()))
  WITH CHECK (owner_id = (SELECT auth.uid()));

CREATE POLICY "Users delete own files" ON public.filebox_files
  FOR DELETE TO authenticated USING (owner_id = (SELECT auth.uid()));

-- RLS Policies for filebox_shares
CREATE POLICY "Users view own shares" ON public.filebox_shares
  FOR SELECT TO authenticated USING (owner_id = (SELECT auth.uid()));

CREATE POLICY "Users view received shares" ON public.filebox_shares
  FOR SELECT TO authenticated USING (shared_with_id = (SELECT auth.uid()));

CREATE POLICY "Admins view all shares" ON public.filebox_shares
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = (SELECT auth.uid()) AND is_admin = true));

CREATE POLICY "Users create shares for own items" ON public.filebox_shares
  FOR INSERT TO authenticated WITH CHECK (owner_id = (SELECT auth.uid()));

CREATE POLICY "Users update own shares" ON public.filebox_shares
  FOR UPDATE TO authenticated
  USING (owner_id = (SELECT auth.uid()))
  WITH CHECK (owner_id = (SELECT auth.uid()));

CREATE POLICY "Users delete own shares" ON public.filebox_shares
  FOR DELETE TO authenticated USING (owner_id = (SELECT auth.uid()));

-- Storage Bucket
INSERT INTO storage.buckets (id, name, public) VALUES ('filebox', 'filebox', false) ON CONFLICT (id) DO NOTHING;

-- Storage Policies
CREATE POLICY "Filebox upload" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'filebox' AND EXISTS (SELECT 1 FROM public.filebox_permissions WHERE user_id = (SELECT auth.uid())));

CREATE POLICY "Filebox view own" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'filebox' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);

CREATE POLICY "Filebox delete own" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'filebox' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);