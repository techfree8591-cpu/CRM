// ============================================================
// CONTEXT BUNDLE BUILDER (SERVER-ONLY)
//
// Queries the authenticated user's own data through the server
// Supabase client (session cookies → RLS enforced). Never uses
// the service-role key for user data and never leaks another
// user's rows.
//
// Financial definitions intentionally mirror the Finance module
// (queries/finance.ts): revenue = paid invoices (cash basis),
// overdue = stored 'overdue' OR past-due 'sent'.
// ============================================================

import type { SupabaseClient } from '@supabase/supabase-js';
import {
  dateKeyInTimeZone,
  startOfDayInTimeZone,
  startOfMonthInTimeZone,
  startOfWeekInTimeZone,
} from '@/lib/timezone';
import type { AiContextBundle, AiInvoiceRow } from './types';

const ACTIVE_PROJECT_STATUSES = ['not_started', 'planning', 'in_progress', 'review'];

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Effective overdue rule — mirrors queries/finance.ts isInvoiceOverdue. */
function isOverdue(status: string, dueDate: string, todayKey: string): boolean {
  if (status === 'overdue') return true;
  if (status === 'sent' && dueDate) return dueDate < todayKey;
  return false;
}

interface ClientJoin {
  clients?: Array<{ name: string }> | { name: string } | null;
}

interface ProjectJoin {
  projects?: Array<{ name: string }> | { name: string } | null;
}

function firstName<T extends { name: string }>(
  join: T | T[] | null | undefined
): string | null {
  if (join == null) return null;
  return (Array.isArray(join) ? join[0] : join)?.name ?? null;
}

