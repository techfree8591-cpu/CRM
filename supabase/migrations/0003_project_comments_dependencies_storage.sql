-- ============================================================
-- FREELANCER CRM - PROJECT COMMENTS, DEPENDENCIES & STORAGE (Phase 3.3)
--
-- Adds the two tables Project Management needs that the initial
-- schema does not have:
--   * public.project_comments      (threaded project comments)
--   * public.project_dependencies  (project -> project dependencies)
--
-- Also creates the PRIVATE "project-documents" Storage bucket with
-- owner-folder RLS (mirrors migration 0002's client-documents).
--
-- SAFE TO RUN MULTIPLE TIMES (idempotent):
--   * CREATE TABLE IF NOT EXISTS - never drops or rebuilds
--   * DROP POLICY IF EXISTS + CREATE POLICY
--   * INSERT ... ON CONFLICT DO NOTHING for the bucket
--
-- Run in the Supabase SQL Editor on project jzjhuocyxhgwtmnjxwct,
-- or: supabase db push
-- ============================================================

-- ============================================================
-- 1) PROJECT COMMENTS
-- ============================================================
CREATE TABLE IF NOT EXISTS public.project_comments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_project_comments_project_id ON public.project_comments(project_id);
CREATE INDEX IF NOT EXISTS idx_project_comments_user_id ON public.project_comments(user_id);

ALTER TABLE public.project_comments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own project_comments" ON public.project_comments;
CREATE POLICY "Users can view own project_comments" ON public.project_comments
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own project_comments" ON public.project_comments;
CREATE POLICY "Users can insert own project_comments" ON public.project_comments
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own project_comments" ON public.project_comments;
CREATE POLICY "Users can update own project_comments" ON public.project_comments
  FOR UPDATE USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own project_comments" ON public.project_comments;
CREATE POLICY "Users can delete own project_comments" ON public.project_comments
  FOR DELETE USING (auth.uid() = user_id);

DROP TRIGGER IF EXISTS update_project_comments_updated_at ON public.project_comments;
CREATE TRIGGER update_project_comments_updated_at
  BEFORE UPDATE ON public.project_comments
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================
-- 2) PROJECT DEPENDENCIES
-- project_id            = the project that DEPENDS on another
-- depends_on_project_id = the project being depended upon
-- ============================================================
CREATE TABLE IF NOT EXISTS public.project_dependencies (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  depends_on_project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT project_dependencies_unique UNIQUE (project_id, depends_on_project_id),
  CONSTRAINT project_dependencies_no_self CHECK (project_id <> depends_on_project_id)
);

CREATE INDEX IF NOT EXISTS idx_project_dependencies_project_id ON public.project_dependencies(project_id);
CREATE INDEX IF NOT EXISTS idx_project_dependencies_depends_on ON public.project_dependencies(depends_on_project_id);
CREATE INDEX IF NOT EXISTS idx_project_dependencies_user_id ON public.project_dependencies(user_id);

ALTER TABLE public.project_dependencies ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own project_dependencies" ON public.project_dependencies;
CREATE POLICY "Users can view own project_dependencies" ON public.project_dependencies
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own project_dependencies" ON public.project_dependencies;
CREATE POLICY "Users can insert own project_dependencies" ON public.project_dependencies
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own project_dependencies" ON public.project_dependencies;
CREATE POLICY "Users can update own project_dependencies" ON public.project_dependencies
  FOR UPDATE USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own project_dependencies" ON public.project_dependencies;
CREATE POLICY "Users can delete own project_dependencies" ON public.project_dependencies
  FOR DELETE USING (auth.uid() = user_id);

-- ============================================================
-- 3) GRANTS for the two new tables
-- (0001's "GRANT ... ON ALL TABLES" was one-time; new tables
-- need explicit grants)
-- ============================================================
GRANT ALL ON TABLE public.project_comments, public.project_dependencies
  TO anon, authenticated, service_role;

-- ============================================================
-- 4) PROJECT-DOCUMENTS STORAGE BUCKET (private - signed URLs)
-- Mirrors migration 0002 (client-documents).
-- ============================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('project-documents', 'project-documents', false)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Project docs: users can view bucket" ON storage.buckets;
CREATE POLICY "Project docs: users can view bucket"
ON storage.buckets FOR SELECT
TO authenticated
USING (id = 'project-documents');

DROP POLICY IF EXISTS "Project docs: users can view own files" ON storage.objects;
CREATE POLICY "Project docs: users can view own files"
ON storage.objects FOR SELECT
TO authenticated
USING (bucket_id = 'project-documents' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "Project docs: users can upload own files" ON storage.objects;
CREATE POLICY "Project docs: users can upload own files"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'project-documents' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "Project docs: users can update own files" ON storage.objects;
CREATE POLICY "Project docs: users can update own files"
ON storage.objects FOR UPDATE
TO authenticated
USING (bucket_id = 'project-documents' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "Project docs: users can delete own files" ON storage.objects;
CREATE POLICY "Project docs: users can delete own files"
ON storage.objects FOR DELETE
TO authenticated
USING (bucket_id = 'project-documents' AND (storage.foldername(name))[1] = auth.uid()::text);

-- ============================================================
-- 5) REFRESH POSTGREST SCHEMA CACHE
-- ============================================================
NOTIFY pgrst, 'reload schema';
