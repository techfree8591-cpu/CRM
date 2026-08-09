-- ============================================================
-- FREELANCER CRM - FIX PAID-INVOICE LOCK TRIGGER (Phase 7 hotfix)
--
-- ROOT CAUSE (discovered by verify-finance.mjs against the live
-- project): the protect_paid_invoices() trigger in migration 0006
-- ended with `RETURN NEW`. In PostgreSQL, a row-level BEFORE DELETE
-- trigger that returns NULL SILENTLY ABORTS the deletion (no
-- error). In a DELETE context NEW is always NULL, so:
--
--   * paid invoices   -> the IF OLD.status = 'paid' guard raised
--                        correctly (that test passed)
--   * NON-paid invoices -> fell through to RETURN NEW (NULL) and
--                        the delete was silently swallowed -> the
--                        browser's delete appeared to succeed but
--                        the row never disappeared, and client
--                        cascade deletes left orphaned invoices.
--
-- FIX: return COALESCE(NEW, OLD).
--   * UPDATE context: NEW is non-NULL -> update proceeds normally
--   * DELETE context: NEW is NULL -> OLD (non-NULL) -> delete
--     proceeds, exactly as intended for non-paid invoices.
--   * Paid invoices are still blocked by the RAISE EXCEPTION
--     guard, unchanged.
--
-- The trigger references the function by name, so CREATE OR
-- REPLACE FUNCTION updates it in place - no trigger recreation
-- needed. Idempotent (safe to run multiple times).
--
-- Run in the Supabase SQL Editor on project
-- jzjhuocyxhgwtmnjxwct, or: supabase db push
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
  RETURN COALESCE(NEW, OLD);
END;
$$;

-- ============================================================
-- REFRESH POSTGREST SCHEMA CACHE
-- ============================================================
NOTIFY pgrst, 'reload schema';
