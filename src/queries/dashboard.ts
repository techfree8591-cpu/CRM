import { createClient } from '@/lib/supabase/client';
import {
  addDays,
  differenceInCalendarDays,
  parseISO,
  startOfDay,
  startOfMonth,
  startOfWeek,
  subMonths,
} from 'date-fns';
import type { Activity, Expense, Invoice, Project, Task, TimeEntry } from '@/types/database';

const supabase = createClient();

// ============================================================
// DASHBOARD QUERIES
//
// Optimization strategy:
//  - Column projection: only the fields needed for aggregates are selected.
//  - Server-side range filters: the DB returns only the window of rows
//    the dashboard can display (6 months of finance, current week of time).
//  - `head: true` exact counts for KPI numbers (no row payloads transferred).
//  - All queries are intentionally small and run in parallel (see use-dashboard).
// ============================================================

// Active clients + clients created this month (for the "+N this month" trend)
export async function fetchDashboardClientCounts() {
  const monthStart = startOfMonth(new Date()).toISOString();

  const [activeResult, createdResult] = await Promise.all([
    supabase
      .from('clients')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'active'),
    supabase
      .from('clients')
      .select('id', { count: 'exact', head: true })
      .gte('created_at', monthStart),
  ]);

  for (const result of [activeResult, createdResult]) {
    if (result.error) throw result.error;
  }

  return {
    active: activeResult.count ?? 0,
    createdThisMonth: createdResult.count ?? 0,
  };
}

// Active projects + projects with a deadline in the next 14 days
export async function fetchDashboardProjectCounts() {
  const today = new Date().toISOString().slice(0, 10);
  const inTwoWeeks = addDays(new Date(), 14).toISOString().slice(0, 10);
  const activeStatuses = ['not_started', 'planning', 'in_progress', 'review'];

  const [activeResult, endingSoonResult] = await Promise.all([
    supabase
      .from('projects')
      .select('id', { count: 'exact', head: true })
      .in('status', activeStatuses),
    supabase
      .from('projects')
      .select('id', { count: 'exact', head: true })
      .in('status', activeStatuses)
      .not('deadline', 'is', null)
      .gte('deadline', today)
      .lte('deadline', inTwoWeeks),
  ]);

  for (const result of [activeResult, endingSoonResult]) {
    if (result.error) throw result.error;
  }

  return {
    active: activeResult.count ?? 0,
    endingSoon: endingSoonResult.count ?? 0,
  };
}

// ============================================================
// PROJECT HEALTH (deterministic, timeline-vs-progress)
// ============================================================

export type ProjectHealthLevel = 'on_track' | 'watch' | 'at_risk' | 'overdue';

export interface DashboardProject {
  id: string;
  name: string;
  status: Project['status'];
  progress: number;
  deadline: string | null;
  client_name: string | null;
  health: ProjectHealthLevel;
  expected_progress: number | null;
}

const HEALTH_ORDER: Record<ProjectHealthLevel, number> = {
  overdue: 0,
  at_risk: 1,
  watch: 2,
  on_track: 3,
};

function computeProjectHealth(project: {
  progress: number;
  start_date: string | null;
  deadline: string | null;
}): { health: ProjectHealthLevel; expected_progress: number | null } {
  const progress = Math.min(100, Math.max(0, Number(project.progress) || 0));

  if (!project.deadline) {
    return { health: progress > 0 ? 'on_track' : 'watch', expected_progress: null };
  }

  const today = startOfDay(new Date());
  const deadline = startOfDay(parseISO(project.deadline));

  if (deadline < today) {
    return { health: 'overdue', expected_progress: 100 };
  }

  if (project.start_date) {
    const start = startOfDay(parseISO(project.start_date));
    const totalDays = Math.max(1, differenceInCalendarDays(deadline, start));
    const elapsedDays = Math.max(0, differenceInCalendarDays(today, start));
    const expected = Math.min(100, Math.round((elapsedDays / totalDays) * 100));
    const deficit = expected - progress;
    if (deficit >= 35) return { health: 'at_risk', expected_progress: expected };
    if (deficit >= 15) return { health: 'watch', expected_progress: expected };
    return { health: 'on_track', expected_progress: expected };
  }

  const daysLeft = differenceInCalendarDays(deadline, today);
  if (daysLeft <= 3 && progress < 80) return { health: 'at_risk', expected_progress: null };
  if (daysLeft <= 7 && progress < 60) return { health: 'watch', expected_progress: null };
  return { health: 'on_track', expected_progress: null };
}

export async function fetchDashboardProjectHealth(): Promise<DashboardProject[]> {
  const { data, error } = await supabase
    .from('projects')
    .select('id, name, status, progress, start_date, deadline, clients ( name )')
    .in('status', ['not_started', 'planning', 'in_progress', 'review'])
    .order('deadline', { ascending: true, nullsFirst: false })
    .limit(50);

  if (error) throw error;

  return (data ?? [])
    .map((p) => {
      const { health, expected_progress } = computeProjectHealth({
        progress: p.progress,
        start_date: p.start_date,
        deadline: p.deadline,
      });
      return {
        id: p.id,
        name: p.name,
        status: p.status as Project['status'],
        progress: Number(p.progress) || 0,
        deadline: p.deadline,
        client_name: ((p.clients as Array<{ name: string }> | null)?.[0]?.name ?? null),
        health,
        expected_progress,
      };
    })
    .sort((a, b) => HEALTH_ORDER[a.health] - HEALTH_ORDER[b.health]);
}

