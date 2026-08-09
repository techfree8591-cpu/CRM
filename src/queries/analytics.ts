import { createClient } from '@/lib/supabase/client';
import type { ResolvedRange } from '@/lib/analytics-date-range';

const supabase = createClient();

// ============================================================
// ANALYTICS QUERIES
//
// Every query uses the authenticated client, so RLS scopes all
// rows to the current user — no user_id is ever sent and no
// cross-user data can leak through the joins (the DB filters
// joined relations by the same policies).
//
// Column projection + server-side range filters keep the payload
// small: we only transfer the fields the aggregator needs, over
// the [prevStart, end] window so current AND previous-period
// numbers come from a single fetch per entity.
// ============================================================

// ------------------------------------------------------------
// Raw row shapes (already flattened/normalized for aggregation)
// ------------------------------------------------------------

export interface AnalyticsInvoiceRow {
  id: string;
  total: number;
  paid_at: string;
  client_id: string | null;
  client_name: string | null;
  project_id: string | null;
  project_name: string | null;
}

export interface AnalyticsExpenseRow {
  id: string;
  amount: number;
  date: string; // yyyy-MM-dd
  category: string;
  project_id: string | null;
  project_name: string | null;
  client_id: string | null; // resolved via project -> client
  client_name: string | null;
}

export interface AnalyticsTimeEntryRow {
  id: string;
  duration_minutes: number;
  is_billable: boolean;
  hourly_rate: number | null;
  start_time: string;
  project_id: string | null;
  project_name: string | null;
  project_hourly_rate: number | null;
  client_id: string | null;
  client_name: string | null;
}

export interface AnalyticsTaskRow {
  id: string;
  title: string;
  status: string;
  priority: string;
  due_date: string | null;
  completed_at: string | null;
  created_at: string;
}

export interface AnalyticsProjectRow {
  id: string;
  name: string;
  status: string;
  progress: number;
  client_id: string | null;
  client_name: string | null;
  created_at: string;
}

export interface AnalyticsOutstandingRow {
  id: string;
  total: number;
  status: string;
  due_date: string;
  client_id: string | null;
  client_name: string | null;
}

// ------------------------------------------------------------
// JOIN NORMALIZERS (array-or-object joins -> flat names)
// ------------------------------------------------------------

function firstOf<T>(value: T | T[] | null | undefined): T | null {
  if (value == null) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

interface ClientShape {
  id: string;
  name: string;
  company: string | null;
}

interface ProjectShape {
  id: string;
  name: string;
  status: string;
  hourly_rate?: number | null;
  client_id?: string | null;
  clients?: ClientShape | ClientShape[] | null;
}

// ------------------------------------------------------------
// FETCHERS
// ------------------------------------------------------------

/**
 * Paid invoices in [prevStart, end) — the single source of
 * revenue (cash basis: paid invoices only, bucketed by paid_at).
 */
export async function fetchAnalyticsInvoices(range: ResolvedRange): Promise<AnalyticsInvoiceRow[]> {
  const { data, error } = await supabase
    .from('invoices')
    .select(
      'id, total, paid_at, client_id, project_id, clients ( id, name, company ), projects ( id, name, status )'
    )
    .eq('status', 'paid')
    .not('paid_at', 'is', null)
    .gte('paid_at', range.prevStart.toISOString())
    .lte('paid_at', range.end.toISOString());

  if (error) {
    console.error('Error fetching analytics invoices:', error);
    throw new Error(error.message);
  }

  return (data ?? []).map((row) => {
    const client = firstOf((row as { clients?: unknown }).clients as ClientShape | undefined) as ClientShape | null;
    const project = firstOf((row as { projects?: unknown }).projects as ProjectShape | undefined) as ProjectShape | null;
    return {
      id: row.id,
      total: Number(row.total) || 0,
      paid_at: row.paid_at as string,
      client_id: (row.client_id as string) ?? null,
      client_name: client?.name || client?.company || null,
      project_id: (row.project_id as string) ?? null,
      project_name: project?.name ?? null,
    };
  });
}

/**
 * Expenses in [prevStartKey, endKey) — bucketed by the date-only
 * `date` column, with category + project/client attribution.
 */
export async function fetchAnalyticsExpenses(range: ResolvedRange): Promise<AnalyticsExpenseRow[]> {
  const { data, error } = await supabase
    .from('expenses')
    .select('id, amount, date, category, project_id, projects ( id, name, status, client_id, clients ( id, name, company ) )')
    .gte('date', range.prevStartKey)
    .lt('date', range.endKey);

  if (error) {
    console.error('Error fetching analytics expenses:', error);
    throw new Error(error.message);
  }

  return (data ?? []).map((row) => {
    const project = firstOf((row as { projects?: unknown }).projects as ProjectShape | undefined) as
      | (ProjectShape & { client_id?: string | null; clients?: ClientShape | ClientShape[] | null })
      | null;
    const client = firstOf(project?.clients) as ClientShape | null;
    return {
      id: row.id,
      amount: Number(row.amount) || 0,
      date: String(row.date).slice(0, 10),
      category: row.category as string,
      project_id: (row.project_id as string) ?? null,
      project_name: project?.name ?? null,
      client_id: project?.client_id ?? null,
      client_name: client?.name || client?.company || null,
    };
  });
}

/**
 * Time entries in [prevStart, end) — minutes, billability, rate,
 * and project/client attribution for hours + billable value.
 */
export async function fetchAnalyticsTimeEntries(range: ResolvedRange): Promise<AnalyticsTimeEntryRow[]> {
  const { data, error } = await supabase
    .from('time_entries')
    .select(
      'id, duration_minutes, is_billable, hourly_rate, start_time, project_id, projects ( id, name, status, hourly_rate, client_id, clients ( id, name, company ) )'
    )
    .gte('start_time', range.prevStart.toISOString())
    .lte('start_time', range.end.toISOString());

  if (error) {
    console.error('Error fetching analytics time entries:', error);
    throw new Error(error.message);
  }

  return (data ?? []).map((row) => {
    const project = firstOf((row as { projects?: unknown }).projects as ProjectShape | undefined) as
      | (ProjectShape & { client_id?: string | null; clients?: ClientShape | ClientShape[] | null })
      | null;
    const client = firstOf(project?.clients) as ClientShape | null;
    return {
      id: row.id,
      duration_minutes: Number(row.duration_minutes) || 0,
      is_billable: Boolean(row.is_billable),
      hourly_rate: (row.hourly_rate as number | null) ?? null,
      start_time: row.start_time as string,
      project_id: (row.project_id as string) ?? null,
      project_name: project?.name ?? null,
      project_hourly_rate: project?.hourly_rate ?? null,
      client_id: project?.client_id ?? null,
      client_name: client?.name || client?.company || null,
    };
  });
}

/** All tasks (projected) — needed for status/priority/overdue state + created/completed trends. */
export async function fetchAnalyticsTasks(): Promise<AnalyticsTaskRow[]> {
  const { data, error } = await supabase
    .from('tasks')
    .select('id, title, status, priority, due_date, completed_at, created_at')
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Error fetching analytics tasks:', error);
    throw new Error(error.message);
  }

  return (data ?? []).map((row) => ({
    id: row.id,
    title: row.title as string,
    status: row.status as string,
    priority: row.priority as string,
    due_date: (row.due_date as string | null) ?? null,
    completed_at: (row.completed_at as string | null) ?? null,
    created_at: row.created_at as string,
  }));
}