export async function buildAiContext(
  supabase: SupabaseClient
): Promise<AiContextBundle> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  // ---- Profile: timezone + currency ----
  const { data: profile } = await supabase
    .from('profiles')
    .select('timezone, currency')
    .eq('id', user.id)
    .maybeSingle();

  const timezone = profile?.timezone ?? 'UTC';
  const currency = profile?.currency ?? 'USD';
  const now = new Date();
  const today_key = dateKeyInTimeZone(now, timezone);
  const weekStartUtc = startOfWeekInTimeZone(now, timezone, 1).toISOString();
  const monthStartUtc = startOfMonthInTimeZone(now, timezone).toISOString();
  const todayStartUtc = startOfDayInTimeZone(now, timezone).toISOString();
  const tomorrowStartUtc = new Date(
    startOfDayInTimeZone(now, timezone).getTime() + 86_400_000
  ).toISOString();

  // ---- Parallel data fetches (all RLS-scoped to this user) ----
  const [
    invoicesRes,
    expensesRes,
    projectsRes,
    tasksRes,
    timeRes,
    eventsRes,
    knowledgeRes,
    activityRes,
  ] = await Promise.all([
    supabase
      .from('invoices')
      .select('id, invoice_number, status, total, issue_date, due_date, paid_at, project_id, clients ( name ), projects ( name )'),
    supabase.from('expenses').select('amount, date'),
    supabase
      .from('projects')
      .select('id, name, status, priority, progress, deadline, budget, hourly_rate, client_id, clients ( name )'),
    supabase
      .from('tasks')
      .select('id, title, status, priority, due_date, project_id, projects ( name )'),
    supabase
      .from('time_entries')
      .select('id, project_id, duration_minutes, is_billable, start_time, projects ( name )')
      .gte('start_time', weekStartUtc),
    supabase
      .from('calendar_events')
      .select('id, title, event_type, start_time')
      .gte('start_time', todayStartUtc)
      .lt('start_time', tomorrowStartUtc),
    supabase.from('knowledge_base').select('id, title, category, tags, content').limit(200),
    supabase
      .from('activities')
      .select('id, description, action, created_at')
      .order('created_at', { ascending: false })
      .limit(10),
  ]);

  const fail = (label: string, res: { error: unknown }) => {
    if (res.error) {
      console.error(`[ai/context] ${label} failed:`, res.error);
      throw new Error(`Could not load ${label}`);
    }
  };
  fail('invoices', invoicesRes);
  fail('expenses', expensesRes);
  fail('projects', projectsRes);
  fail('tasks', tasksRes);
  fail('time entries', timeRes);
  fail('calendar events', eventsRes);
  fail('knowledge', knowledgeRes);
  fail('activity', activityRes);

  const invoices = (invoicesRes.data ?? []) as Array<
    Record<string, unknown> & {
      id: string;
      invoice_number: string;
      status: string;
      total: number;
      issue_date: string;
      due_date: string;
      paid_at: string | null;
      project_id: string | null;
    } & ClientJoin &
      ProjectJoin
  >;

  // ---- Finance summary (mirrors fetchFinanceSummary definitions) ----
  let revenueThisMonth = 0;
  let revenueAllTime = 0;
  let collected = 0;
  let totalBilled = 0;
  for (const inv of invoices) {
    const total = Number(inv.total) || 0;
    if (inv.status === 'cancelled') continue;
    totalBilled += total;
    if (inv.status === 'paid') {
      collected += total;
      revenueAllTime += total;
      if (inv.paid_at && inv.paid_at >= monthStartUtc) revenueThisMonth += total;
    }
  }

  let expensesThisMonth = 0;
  const monthKey = today_key.slice(0, 7);
  for (const exp of expensesRes.data ?? []) {
    const amount = Number(exp.amount) || 0;
    if (String(exp.date).slice(0, 7) === monthKey) expensesThisMonth += amount;
  }

  let outstandingTotal = 0;
  let outstandingCount = 0;
  let overdueTotal = 0;
  let overdueCount = 0;
  for (const inv of invoices) {
    if (inv.status === 'cancelled') continue;
    const total = Number(inv.total) || 0;
    if (isOverdue(inv.status, inv.due_date, today_key)) {
      overdueTotal += total;
      overdueCount += 1;
      outstandingTotal += total;
      outstandingCount += 1;
    } else if (inv.status === 'sent') {
      outstandingTotal += total;
      outstandingCount += 1;
    }
  }

  // ---- Normalized rows ----
  const invoiceRows: AiInvoiceRow[] = invoices.map((inv) => {
    const overdue = isOverdue(inv.status, inv.due_date, today_key);
    const daysOverdue = overdue
      ? Math.max(
          0,
          Math.round(
            (Date.parse(today_key) - Date.parse(inv.due_date)) / 86_400_000
          )
        )
      : null;
    return {
      id: inv.id,
      invoice_number: inv.invoice_number,
      status: inv.status as AiInvoiceRow['status'],
      total: Number(inv.total) || 0,
      issue_date: inv.issue_date,
      due_date: inv.due_date,
      paid_at: inv.paid_at,
      client_name: firstName(inv.clients),
      project_name: firstName(inv.projects),
      project_id: inv.project_id,
      days_overdue: daysOverdue,
    };
  });

  const projectMap = new Map<string, string>();
  const projects = (projectsRes.data ?? []).map((p) => {
    projectMap.set(p.id, p.name);
    return {
      id: p.id,
      name: p.name,
      status: p.status,
      priority: p.priority,
      progress: Number(p.progress) || 0,
      deadline: p.deadline as string | null,
      budget: p.budget != null ? Number(p.budget) : null,
      hourly_rate: p.hourly_rate != null ? Number(p.hourly_rate) : null,
      client_name: firstName((p as unknown as ClientJoin).clients),
      days_to_deadline: p.deadline
        ? Math.round((Date.parse(p.deadline) - Date.parse(today_key)) / 86_400_000)
        : null,
      at_risk: false, // computed below
    };
  });

  const tasks = (tasksRes.data ?? []).map((t) => {
    const due = t.due_date as string | null;
    const project = (t as unknown as ProjectJoin).projects;
    const projectName = firstName(project);
    const projectId = t.project_id as string | null;
    return {
      id: t.id,
      title: t.title,
      status: t.status,
      priority: t.priority,
      due_date: due,
      project_id: projectId,
      project_name: projectName,
      is_overdue: !!due && due < today_key && !['done', 'cancelled'].includes(t.status),
      is_due_today: due === today_key && !['done', 'cancelled'].includes(t.status),
    };
  });

  // At-risk: active project, deadline within 14 days (or past), low progress.
  for (const p of projects) {
    if (!ACTIVE_PROJECT_STATUSES.includes(p.status)) continue;
    if (p.deadline === null) continue;
    const days = p.days_to_deadline ?? 0;
    p.at_risk =
      (days < 0 && p.progress < 90) ||
      (days >= 0 && days <= 14 && (p.progress < 30 || (days <= 7 && p.progress < 50)));
  }

  const timeRows = (timeRes.data ?? []) as Array<{
    id: string;
    project_id: string | null;
    duration_minutes: number | null;
    is_billable: boolean;
  } & ProjectJoin>;

  const time_this_week_minutes = timeRows.reduce(
    (s, e) => s + (Number(e.duration_minutes) || 0),
    0
  );

  const timeByProject = new Map<string, { minutes: number }>();
  for (const e of timeRows) {
    const name = firstName(e.projects);
    const key = name ?? 'Unassigned time';
    const entry = timeByProject.get(key) ?? { minutes: 0 };
    entry.minutes += Number(e.duration_minutes) || 0;
    timeByProject.set(key, entry);
  }
  const time_by_project = [...timeByProject.entries()].map(([name, v]) => ({
    project_id: name === 'Unassigned time' ? null : projectMap.get(name) ?? null,
    project_name: name,
    minutes: v.minutes,
  }));

  const events_today = (eventsRes.data ?? []).map((e) => ({
    id: e.id,
    title: e.title,
    event_type: e.event_type,
    start_time: e.start_time as string,
  }));

  const knowledge = (knowledgeRes.data ?? []).map((a) => ({
    id: a.id,
    title: a.title,
    category: a.category,
    tags: Array.isArray(a.tags) ? a.tags : [],
    content: a.content as string | null,
  }));

  const recent_activity = (activityRes.data ?? []).map((a) => ({
    id: a.id,
    description: a.description as string | null,
    action: a.action as string,
    created_at: a.created_at as string,
  }));

  return {
    generated_at: now.toISOString(),
    today_key,
    currency,
    timezone,
    finance: {
      revenueThisMonth: round2(revenueThisMonth),
      revenueAllTime: round2(revenueAllTime),
      expensesThisMonth: round2(expensesThisMonth),
      profitThisMonth: round2(revenueThisMonth - expensesThisMonth),
      outstandingTotal: round2(outstandingTotal),
      outstandingCount,
      overdueTotal: round2(overdueTotal),
      overdueCount,
      totalBilled: round2(totalBilled),
      collected: round2(collected),
    },
    invoices: invoiceRows,
    tasks,
    projects,
    time_this_week_minutes,
    time_by_project,
    events_today,
    knowledge,
    recent_activity,
  };
}
