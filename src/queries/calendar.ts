import { addDays, addMonths, addWeeks, format } from 'date-fns';
import { createClient } from '@/lib/supabase/client';
import { logActivity } from '@/lib/activity';
import type {
  Activity,
  CalendarDeadline,
  CalendarEvent,
  CalendarEventWithRelations,
} from '@/types/database';
import type { CalendarEventFormData } from '@/validations/calendar';

const supabase = createClient();

type RecurringInterval = 'daily' | 'weekly' | 'monthly';

// ============================================================
// EVENTS (range-scoped with project/task/milestone joins)
// ============================================================

interface EventJoinRow {
  projects?: { id: string; name: string; status: string } | Array<{ id: string; name: string; status: string }> | null;
  tasks?: { id: string; title: string; status: string } | Array<{ id: string; title: string; status: string }> | null;
  milestones?: { id: string; name: string; status: string } | Array<{ id: string; name: string; status: string }> | null;
}

function normalizeEvent(row: Record<string, unknown> & CalendarEvent): CalendarEventWithRelations {
  const joins = row as EventJoinRow;
  const project = Array.isArray(joins.projects) ? joins.projects[0] : joins.projects;
  const task = Array.isArray(joins.tasks) ? joins.tasks[0] : joins.tasks;
  const milestone = Array.isArray(joins.milestones) ? joins.milestones[0] : joins.milestones;

  const rest: Record<string, unknown> = { ...row };
  delete rest.projects;
  delete rest.tasks;
  delete rest.milestones;

  return {
    ...rest,
    project: project ?? null,
    task: task ?? null,
    milestone: milestone ?? null,
  } as CalendarEventWithRelations;
}

export async function fetchCalendarEvents(start: string, end: string): Promise<CalendarEventWithRelations[]> {
  const { data, error } = await supabase
    .from('calendar_events')
    .select(
      '*, projects ( id, name, status ), tasks ( id, title, status ), milestones ( id, name, status )'
    )
    .or(`start_time.lte.${end},end_time.is.null`)
    .gte('start_time', start)
    .order('start_time', { ascending: true });

  if (error) {
    // TEMPORARY diagnostic logging — prints every error field + the exact query
    // so the real Supabase failure is visible in the browser console.
    console.error('Error fetching calendar events:', {
      code: error.code ?? null,
      message: error.message ?? null,
      details: error.details ?? null,
      hint: error.hint ?? null,
      status: (error as { status?: number }).status ?? null,
      query:
        `from('calendar_events').select('*, projects ( id, name, status ), tasks ( id, title, status ), milestones ( id, name, status )')` +
        `.or('start_time.lte.${end},end_time.is.null').gte('start_time', ${start}).order('start_time', asc)`,
    });
    throw new Error(error.message || error.code || 'Calendar query failed');
  }

  return (data || []).map(normalizeEvent);
}

export async function fetchCalendarEvent(id: string): Promise<CalendarEventWithRelations | null> {
  const { data, error } = await supabase
    .from('calendar_events')
    .select(
      '*, projects ( id, name, status ), tasks ( id, title, status ), milestones ( id, name, status )'
    )
    .eq('id', id)
    .maybeSingle();

  if (error) {
    console.error('Error fetching calendar event:', error);
    throw new Error(error.message);
  }

  return data ? normalizeEvent(data) : null;
}

export async function createCalendarEventRecord(input: CalendarEventFormData): Promise<CalendarEvent> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  const { data: event, error } = await supabase
    .from('calendar_events')
    .insert({
      user_id: user.id,
      title: input.title,
      description: input.description || null,
      event_type: input.event_type,
      project_id: input.project_id || null,
      task_id: input.task_id || null,
      milestone_id: input.milestone_id || null,
      start_time: input.start_time,
      end_time: input.all_day ? null : input.end_time || null,
      all_day: input.all_day,
      location: input.location || null,
      is_recurring: input.is_recurring,
      recurring_interval: input.is_recurring ? (input.recurring_interval || null) : null,
      recurring_end_date: input.is_recurring ? (input.recurring_end_date || null) : null,
    })
    .select()
    .single();

  if (error) {
    console.error('Error creating calendar event:', error);
    throw new Error(error.message);
  }

  // Anchor the recurrence series to this event so generated occurrences
  // can be matched by series id (robust against title edits / duplicates).
  if (event.is_recurring && !event.recurring_base_id) {
    const { error: baseError } = await supabase
      .from('calendar_events')
      .update({ recurring_base_id: event.id })
      .eq('id', event.id);
    if (baseError) console.warn('Could not set recurrence series id:', baseError);
  }

  void logActivity({
    entityType: 'calendar_event',
    entityId: event.id,
    action: 'created',
    description: `Created event: ${event.title}`,
    metadata: { event_id: event.id, title: event.title, event_type: event.event_type },
  });

  return event;
}

