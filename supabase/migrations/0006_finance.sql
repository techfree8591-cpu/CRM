-- ============================================================
-- FREELANCER CRM - FINANCE (Phase 7)
--
-- The invoices / invoice_items / expenses tables and their RLS
-- policies already exist (migration 0001) and match every column
-- the Finance module needs. This migration only adds:
--
--   1) Per-user UNIQUE invoice numbers (INV-0001, INV-0002, ...).
--      Uniqueness is scoped per user so two users can both have
--      INV-0001. The app auto-suggests the next number; this
--      index is the database-level guarantee (23505 on clash).
--   2) Query indexes for the aggregates the Finance page runs:
--      - paid_at window scans (revenue by month / by client / by
--        project, all on paid invoices)
--      - project-scoped income + expense breakdowns
--
-- SAFE TO RUN MULTIPLE TIMES (idempotent): CREATE ... IF NOT
-- EXISTS. Run in the Supabase SQL Editor on project
-- jzjhuocyxhgwtmnjxwct, or: supabase db push
-- ============================================================

-- ============================================================
-- 1) ONE UNIQUE INVOICE NUMBER PER USER
-- ============================================================
CREATE UNIQUE INDEX IF NOT EXISTS idx_invoices_user_number
  ON public.invoices (user_id, invoice_number);

-- ============================================================
-- 2) FINANCE AGGREGATE INDEXES
-- ============================================================
-- Revenue windows filter on paid_at + status = 'paid'.
CREATE INDEX IF NOT EXISTS idx_invoices_paid_at
  ON public.invoices (paid_at);

-- Project income / project expense breakdowns.
CREATE INDEX IF NOT EXISTS idx_invoices_project_id
  ON public.invoices (project_id);

CREATE INDEX IF NOT EXISTS idx_expenses_project_id
  ON public.expenses (project_id);

-- ============================================================
-- 3) PAID INVOICES ARE FINANCIAL HISTORY (LOCKED)
--    Database-level guarantee that a paid invoice can never be
--    edited or deleted — its amounts are a historical record.
-- ============================================================
CREATE OR REPLACE FUNCTION public.protect_paid_invoices()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.status = 'paid' THEN
    RAISE EXCEPTION 'Paid invoices are locked (financial history) and cannot be modified or deleted'
      USING ERRCODE = 'check_violation';
  END IF;
  -- CRITICAL: in a BEFORE DELETE trigger, NEW is NULL, and returning
  -- NULL SILENTLY ABORTS the delete. COALESCE(NEW, OLD) lets non-paid
  -- invoice deletes proceed (OLD is non-NULL in DELETE context) while
  -- updates still return the new row. (Fixed in migration 0007 for
  -- databases that already ran this file.)
  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS protect_paid_invoices_trigger ON public.invoices;
CREATE TRIGGER protect_paid_invoices_trigger
  BEFORE UPDATE OR DELETE ON public.invoices
  FOR EACH ROW EXECUTE FUNCTION public.protect_paid_invoices();

-- ============================================================
-- 4) REFRESH POSTGREST SCHEMA CACHE
-- ============================================================
NOTIFY pgrst, 'reload schema';