export interface UpcomingDeadline {
  id: string;
  name: string;
  status: Project['status'];
  deadline: string;
  client_name: string | null;
}

// Subset of Activity returned by the dashboard feed (no user_id needed for display)
export type RecentActivityItem = Pick<
  Activity,
  'id' | 'entity_type' | 'entity_id' | 'action' | 'description' | 'metadata' | 'created_at'
>;

// Next 5 project deadlines (with client name via the RLS-filtered join)
export async function fetchUpcomingDeadlines(limit = 5): Promise<UpcomingDeadline[]> {
  const today = new Date().toISOString().slice(0, 10);

  const { data, error } = await supabase
    .from('projects')
    .select('id, name, status, deadline, client_id, clients ( name )')
    .in('status', ['not_started', 'planning', 'in_progress', 'review'])
    .not('deadline', 'is', null)
    .gte('deadline', today)
    .order('deadline', { ascending: true })
    .limit(limit);

  if (error) throw error;

  return (data ?? []).map((p) => ({
    id: p.id,
    name: p.name,
    status: p.status as Project['status'],
    deadline: p.deadline as string,
    // RLS guarantees a project has at most one owner-client, so [0] is safe
    client_name: ((p.clients as Array<{ name: string }> | null)?.[0]?.name ?? null),
  }));
}

// Paid invoices over the last 6 months (revenue this month / year + monthly chart)
export async function fetchPaidInvoices(): Promise<Pick<Invoice, 'id' | 'total' | 'status' | 'paid_at'>[]> {
  const since = subMonths(new Date(), 6).toISOString();

  const { data, error } = await supabase
    .from('invoices')
    .select('id, total, status, paid_at')
    .eq('status', 'paid')
    .gte('paid_at', since)
    .order('paid_at', { ascending: true });

  if (error) throw error;
  return data ?? [];
}

// Outstanding (sent + overdue) invoices for the KPI sum + attention feed
export interface OutstandingInvoice {
  id: string;
  invoice_number: string;
  total: number;
  status: Invoice['status'];
  due_date: string;
  client_name: string | null;
}

export async function fetchOutstandingInvoices(): Promise<OutstandingInvoice[]> {
  const { data, error } = await supabase
    .from('invoices')
    .select('id, invoice_number, total, status, due_date, clients ( name )')
    .in('status', ['sent', 'overdue'])
    .order('due_date', { ascending: true });

  if (error) throw error;

  return (data ?? []).map((row) => ({
    id: row.id,
    invoice_number: row.invoice_number,
    total: Number(row.total) || 0,
    status: row.status as Invoice['status'],
    due_date: row.due_date as string,
    client_name: ((row.clients as Array<{ name: string }> | null)?.[0]?.name ?? null),
  }));
}

// Expenses over the last 6 months for the monthly revenue-vs-expenses chart
export async function fetchExpenses(): Promise<Pick<Expense, 'id' | 'amount' | 'date'>[]> {
  const since = subMonths(new Date(), 6).toISOString().slice(0, 10);

  const { data, error } = await supabase
    .from('expenses')
    .select('id, amount, date')
    .gte('date', since)
    .order('date', { ascending: true });

  if (error) throw error;
  return data ?? [];
}

// Time entries since the start of the current week (hours + daily productivity chart)
export async function fetchTimeEntriesThisWeek(): Promise<
  Pick<TimeEntry, 'id' | 'duration_minutes' | 'start_time'>[]
> {
  const weekStart = startOfWeek(new Date(), { weekStartsOn: 1 }).toISOString();

  const { data, error } = await supabase
    .from('time_entries')
    .select('id, duration_minutes, start_time')
    .gte('start_time', weekStart)
    .order('start_time', { ascending: true });

  if (error) throw error;
  return data ?? [];
}

// Tasks completed since the start of the current week (daily productivity chart)
export async function fetchCompletedTasksThisWeek(): Promise<Pick<Task, 'id' | 'completed_at'>[]> {
  const weekStart = startOfWeek(new Date(), { weekStartsOn: 1 }).toISOString();

  const { data, error } = await supabase
    .from('tasks')
    .select('id, completed_at')
    .not('completed_at', 'is', null)
    .gte('completed_at', weekStart);

  if (error) throw error;
  return data ?? [];
}

// Recent activity for the activity feed
export async function fetchRecentActivity(limit = 6): Promise<RecentActivityItem[]> {
  const { data, error } = await supabase
    .from('activities')
    .select('id, entity_type, entity_id, action, description, metadata, created_at')
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) throw error;
  return data ?? [];
}
