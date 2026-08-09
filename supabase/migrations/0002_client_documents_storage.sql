-- ============================================================
-- FREELANCER CRM - CLIENT DOCUMENT STORAGE (Phase 3.2)
--
-- Creates a private Supabase Storage bucket for client documents
-- and applies RLS policies so each authenticated user can only
-- access files in their own folder (folder = auth.uid()).
--
-- SAFE TO RUN MULTIPLE TIMES (idempotent):
--   * INSERT ... ON CONFLICT DO NOTHING for the bucket
--   * DROP POLICY IF EXISTS + CREATE POLICY for each policy
--
-- Run in the Supabase SQL Editor on project jzjhuocyxhgwtmnjxwct,
-- or: supabase db push
-- ============================================================

-- ============================================================
-- 1) STORAGE BUCKET (private - files served via signed URLs)
-- ============================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('client-documents', 'client-documents', false)
ON CONFLICT (id) DO NOTHING;

-- ============================================================
-- 2) BUCKET ACCESS
-- Authenticated users may see the bucket metadata (needed to
-- list/upload); anonymous cannot.
-- ============================================================
DROP POLICY IF EXISTS "Client docs: users can view bucket" ON storage.buckets;
CREATE POLICY "Client docs: users can view bucket"
ON storage.buckets FOR SELECT
TO authenticated
USING (id = 'client-documents');

-- ============================================================
-- 3) OBJECT POLICIES (folder = user id => users only touch own files)
-- ============================================================

-- SELECT: read own files (needed for signed URL generation)
DROP POLICY IF EXISTS "Client docs: users can view own files" ON storage.objects;
CREATE POLICY "Client docs: users can view own files"
ON storage.objects FOR SELECT
TO authenticated
USING (bucket_id = 'client-documents' AND (storage.foldername(name))[1] = auth.uid()::text);

-- INSERT: upload into own folder
DROP POLICY IF EXISTS "Client docs: users can upload own files" ON storage.objects;
CREATE POLICY "Client docs: users can upload own files"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'client-documents' AND (storage.foldername(name))[1] = auth.uid()::text);

-- UPDATE: overwrite own files
DROP POLICY IF EXISTS "Client docs: users can update own files" ON storage.objects;
CREATE POLICY "Client docs: users can update own files"
ON storage.objects FOR UPDATE
TO authenticated
USING (bucket_id = 'client-documents' AND (storage.foldername(name))[1] = auth.uid()::text);

-- DELETE: remove own files
DROP POLICY IF EXISTS "Client docs: users can delete own files" ON storage.objects;
CREATE POLICY "Client docs: users can delete own files"
ON storage.objects FOR DELETE
TO authenticated
USING (bucket_id = 'client-documents' AND (storage.foldername(name))[1] = auth.uid()::text);

-- ============================================================
-- 4) REFRESH POSTGREST SCHEMA CACHE (harmless, keeps API fresh)
-- ============================================================
NOTIFY pgrst, 'reload schema';