/** All projects (projected) — for status/progress state + client attribution. */
export async function fetchAnalyticsProjects(): Promise<AnalyticsProjectRow[]> {
  const { data, error } = await supabase
    .from('projects')
    .select('id, name, status, progress, client_id, created_at, clients ( id, name, company )')
    .order('name', { ascending: true });

  if (error) {
    console.error('Error fetching analytics projects:', error);
    throw new Error(error.message);
  }

  return (data ?? []).map((row) => {
    const client = firstOf((row as { clients?: unknown }).clients as ClientShape | undefined) as ClientShape | null;
    return {
      id: row.id,
      name: row.name as string,
      status: row.status as string,
      progress: Number(row.progress) || 0,
      client_id: (row.client_id as string) ?? null,
      client_name: client?.name || client?.company || null,
      created_at: row.created_at as string,
    };
  });
}

/**
 * Outstanding invoices (current state, not range-limited) — for
 * the Outstanding KPI and the client outstanding breakdown.
 */
export async function fetchAnalyticsOutstanding(): Promise<AnalyticsOutstandingRow[]> {
  const { data, error } = await supabase
    .from('invoices')
    .select('id, total, status, due_date, client_id, clients ( id, name, company )')
    .in('status', ['sent', 'overdue']);

  if (error) {
    console.error('Error fetching analytics outstanding:', error);
    throw new Error(error.message);
  }

  return (data ?? []).map((row) => {
    const client = firstOf((row as { clients?: unknown }).clients as ClientShape | undefined) as ClientShape | null;
    return {
      id: row.id,
      total: Number(row.total) || 0,
      status: row.status as string,
      due_date: row.due_date as string,
      client_id: (row.client_id as string) ?? null,
      client_name: client?.name || client?.company || null,
    };
  });
}

// ============================================================
// AGGREGATION ENTRY POINT
// ============================================================

export interface AnalyticsRawData {
  invoices: AnalyticsInvoiceRow[];
  expenses: AnalyticsExpenseRow[];
  timeEntries: AnalyticsTimeEntryRow[];
  tasks: AnalyticsTaskRow[];
  projects: AnalyticsProjectRow[];
  outstanding: AnalyticsOutstandingRow[];
}

/** Fetch everything the aggregator needs, in parallel. */
export async function fetchAnalyticsRawData(range: ResolvedRange): Promise<AnalyticsRawData> {
  const [invoices, expenses, timeEntries, tasks, projects, outstanding] = await Promise.all([
    fetchAnalyticsInvoices(range),
    fetchAnalyticsExpenses(range),
    fetchAnalyticsTimeEntries(range),
    fetchAnalyticsTasks(),
    fetchAnalyticsProjects(),
    fetchAnalyticsOutstanding(),
  ]);

  return { invoices, expenses, timeEntries, tasks, projects, outstanding };
}