export async function updateCalendarEventRecord(
  id: string,
  input: CalendarEventFormData
): Promise<CalendarEvent> {
  const { data: event, error } = await supabase
    .from('calendar_events')
    .update({
      title: input.title,
      description: input.description || null,
      event_type: input.event_type,
      project_id: input.project_id || null,
      task_id: input.task_id || null,
      milestone_id: input.milestone_id || null,
      start_time: input.start_time,
      end_time: input.all_day ? null : input.end_time || null,
      all_day: input.all_day,
      location: input.location || null,
      is_recurring: input.is_recurring,
      recurring_interval: input.is_recurring ? (input.recurring_interval || null) : null,
      recurring_end_date: input.is_recurring ? (input.recurring_end_date || null) : null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select()
    .single();

  if (error) {
    console.error('Error updating calendar event:', error);
    throw new Error(error.message);
  }

  // Turning a one-off event into a recurring one anchors the series here.
  if (event.is_recurring && !event.recurring_base_id) {
    const { error: baseError } = await supabase
      .from('calendar_events')
      .update({ recurring_base_id: event.id })
      .eq('id', event.id);
    if (baseError) console.warn('Could not set recurrence series id:', baseError);
  }

  void logActivity({
    entityType: 'calendar_event',
    entityId: event.id,
    action: 'updated',
    description: `Updated event: ${event.title}`,
    metadata: { event_id: event.id, title: event.title },
  });

  return event;
}

export async function deleteCalendarEventRecord(event: CalendarEvent): Promise<void> {
  const { error } = await supabase.from('calendar_events').delete().eq('id', event.id);

  if (error) {
    console.error('Error deleting calendar event:', error);
    throw new Error(error.message);
  }

  void logActivity({
    entityType: 'calendar_event',
    entityId: event.id,
    action: 'deleted',
    description: `Deleted event: ${event.title}`,
    metadata: { event_id: event.id, title: event.title },
  });
}

// ============================================================
// DEADLINE OVERLAY (read-only, sourced from projects & tasks)
// ============================================================

export async function fetchCalendarDeadlines(): Promise<CalendarDeadline[]> {
  const today = format(new Date(), 'yyyy-MM-dd');
  const activeProjectStatuses = ['not_started', 'planning', 'in_progress', 'review'];
  const activeTaskStatuses = ['todo', 'in_progress', 'review'];

  const [projectsResult, tasksResult] = await Promise.all([
    supabase
      .from('projects')
      .select('id, name, status, deadline, client_id')
      .in('status', activeProjectStatuses)
      .not('deadline', 'is', null)
      .gte('deadline', today),
    supabase
      .from('tasks')
      .select('id, title, status, due_date, project_id')
      .in('status', activeTaskStatuses)
      .not('due_date', 'is', null)
      .gte('due_date', today),
  ]);

  if (projectsResult.error) {
    console.error('Error fetching project deadlines:', projectsResult.error);
    throw new Error(projectsResult.error.message);
  }
  if (tasksResult.error) {
    console.error('Error fetching task due dates:', tasksResult.error);
    throw new Error(tasksResult.error.message);
  }

  const deadlines: CalendarDeadline[] = [
    ...(projectsResult.data ?? []).map((p) => ({
      id: `project-${p.id}`,
      kind: 'project_deadline' as const,
      title: p.name,
      date: p.deadline as string,
      source_id: p.id,
      project_id: p.id,
      status: p.status,
    })),
    ...(tasksResult.data ?? []).map((t) => ({
      id: `task-${t.id}`,
      kind: 'task_due' as const,
      title: t.title,
      date: t.due_date as string,
      source_id: t.id,
      project_id: t.project_id,
      status: t.status,
    })),
  ];

  return deadlines.sort((a, b) => a.date.localeCompare(b.date));
}

// ============================================================
// RECURRENCE — create the next occurrence only once the current
// occurrence's end time has passed (no pre-generation), mirroring
// the Tasks module. Rolls forward to the next valid interval date.
// ============================================================

/** The next start time for a recurring event, or null when none applies. */
export function nextOccurrenceStart(event: CalendarEvent): Date | null {
  if (!event.is_recurring || !event.recurring_interval) return null;

  const base = new Date(event.start_time);
  const interval = event.recurring_interval as RecurringInterval;
  let next = base;

  // Roll forward past the current occurrence until strictly in the future.
  for (let i = 0; i < 370; i++) {
    if (interval === 'daily') next = addDays(next, 1);
    else if (interval === 'weekly') next = addWeeks(next, 1);
    else if (interval === 'monthly') next = addMonths(next, 1);

    // End date is a local calendar date — compare date strings, not
    // timestamps, to avoid local/UTC boundary drift.
    if (event.recurring_end_date && format(next, 'yyyy-MM-dd') > event.recurring_end_date) {
      return null;
    }
    if (next.getTime() > Date.now()) break;
  }

  // Loop exhausted without reaching the future (e.g. the series started
  // so long ago that even a monthly roll exceeds the guard) — nothing to create.
  if (next.getTime() <= Date.now()) return null;
  return next;
}

/** Duration in ms of the source event (defaults to 60min for all-day/null-end). */
function eventDurationMs(event: CalendarEvent): number {
  if (event.end_time) {
    return Math.max(new Date(event.end_time).getTime() - new Date(event.start_time).getTime(), 0);
  }
  return 60 * 60 * 1000;
}

/**
 * Scan the user's recurring events; for any whose occurrence has already
 * finished (or started) and has no future sibling, create the next one.
 * Returns the number of occurrences created. Never creates duplicates.
 */
export async function syncRecurringEvents(): Promise<number> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  // No authenticated session — nothing to sync. Never issue a query with an
  // empty user_id filter (invalid UUID cast -> PostgREST 22P02) when the
  // auth session has not hydrated yet on first page load.
  if (!user) return 0;

  const { data: recurring, error } = await supabase
    .from('calendar_events')
    .select('*')
    .eq('is_recurring', true)
    .eq('user_id', user.id);

  if (error) {
    // TEMPORARY diagnostic logging — prints every error field + the exact query
    // so the real Supabase failure is visible in the browser console.
    console.error('Error fetching recurring events:', {
      code: error.code ?? null,
      message: error.message ?? null,
      details: error.details ?? null,
      hint: error.hint ?? null,
      status: (error as { status?: number }).status ?? null,
      query: `from('calendar_events').select('*').eq('is_recurring', true).eq('user_id', ${user.id})`,
    });
    throw new Error(error.message || error.code || 'Calendar query failed');
  }

  const all = (recurring || []) as CalendarEvent[];
  let created = 0;

  for (const event of all) {
    const occurrenceEnd = event.end_time
      ? new Date(event.end_time).getTime()
      : new Date(event.start_time).getTime() + 60 * 60 * 1000;

    // Still active or upcoming — nothing to generate.
    if (occurrenceEnd > Date.now()) continue;

    const next = nextOccurrenceStart(event);
    if (!next) continue; // past recurring_end_date

    const nextStart = next.toISOString();

    // Duplicate guard: skip if a future sibling of this SERIES already exists.
    // Matched on the stable series id so title edits never break it.
    const seriesKey = event.recurring_base_id ?? event.id;
    const { data: siblings, error: siblingError } = await supabase
      .from('calendar_events')
      .select('id')
      .eq('recurring_base_id', seriesKey)
      .gte('start_time', nextStart);

    if (siblingError) {
      console.warn('Could not check recurring siblings:', siblingError);
      continue;
    }
    if (siblings && siblings.length > 0) continue;

    const duration = eventDurationMs(event);
    const nextEnd = new Date(new Date(nextStart).getTime() + duration).toISOString();

    const { error: insertError } = await supabase.from('calendar_events').insert({
      user_id: user.id,
      title: event.title,
      description: event.description,
      event_type: event.event_type,
      project_id: event.project_id,
      task_id: event.task_id,
      milestone_id: event.milestone_id,
      start_time: nextStart,
      end_time: event.all_day ? null : nextEnd,
      all_day: event.all_day,
      location: event.location,
      is_recurring: true,
      recurring_interval: event.recurring_interval,
      recurring_end_date: event.recurring_end_date,
      recurring_base_id: event.recurring_base_id ?? event.id,
    });

    if (insertError) {
      console.warn('Could not create next occurrence:', insertError);
      continue;
    }

    created += 1;
    void logActivity({
      entityType: 'calendar_event',
      entityId: event.id,
      action: 'recurring_created',
      description: `Next occurrence created for ${event.title}`,
      metadata: { event_id: event.id, title: event.title, start_time: nextStart },
    });
  }

  return created;
}

// ============================================================
// ACTIVITY TIMELINE (event-scoped)
// ============================================================

export async function fetchCalendarEventActivities(eventId: string): Promise<Activity[]> {
  const { data, error } = await supabase
    .from('activities')
    .select('*')
    .eq('entity_type', 'calendar_event')
    .eq('entity_id', eventId)
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) {
    console.error('Error fetching event activities:', error);
    throw new Error(error.message);
  }

  return (data || []) as Activity[];
}

// ============================================================
// HELPERS
// ============================================================

/** ISO datetime for a local date + time ("yyyy-MM-dd" + "HH:mm"). */
export function toLocalDateTime(date: string, time: string): string {
  return new Date(`${date}T${time || '09:00'}:00`).toISOString();
}

/** Local date (yyyy-MM-dd) for an ISO datetime. */
export function localDateOf(iso: string): string {
  return format(new Date(iso), 'yyyy-MM-dd');
}
