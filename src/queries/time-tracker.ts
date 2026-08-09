import { createClient } from '@/lib/supabase/client';
import { logActivity } from '@/lib/activity';
import {
  startOfDayInTimeZone,
  startOfMonthInTimeZone,
  startOfWeekInTimeZone,
  zonedDateTimeToUtc,
} from '@/lib/timezone';
import type { Activity, TimeEntry, TimeEntryWithRelations } from '@/types/database';
import type { TimeEntryFormData, TimerStartFormData } from '@/validations/time-entry';

const supabase = createClient();

/** Stale-timer cap (minutes) — matches the migration 0005 trigger. */
export const STALE_TIMER_CAP_MINUTES = 12 * 60;

// ============================================================
// ACTIVE TIMER
// ============================================================

interface EntryJoinRow {
  projects?: { id: string; name: string; status: string; client_id: string | null } | Array<{
    id: string;
    name: string;
    status: string;
    client_id: string | null;
  }> | null;
  tasks?: { id: string; title: string; status: string; project_id: string | null } | Array<{
    id: string;
    title: string;
    status: string;
    project_id: string | null;
  }> | null;
}

function normalizeEntry(row: Record<string, unknown> & TimeEntry): TimeEntryWithRelations {
  const joins = row as EntryJoinRow;
  const project = Array.isArray(joins.projects) ? joins.projects[0] : joins.projects;
  const task = Array.isArray(joins.tasks) ? joins.tasks[0] : joins.tasks;

  const rest: Record<string, unknown> = { ...row };
  delete rest.projects;
  delete rest.tasks;

  return {
    ...rest,
    project: project ?? null,
    task: task ?? null,
  } as TimeEntryWithRelations;
}

const ENTRY_SELECT = '*, projects ( id, name, status, client_id ), tasks ( id, title, status, project_id )';

/** The single running timer for the user (end_time IS NULL), if any. */
export async function fetchActiveTimer(): Promise<TimeEntryWithRelations | null> {
  const { data, error } = await supabase
    .from('time_entries')
    .select(ENTRY_SELECT)
    .is('end_time', null)
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error('Error fetching active timer:', error);
    throw new Error(error.message);
  }

  return data ? normalizeEntry(data) : null;
}

// ============================================================
// LIST (range-scoped with project/task joins)
// ============================================================

export async function fetchTimeEntries(params: {
  start: string;
  end: string;
  projectId?: string;
  query?: string;
}): Promise<TimeEntryWithRelations[]> {
  let query = supabase
    .from('time_entries')
    .select(ENTRY_SELECT)
    .gte('start_time', params.start)
    .lte('start_time', params.end)
    .order('start_time', { ascending: false })
    .limit(500);

  if (params.projectId) query = query.eq('project_id', params.projectId);
  if (params.query) query = query.ilike('description', `%${params.query}%`);

  const { data, error } = await query;

  if (error) {
    console.error('Error fetching time entries:', error);
    throw new Error(error.message);
  }

  return (data || []).map(normalizeEntry);
}

// ============================================================
// TOTALS (today / this week / this month, in the user's timezone)
// ============================================================

export interface TimeTotals {
  today: number; // minutes
  week: number; // minutes
  month: number; // minutes
}

export async function fetchTimeTotals(timeZone: string): Promise<TimeTotals> {
  const now = new Date();
  const todayStart = startOfDayInTimeZone(now, timeZone);
  const weekStart = startOfWeekInTimeZone(now, timeZone, 1);
  const monthStart = startOfMonthInTimeZone(now, timeZone);

  // Fetch everything since the month start; bucket locally per timezone.
  const { data, error } = await supabase
    .from('time_entries')
    .select('id, start_time, end_time, duration_minutes')
    .gte('start_time', monthStart.toISOString());

  if (error) {
    console.error('Error fetching time totals:', error);
    throw new Error(error.message);
  }

  let today = 0;
  let week = 0;
  let month = 0;

  for (const entry of data || []) {
    const minutes = Number(entry.duration_minutes) || 0;
    if (!minutes) continue;
    const start = new Date(entry.start_time).getTime();
    if (start >= todayStart.getTime()) today += minutes;
    if (start >= weekStart.getTime()) week += minutes;
    month += minutes; // all fetched rows are >= monthStart
  }

  return { today, week, month };
}

