-- Filebox: Zugriffsrechte an die Oberfläche angleichen und Freigaben lesbar machen
--
-- 1. Die Oberfläche lässt Admins (admin_users) immer in die Filebox, die
--    Datenbank verlangte aber zusätzlich einen Eintrag in filebox_permissions.
--    Ohne diesen Eintrag scheiterten Ordner anlegen und Hochladen.
-- 2. Empfänger einer Freigabe sahen die Datei-Einträge, konnten die Dateien
--    aber nicht herunterladen (Storage erlaubte nur den eigenen Ordner).
-- 3. Aktivitätsprotokoll kennt die Aktion 'copy'.

CREATE OR REPLACE FUNCTION public.has_filebox_access()
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.filebox_permissions WHERE user_id = (SELECT auth.uid())
  ) OR EXISTS (
    SELECT 1 FROM public.admin_users WHERE user_id = (SELECT auth.uid())
  );
$$;

REVOKE ALL ON FUNCTION public.has_filebox_access() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_filebox_access() TO authenticated;

-- Ordner / Dateien anlegen
DROP POLICY IF EXISTS "Users insert own folders" ON public.filebox_folders;
CREATE POLICY "Users insert own folders" ON public.filebox_folders
  FOR INSERT TO authenticated
  WITH CHECK (owner_id = (SELECT auth.uid()) AND public.has_filebox_access());

DROP POLICY IF EXISTS "Users insert own files" ON public.filebox_files;
CREATE POLICY "Users insert own files" ON public.filebox_files
  FOR INSERT TO authenticated
  WITH CHECK (owner_id = (SELECT auth.uid()) AND public.has_filebox_access());

-- Storage-Upload in den eigenen Ordner
DROP POLICY IF EXISTS "Filebox upload with identity prefix" ON storage.objects;
CREATE POLICY "Filebox upload with identity prefix" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'filebox'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
    AND public.has_filebox_access()
  );

-- Lesezugriff auf freigegebene Dateien (direkt oder über den freigegebenen Ordner)
CREATE OR REPLACE FUNCTION public.can_read_shared_filebox_object(p_name text)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.filebox_files f
    JOIN public.filebox_shares s
      ON s.shared_with_id = (SELECT auth.uid())
     AND (s.expires_at IS NULL OR s.expires_at > now())
     AND (
       (s.item_type = 'file' AND s.item_id = f.id)
       OR (s.item_type = 'folder' AND s.item_id = f.folder_id)
     )
    WHERE f.file_path = p_name
      AND f.deleted_at IS NULL
  );
$$;

REVOKE ALL ON FUNCTION public.can_read_shared_filebox_object(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_read_shared_filebox_object(text) TO authenticated;

DROP POLICY IF EXISTS "Filebox view shared" ON storage.objects;
CREATE POLICY "Filebox view shared" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'filebox' AND public.can_read_shared_filebox_object(name));

-- Aktivitätsprotokoll: Aktion 'copy'
ALTER TABLE public.filebox_activity_log DROP CONSTRAINT IF EXISTS filebox_activity_log_action_check;
ALTER TABLE public.filebox_activity_log ADD CONSTRAINT filebox_activity_log_action_check
  CHECK (action = ANY (ARRAY[
    'upload', 'download', 'delete', 'restore', 'move', 'rename', 'copy',
    'share', 'unshare', 'create_folder', 'view'
  ]));

-- Schneller Namensabgleich (WebDAV löst Pfade über Namen auf)
CREATE INDEX IF NOT EXISTS idx_filebox_folders_owner_parent_name
  ON public.filebox_folders (owner_id, parent_id, name);
CREATE INDEX IF NOT EXISTS idx_filebox_files_owner_folder_name
  ON public.filebox_files (owner_id, folder_id, name);
CREATE INDEX IF NOT EXISTS idx_filebox_files_file_path
  ON public.filebox_files (file_path);
