-- =============================================
-- FIX: Infinite recursion in profiles policies
-- Solution: Use a separate admin_users table
-- =============================================

-- 1. Drop all recursive policies on profiles
DROP POLICY IF EXISTS "Admin can read all profiles" ON public.profiles;
DROP POLICY IF EXISTS "Admin can update all profiles" ON public.profiles;

-- 2. Create admin_users table (simple lookup table)
CREATE TABLE IF NOT EXISTS public.admin_users (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS but allow public read (no sensitive data, just IDs)
ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;

-- Anyone can check if a user is admin (needed for policy checks)
CREATE POLICY "Anyone can read admin_users"
  ON public.admin_users FOR SELECT
  TO authenticated
  USING (true);

-- Only existing admins can modify admin_users (bootstrap via migration)
CREATE POLICY "Admins can insert admin_users"
  ON public.admin_users FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = (select auth.uid()))
  );

CREATE POLICY "Admins can delete admin_users"
  ON public.admin_users FOR DELETE
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = (select auth.uid()))
  );

-- 3. Insert the admin user (rmeifort@hotmail.com)
-- First, get the user_id from auth.users and insert into admin_users
INSERT INTO public.admin_users (user_id)
SELECT id FROM auth.users WHERE email = 'rmeifort@hotmail.com'
ON CONFLICT (user_id) DO NOTHING;

-- 4. Update the admin's profile to have full access
UPDATE public.profiles
SET is_admin = true, has_album_access = true
WHERE email = 'rmeifort@hotmail.com';

-- 5. Create NEW non-recursive policies on profiles
-- Admin can read all profiles (using admin_users table, NOT profiles)
CREATE POLICY "Admin can read all profiles v2"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (
    (select auth.uid()) = id
    OR EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = (select auth.uid()))
  );

-- Admin can update all profiles (using admin_users table)
CREATE POLICY "Admin can update all profiles v2"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (
    (select auth.uid()) = id
    OR EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = (select auth.uid()))
  )
  WITH CHECK (
    (select auth.uid()) = id
    OR EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = (select auth.uid()))
  );

-- 6. Update other policies to use admin_users instead of profiles for admin check

-- Drop and recreate album_access_requests policies
DROP POLICY IF EXISTS "Admin can read all access requests" ON public.album_access_requests;
DROP POLICY IF EXISTS "Admin can update access requests" ON public.album_access_requests;
DROP POLICY IF EXISTS "Admin can delete access requests" ON public.album_access_requests;

CREATE POLICY "Admin can read all access requests v2"
  ON public.album_access_requests FOR SELECT
  TO authenticated
  USING (
    (select auth.uid()) = user_id
    OR EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = (select auth.uid()))
  );

CREATE POLICY "Admin can update access requests v2"
  ON public.album_access_requests FOR UPDATE
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = (select auth.uid()))
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = (select auth.uid()))
  );

CREATE POLICY "Admin can delete access requests v2"
  ON public.album_access_requests FOR DELETE
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = (select auth.uid()))
  );

-- 7. Update photo_albums policies to use admin_users
DROP POLICY IF EXISTS "Admin can create albums" ON public.photo_albums;
DROP POLICY IF EXISTS "Admin can update albums" ON public.photo_albums;
DROP POLICY IF EXISTS "Admin can delete albums" ON public.photo_albums;

CREATE POLICY "Admin can create albums v2"
  ON public.photo_albums FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = (select auth.uid()))
  );

CREATE POLICY "Admin can update albums v2"
  ON public.photo_albums FOR UPDATE
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = (select auth.uid()))
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = (select auth.uid()))
  );

CREATE POLICY "Admin can delete albums v2"
  ON public.photo_albums FOR DELETE
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = (select auth.uid()))
  );

-- 8. Update photos policies to use admin_users
DROP POLICY IF EXISTS "Admin can delete any photo" ON public.photos;
DROP POLICY IF EXISTS "Admin can update photos" ON public.photos;
DROP POLICY IF EXISTS "Admin can insert photos" ON public.photos;

CREATE POLICY "Admin can insert photos v2"
  ON public.photos FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = (select auth.uid()))
  );

CREATE POLICY "Admin can update photos v2"
  ON public.photos FOR UPDATE
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = (select auth.uid()))
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = (select auth.uid()))
  );

CREATE POLICY "Admin can delete any photo v2"
  ON public.photos FOR DELETE
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = (select auth.uid()))
  );

-- 9. Update storage policies to use admin_users
DROP POLICY IF EXISTS "Admin can delete any storage object" ON storage.objects;

CREATE POLICY "Admin can delete any storage object v2"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'photos'
    AND EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = (select auth.uid()))
  );

-- Admin can also upload to storage
CREATE POLICY "Admin can upload to storage"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'photos'
    AND EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = (select auth.uid()))
  );

-- Admin can update storage objects
CREATE POLICY "Admin can update storage objects"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'photos'
    AND EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = (select auth.uid()))
  );