// ============================================================
// MUTATIONS
// ============================================================

/** Resolve the effective hourly rate: explicit > linked project > null. */
async function resolveHourlyRate(
  projectId: string | null | undefined,
  explicit: string | null | undefined
): Promise<number | null> {
  if (explicit && explicit.trim() !== '') {
    const parsed = parseFloat(explicit);
    return Number.isFinite(parsed) ? parsed : null;
  }
  if (!projectId) return null;
  const { data, error } = await supabase
    .from('projects')
    .select('hourly_rate')
    .eq('id', projectId)
    .maybeSingle();
  if (error) {
    console.warn('Could not resolve project hourly rate:', error);
    return null;
  }
  return data?.hourly_rate ?? null;
}

/**
 * Start the live timer. The partial unique index (migration 0005)
 * guarantees at most one running entry per user; a 23505 violation
 * means a fresh timer is already running.
 */
export async function startTimer(input: TimerStartFormData): Promise<TimeEntryWithRelations> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  const hourlyRate = await resolveHourlyRate(input.project_id || null, input.hourly_rate);

  const { data, error } = await supabase
    .from('time_entries')
    .insert({
      user_id: user.id,
      project_id: input.project_id || null,
      task_id: input.task_id || null,
      description: input.description || null,
      start_time: new Date().toISOString(),
      end_time: null,
      duration_minutes: null,
      is_billable: input.is_billable,
      hourly_rate: hourlyRate,
    })
    .select(ENTRY_SELECT)
    .single();

  if (error) {
    if (error.code === '23505') {
      throw new Error('You already have an active timer running.');
    }
    console.error('Error starting timer:', error);
    throw new Error(error.message);
  }

  const entry = normalizeEntry(data);
  void logActivity({
    entityType: 'time_entry',
    entityId: entry.id,
    action: 'started',
    description: `Started timer${entry.description ? `: ${entry.description}` : ''}`,
    metadata: {
      entry_id: entry.id,
      project_id: entry.project_id,
      task_id: entry.task_id,
      description: entry.description,
    },
  });

  return entry;
}

/**
 * Stop the running timer, capping elapsed time at the stale cap so an
 * abandoned timer can never produce an absurd duration.
 */
export async function stopTimer(entry: TimeEntry): Promise<TimeEntry> {
  const start = new Date(entry.start_time).getTime();
  const elapsedMinutes = Math.max(1, Math.round((Date.now() - start) / 60_000));
  const duration = Math.min(elapsedMinutes, STALE_TIMER_CAP_MINUTES);
  const endTime = new Date(start + duration * 60_000).toISOString();

  const { data, error } = await supabase
    .from('time_entries')
    .update({
      end_time: endTime,
      duration_minutes: duration,
    })
    .eq('id', entry.id)
    .select()
    .single();

  if (error) {
    console.error('Error stopping timer:', error);
    throw new Error(error.message);
  }

  void logActivity({
    entityType: 'time_entry',
    entityId: entry.id,
    action: 'stopped',
    description: `Stopped timer${entry.description ? `: ${entry.description}` : ''} (${duration} min)`,
    metadata: { entry_id: entry.id, duration_minutes: duration },
  });

  return data as TimeEntry;
}

/** Discard a running timer without saving it. */
export async function discardTimer(entry: TimeEntry): Promise<void> {
  const { error } = await supabase.from('time_entries').delete().eq('id', entry.id);

  if (error) {
    console.error('Error discarding timer:', error);
    throw new Error(error.message);
  }

  void logActivity({
    entityType: 'time_entry',
    entityId: entry.id,
    action: 'discarded',
    description: `Discarded timer${entry.description ? `: ${entry.description}` : ''}`,
    metadata: { entry_id: entry.id },
  });
}

