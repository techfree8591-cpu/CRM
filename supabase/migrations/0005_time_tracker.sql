-- ============================================================
-- FREELANCER CRM - TIME TRACKER (Phase 6)
--
-- Enforces the single-active-timer invariant and stale-timer
-- auto-close on the EXISTING time_entries table (no schema
-- reshaping - the columns the app needs already exist).
--
--   1) Partial unique index: at most ONE running timer per user
--      (end_time IS NULL) - database-level guarantee, immune to
--      race conditions and multi-tab starts.
--   2) Stale-timer auto-close trigger: whenever a NEW running
--      timer is inserted, any running entry older than 12 hours
--      for that user is closed first (end_time = start + 12h,
--      duration_minutes = 720). This means an abandoned timer
--      can never block the user from starting a fresh one, and
--      mirrors the agreed "auto-stop after a cap" behaviour.
--   3) Composite range index for list/totals queries.
--
-- SAFE TO RUN MULTIPLE TIMES (idempotent): CREATE ... IF NOT
-- EXISTS, DROP + CREATE trigger (guarantees exact definition).
--
-- Run in the Supabase SQL Editor on project jzjhuocyxhgwtmnjxwct,
-- or: supabase db push
-- ============================================================

-- ============================================================
-- 1) ONE ACTIVE TIMER PER USER
-- ============================================================
CREATE UNIQUE INDEX IF NOT EXISTS idx_time_entries_single_active
  ON public.time_entries (user_id)
  WHERE end_time IS NULL;

-- ============================================================
-- 2) STALE-TIMER AUTO-CLOSE (12h cap)
-- ============================================================
CREATE OR REPLACE FUNCTION public.auto_close_stale_timers()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  -- Only relevant when a new running timer is being started.
  IF NEW.end_time IS NULL THEN
    UPDATE public.time_entries
    SET end_time = start_time + INTERVAL '12 hours',
        duration_minutes = 720
    WHERE user_id = NEW.user_id
      AND end_time IS NULL
      AND start_time < NOW() - INTERVAL '12 hours';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS auto_close_stale_timers_trigger ON public.time_entries;
CREATE TRIGGER auto_close_stale_timers_trigger
  BEFORE INSERT ON public.time_entries
  FOR EACH ROW EXECUTE FUNCTION public.auto_close_stale_timers();

-- ============================================================
-- 3) RANGE QUERY INDEX (list + totals)
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_time_entries_user_start_time
  ON public.time_entries (user_id, start_time DESC);

-- ============================================================
-- 4) REFRESH POSTGREST SCHEMA CACHE
-- ============================================================
NOTIFY pgrst, 'reload schema';
