-- ============================================================
-- FREELANCER CRM - CALENDAR: TASK LINKS & RECURRENCE (Phase 5)
--
-- Extends calendar_events for the Calendar & Time Blocking phase:
--   * task_id / milestone_id FKs so a time block can target a
--     specific task or milestone
--   * recurrence columns (is_recurring, recurring_interval,
--     recurring_end_date) so recurring events auto-create their
--     next occurrence on completion (mirrors the Tasks module)
--
-- SAFE TO RUN MULTIPLE TIMES (idempotent):
--   * ADD COLUMN IF NOT EXISTS - never errors on re-run
--   * CREATE INDEX IF NOT EXISTS
--
-- Run in the Supabase SQL Editor on project jzjhuocyxhgwtmnjxwct,
-- or: supabase db push
-- ============================================================

-- ============================================================
-- 1) TASK / MILESTONE LINKS
-- ============================================================
ALTER TABLE public.calendar_events
  ADD COLUMN IF NOT EXISTS task_id UUID REFERENCES public.tasks(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS milestone_id UUID REFERENCES public.milestones(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_calendar_events_task_id ON public.calendar_events(task_id);
CREATE INDEX IF NOT EXISTS idx_calendar_events_milestone_id ON public.calendar_events(milestone_id);

-- ============================================================
-- 2) RECURRENCE
-- recurring_interval: daily / weekly / monthly (NULL = one-off)
-- recurring_end_date : optional last date to keep generating
-- recurring_base_id  : id of the ORIGINAL event in the series. Every
--                      generated occurrence copies it, so the series
--                      survives title edits and is immune to duplicate
--                      creation even when two series share a title.
-- ============================================================
ALTER TABLE public.calendar_events
  ADD COLUMN IF NOT EXISTS is_recurring BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS recurring_interval TEXT CHECK (recurring_interval IN ('daily', 'weekly', 'monthly')),
  ADD COLUMN IF NOT EXISTS recurring_end_date DATE,
  ADD COLUMN IF NOT EXISTS recurring_base_id UUID REFERENCES public.calendar_events(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_calendar_events_recurring ON public.calendar_events(is_recurring, recurring_interval);
CREATE INDEX IF NOT EXISTS idx_calendar_events_recurring_base ON public.calendar_events(recurring_base_id);

-- ============================================================
-- 3) REFRESH POSTGREST SCHEMA CACHE
-- ============================================================
NOTIFY pgrst, 'reload schema';
