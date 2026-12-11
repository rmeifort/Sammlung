-- RLS-09: Fix reshare permission escalation with helper function

-- 1. Create helper function to check reshare permissions
CREATE OR REPLACE FUNCTION public.can_reshare_with_permission(
  p_item_type TEXT,
  p_item_id UUID,
  p_new_permission TEXT
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.filebox_shares existing
    WHERE existing.item_type = p_item_type
      AND existing.item_id = p_item_id
      AND existing.shared_with_id = (SELECT auth.uid())
      AND existing.can_reshare = true
      AND (
        (existing.permission = 'admin') OR
        (existing.permission = 'write' AND p_new_permission IN ('read', 'write')) OR
        (existing.permission = 'read' AND p_new_permission = 'read')
      )
  );
$$;

-- 2. Grant execute to authenticated users
GRANT EXECUTE ON FUNCTION public.can_reshare_with_permission(TEXT, UUID, TEXT) TO authenticated;

-- 3. Drop existing policies
DROP POLICY IF EXISTS "Users can create shares if they have reshare permission" ON public.filebox_shares;
DROP POLICY IF EXISTS "Users create shares for own items" ON public.filebox_shares;

-- 4. Create secure policy using helper
CREATE POLICY "Users can create shares with permission check" ON public.filebox_shares
  FOR INSERT TO authenticated
  WITH CHECK (
    owner_id = (SELECT auth.uid())
    OR public.can_reshare_with_permission(item_type, item_id, permission)
  );