/** Create a manual time entry (date + start time + duration, in the user's timezone). */
export async function createTimeEntry(
  input: TimeEntryFormData,
  timeZone: string
): Promise<TimeEntry> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  const startTime = zonedDateTimeToUtc(input.date, input.start_time, timeZone);
  const duration = Number(input.duration_minutes);
  const endTime = new Date(startTime.getTime() + duration * 60_000);
  const hourlyRate = await resolveHourlyRate(input.project_id || null, input.hourly_rate);

  const { data, error } = await supabase
    .from('time_entries')
    .insert({
      user_id: user.id,
      project_id: input.project_id || null,
      task_id: input.task_id || null,
      description: input.description || null,
      start_time: startTime.toISOString(),
      end_time: endTime.toISOString(),
      duration_minutes: duration,
      is_billable: input.is_billable,
      hourly_rate: hourlyRate,
    })
    .select()
    .single();

  if (error) {
    console.error('Error creating time entry:', error);
    throw new Error(error.message);
  }

  void logActivity({
    entityType: 'time_entry',
    entityId: data.id,
    action: 'created',
    description: `Logged ${duration} min${input.description ? `: ${input.description}` : ''}`,
    metadata: {
      entry_id: data.id,
      project_id: data.project_id,
      task_id: data.task_id,
      duration_minutes: duration,
    },
  });

  return data as TimeEntry;
}

/** Update a time entry (times, duration, links, billability). */
export async function updateTimeEntry(
  id: string,
  input: TimeEntryFormData,
  timeZone: string
): Promise<TimeEntry> {
  const startTime = zonedDateTimeToUtc(input.date, input.start_time, timeZone);
  const duration = Number(input.duration_minutes);
  const endTime = new Date(startTime.getTime() + duration * 60_000);
  const hourlyRate = await resolveHourlyRate(input.project_id || null, input.hourly_rate);

  const { data, error } = await supabase
    .from('time_entries')
    .update({
      project_id: input.project_id || null,
      task_id: input.task_id || null,
      description: input.description || null,
      start_time: startTime.toISOString(),
      end_time: endTime.toISOString(),
      duration_minutes: duration,
      is_billable: input.is_billable,
      hourly_rate: hourlyRate,
    })
    .eq('id', id)
    .select()
    .single();

  if (error) {
    console.error('Error updating time entry:', error);
    throw new Error(error.message);
  }

  void logActivity({
    entityType: 'time_entry',
    entityId: id,
    action: 'updated',
    description: `Updated time entry${data.description ? `: ${data.description}` : ''}`,
    metadata: { entry_id: id, duration_minutes: duration },
  });

  return data as TimeEntry;
}

export async function deleteTimeEntry(entry: TimeEntry): Promise<void> {
  const { error } = await supabase.from('time_entries').delete().eq('id', entry.id);

  if (error) {
    console.error('Error deleting time entry:', error);
    throw new Error(error.message);
  }

  void logActivity({
    entityType: 'time_entry',
    entityId: entry.id,
    action: 'deleted',
    description: `Deleted time entry${entry.description ? `: ${entry.description}` : ''}`,
    metadata: { entry_id: entry.id },
  });
}

// ============================================================
// ACTIVITY TIMELINE (entry-scoped) + recent time activity
// ============================================================

export async function fetchTimeEntryActivities(entryId: string): Promise<Activity[]> {
  const { data, error } = await supabase
    .from('activities')
    .select('*')
    .eq('entity_type', 'time_entry')
    .eq('entity_id', entryId)
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) {
    console.error('Error fetching time entry activities:', error);
    throw new Error(error.message);
  }

  return (data || []) as Activity[];
}

export async function fetchRecentTimeActivity(limit = 10): Promise<Activity[]> {
  const { data, error } = await supabase
    .from('activities')
    .select('*')
    .eq('entity_type', 'time_entry')
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) {
    console.error('Error fetching recent time activity:', error);
    throw new Error(error.message);
  }

  return (data || []) as Activity[];
}
