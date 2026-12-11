-- Add read column to contact_messages
ALTER TABLE public.contact_messages 
ADD COLUMN IF NOT EXISTS read BOOLEAN NOT NULL DEFAULT false;

-- Create index for unread messages
CREATE INDEX IF NOT EXISTS idx_contact_messages_read ON public.contact_messages(read);

-- Admin can read all contact messages
CREATE POLICY "Admin can read contact messages"
  ON public.contact_messages FOR SELECT
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = (select auth.uid()))
  );

-- Admin can update contact messages (mark as read)
CREATE POLICY "Admin can update contact messages"
  ON public.contact_messages FOR UPDATE
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = (select auth.uid()))
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = (select auth.uid()))
  );

-- Admin can delete contact messages
CREATE POLICY "Admin can delete contact messages"
  ON public.contact_messages FOR DELETE
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = (select auth.uid()))
  );