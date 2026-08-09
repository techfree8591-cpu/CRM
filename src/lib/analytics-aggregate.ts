// ============================================================
// ANALYTICS AGGREGATION (pure, testable)
//
// Business definitions — deliberately identical to the rest of
// the app (no competing definitions):
//   - Revenue ......... paid invoices only, bucketed by paid_at
//   - Expenses ........ expenses.date within the range
//   - Profit .......... paid revenue - expenses
//   - Time ............ actual time_entries (duration_minutes)
//   - Tasks ........... existing task statuses/priorities
//   - Projects ........ existing project status/progress
//   - Outstanding ..... sent/overdue invoices (current state)
//
// The fetch window is [prevStart, end], so every entity is split
// into current-period and previous-period buckets from the SAME
// rows — no double fetching for KPI trend comparisons.
// ============================================================

import {
  buildBucketSeries,
  instantDayKey,
  instantMonthKey,
  instantWeekKey,
  pickGranularity,
  type BucketGranularity,
  type ResolvedRange,
} from './analytics-date-range';
import { dateKeyInTimeZone } from './timezone';
import type {
  AnalyticsRawData,
  AnalyticsExpenseRow,
  AnalyticsInvoiceRow,
  AnalyticsProjectRow,
  AnalyticsTaskRow,
  AnalyticsTimeEntryRow,
} from '../queries/analytics';

export interface BreakdownItem {
  id: string;
  name: string;
  value: number;
  count: number;
}

export interface CountItem {
  key: string;
  label: string;
  count: number;
}

export interface MonthlyFinancePoint {
  key: string; // yyyy-MM
  label: string; // "Aug"
  revenue: number;
  expenses: number;
  profit: number;
}

export interface TimeSeriesPoint {
  key: string;
  label: string;
  minutes: number;
  billableMinutes: number;
}

export interface ProductivityPoint {
  key: string;
  label: string;
  completed: number;
  created: number;
}

export interface ProjectAnalyticsRow {
  id: string;
  name: string;
  status: string;
  progress: number;
  client_name: string | null;
  hoursMinutes: number;
  revenue: number;
  expenses: number;
  profit: number;
}

export interface ClientAnalyticsRow {
  id: string;
  name: string;
  revenue: number;
  projectCount: number;
  hoursMinutes: number;
  outstandingTotal: number;
  outstandingCount: number;
  expenses: number;
  profit: number;
}

export interface AnalyticsKpis {
  revenue: number;
  revenuePrev: number;
  expenses: number;
  expensesPrev: number;
  profit: number;
  profitPrev: number;
  hoursMinutes: number;
  hoursPrevMinutes: number;
  billableMinutes: number;
  nonBillableMinutes: number;
  billableValue: number;
  tasksCompleted: number;
  tasksCompletedPrev: number;
  tasksCreated: number;
  activeProjects: number;
  projectsCreated: number;
  projectsCreatedPrev: number;
  outstandingTotal: number;
  outstandingCount: number;
  overdueTasks: number;
  completionRate: number | null; // completed / created in period
  expenseRatio: number | null; // expenses / revenue in period
}

export interface AnalyticsData {
  kpis: AnalyticsKpis;
  monthly: MonthlyFinancePoint[];
  timeSeries: TimeSeriesPoint[];
  timeGranularity: BucketGranularity;
  productivity: ProductivityPoint[];
  revenueByClient: BreakdownItem[];
  revenueByProject: BreakdownItem[];
  expensesByCategory: BreakdownItem[];
  timeByProject: BreakdownItem[];
  timeByClient: BreakdownItem[];
  tasksByStatus: CountItem[];
  tasksByPriority: CountItem[];
  projectsByStatus: CountItem[];
  projects: ProjectAnalyticsRow[];
  clients: ClientAnalyticsRow[];
  overdueTaskTitles: string[];
}

// ------------------------------------------------------------
// helpers
// ------------------------------------------------------------

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

const ACTIVE_PROJECT_STATUSES = new Set(['not_started', 'planning', 'in_progress', 'review']);
const OPEN_TASK_STATUSES = new Set(['todo', 'in_progress', 'review']);

const STATUS_LABELS: Record<string, string> = {
  todo: 'To Do',
  in_progress: 'In Progress',
  review: 'In Review',
  done: 'Done',
  cancelled: 'Cancelled',
  not_started: 'Not Started',
  planning: 'Planning',
  completed: 'Completed',
};

const PRIORITY_LABELS: Record<string, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  urgent: 'Urgent',
};

function statusLabel(key: string): string {
  return STATUS_LABELS[key] ?? key;
}

/** Is `iso` inside [windowStart, windowEnd)? */
function inWindow(iso: string | null | undefined, start: Date, end: Date): boolean {
  if (!iso) return false;
  const t = new Date(iso).getTime();
  return t >= start.getTime() && t < end.getTime();
}

/** Is a date-only key inside [startKey, endKey)? (keys sort lexicographically) */
function keyInWindow(key: string | null | undefined, startKey: string, endKey: string): boolean {
  if (!key) return false;
  return key >= startKey && key < endKey;
}

/** Effective hourly rate for a time entry (explicit > project > none). */
function entryRate(entry: AnalyticsTimeEntryRow): number {
  const rate = entry.hourly_rate ?? entry.project_hourly_rate ?? null;
  return rate == null ? 0 : Number(rate);
}

function buildBreakdown(
  entries: Array<{ id: string; name: string; value: number }>,
  fallbackName: string
): BreakdownItem[] {
  const map = new Map<string, BreakdownItem>();
  for (const e of entries) {
    const key = e.id || 'unassigned';
    const entry = map.get(key) || { id: key, name: e.name || fallbackName, value: 0, count: 0 };
    entry.value += e.value;
    entry.count += 1;
    map.set(key, entry);
  }
  return [...map.values()]
    .map((i) => ({ ...i, value: round2(i.value) }))
    .sort((a, b) => b.value - a.value);
}

// ------------------------------------------------------------
// main build
// ------------------------------------------------------------

export function buildAnalyticsData(
  raw: AnalyticsRawData,
  range: ResolvedRange,
  timeZone: string,
  now: Date = new Date()
): AnalyticsData {
  const { start, end, startKey, endKey, prevStart, prevStartKey } = range;

  // ---- split every entity into current / previous buckets ----
  const currentInvoices: AnalyticsInvoiceRow[] = [];
  const prevInvoices: AnalyticsInvoiceRow[] = [];
  for (const inv of raw.invoices) {
    if (inWindow(inv.paid_at, start, end)) currentInvoices.push(inv);
    else if (inWindow(inv.paid_at, prevStart, start)) prevInvoices.push(inv);
  }

  const currentExpenses: AnalyticsExpenseRow[] = [];
  const prevExpenses: AnalyticsExpenseRow[] = [];
  for (const exp of raw.expenses) {
    if (keyInWindow(exp.date, startKey, endKey)) currentExpenses.push(exp);
    else if (keyInWindow(exp.date, prevStartKey, startKey)) prevExpenses.push(exp);
  }

  const currentEntries: AnalyticsTimeEntryRow[] = [];
  const prevEntries: AnalyticsTimeEntryRow[] = [];
  for (const entry of raw.timeEntries) {
    if (inWindow(entry.start_time, start, end)) currentEntries.push(entry);
    else if (inWindow(entry.start_time, prevStart, start)) prevEntries.push(entry);
  }

  // ---- KPIs ----
  const revenue = round2(currentInvoices.reduce((s, i) => s + i.total, 0));
  const revenuePrev = round2(prevInvoices.reduce((s, i) => s + i.total, 0));
  const expenses = round2(currentExpenses.reduce((s, e) => s + e.amount, 0));
  const expensesPrev = round2(prevExpenses.reduce((s, e) => s + e.amount, 0));
  const profit = round2(revenue - expenses);
  const profitPrev = round2(revenuePrev - expensesPrev);

  const hoursMinutes = currentEntries.reduce((s, e) => s + e.duration_minutes, 0);
  const hoursPrevMinutes = prevEntries.reduce((s, e) => s + e.duration_minutes, 0);
  const billableMinutes = currentEntries
    .filter((e) => e.is_billable)
    .reduce((s, e) => s + e.duration_minutes, 0);
  const nonBillableMinutes = hoursMinutes - billableMinutes;
  const billableValue = round2(
    currentEntries
      .filter((e) => e.is_billable)
      .reduce((s, e) => s + (e.duration_minutes / 60) * entryRate(e), 0)
  );

  const tasks = raw.tasks as AnalyticsTaskRow[];
  const tasksCompleted = tasks.filter((t) => inWindow(t.completed_at, start, end)).length;
  const tasksCompletedPrev = tasks.filter((t) => inWindow(t.completed_at, prevStart, start)).length;
  const tasksCreated = tasks.filter((t) => inWindow(t.created_at, start, end)).length;

  const projects = raw.projects as AnalyticsProjectRow[];
  const activeProjects = projects.filter((p) => ACTIVE_PROJECT_STATUSES.has(p.status)).length;
  const projectsCreated = projects.filter((p) => inWindow(p.created_at, start, end)).length;
  const projectsCreatedPrev = projects.filter((p) => inWindow(p.created_at, prevStart, start)).length;

  const outstandingTotal = round2(raw.outstanding.reduce((s, o) => s + o.total, 0));
  const outstandingCount = raw.outstanding.length;

  const overdueTasks = tasks.filter(
    (t) =>
      OPEN_TASK_STATUSES.has(t.status) &&
      t.due_date &&
      t.due_date < dateKeyInTimeZone(now, timeZone)
  );
  const overdueTaskTitles = overdueTasks
    .sort((a, b) => (a.due_date ?? '').localeCompare(b.due_date ?? ''))
    .slice(0, 5)
    .map((t) => t.title);

  const completionRate =
    tasksCreated > 0 ? Math.round((tasksCompleted / tasksCreated) * 100) : null;
  const expenseRatio = revenue > 0 ? round2((expenses / revenue) * 100) : null;

  // ---- monthly finance series (current range only) ----
  const monthPoints = buildBucketSeries(startKey, endKey, 'month', timeZone);
  const monthly: MonthlyFinancePoint[] = monthPoints.map((p) => ({
    key: p.key,
    label: p.label,
    revenue: 0,
    expenses: 0,
    profit: 0,
  }));
  const monthIndex = new Map(monthly.map((p, i) => [p.key, i]));
  for (const inv of currentInvoices) {
    const key = instantMonthKey(inv.paid_at, timeZone);
    const i = monthIndex.get(key);
    if (i !== undefined) monthly[i].revenue += inv.total;
  }
  for (const exp of currentExpenses) {
    const key = exp.date.slice(0, 7);
    const i = monthIndex.get(key);
    if (i !== undefined) monthly[i].expenses += exp.amount;
  }
  for (const p of monthly) {
    p.revenue = round2(p.revenue);
    p.expenses = round2(p.expenses);
    p.profit = round2(p.revenue - p.expenses);
  }

  // ---- time series (day/week/month buckets) ----
  const rangeDays = Math.max(1, Math.round((end.getTime() - start.getTime()) / 86_400_000));
  const timeGranularity = pickGranularity(rangeDays);
  const timeBuckets = buildBucketSeries(startKey, endKey, timeGranularity, timeZone);
  const timeSeries: TimeSeriesPoint[] = timeBuckets.map((p) => ({
    key: p.key,
    label: p.label,
    minutes: 0,
    billableMinutes: 0,
  }));
  const timeIndex = new Map(timeSeries.map((p, i) => [p.key, i]));
  const entryBucketKey = (e: AnalyticsTimeEntryRow): string => {
    if (timeGranularity === 'day') return instantDayKey(e.start_time, timeZone);
    if (timeGranularity === 'week') return instantWeekKey(e.start_time, timeZone);
    return instantMonthKey(e.start_time, timeZone);
  };
  for (const e of currentEntries) {
    const i = timeIndex.get(entryBucketKey(e));
    if (i === undefined) continue;
    timeSeries[i].minutes += e.duration_minutes;
    if (e.is_billable) timeSeries[i].billableMinutes += e.duration_minutes;
  }

  // ---- weekly productivity (created vs completed) ----
  const prodBuckets = buildBucketSeries(startKey, endKey, 'week', timeZone);
  const productivity: ProductivityPoint[] = prodBuckets.map((p) => ({
    key: p.key,
    label: p.label,
    completed: 0,
    created: 0,
  }));
  const prodIndex = new Map(productivity.map((p, i) => [p.key, i]));
  for (const t of tasks) {
    if (t.completed_at && inWindow(t.completed_at, start, end)) {
      const i = prodIndex.get(instantWeekKey(t.completed_at, timeZone));
      if (i !== undefined) productivity[i].completed += 1;
    }
    if (inWindow(t.created_at, start, end)) {
      const i = prodIndex.get(instantWeekKey(t.created_at, timeZone));
      if (i !== undefined) productivity[i].created += 1;
    }
  }

  // ---- revenue breakdowns ----
  const revenueByClient = buildBreakdown(
    currentInvoices.map((i) => ({ id: i.client_id ?? '', name: i.client_name ?? '', value: i.total })),
    'Unknown client'
  );
  const revenueByProject = buildBreakdown(
    currentInvoices.map((i) => ({ id: i.project_id ?? '', name: i.project_name ?? '', value: i.total })),
    'Unassigned'
  );

  // ---- expenses by category ----
  const expensesByCategory = buildBreakdown(
    currentExpenses.map((e) => ({ id: e.category || 'other', name: e.category || 'Other', value: e.amount })),
    'Other'
  );

  // ---- time breakdowns ----
  const timeByProject = buildBreakdown(
    currentEntries.map((e) => ({
      id: e.project_id ?? '',
      name: e.project_name ?? '',
      value: e.duration_minutes,
    })),
    'Unassigned'
  );
  const timeByClient = buildBreakdown(
    currentEntries.map((e) => ({ id: e.client_id ?? '', name: e.client_name ?? '', value: e.duration_minutes })),
    'Unassigned'
  );

  // ---- tasks by status / priority (current state) ----
  const tasksByStatus: CountItem[] = [];
  for (const status of ['todo', 'in_progress', 'review', 'done', 'cancelled']) {
    const count = tasks.filter((t) => t.status === status).length;
    if (count > 0) tasksByStatus.push({ key: status, label: statusLabel(status), count });
  }
  const tasksByPriority: CountItem[] = [];
  for (const priority of ['low', 'medium', 'high', 'urgent']) {
    const count = tasks.filter((t) => t.priority === priority).length;
    if (count > 0) tasksByPriority.push({ key: priority, label: PRIORITY_LABELS[priority] ?? priority, count });
  }

  // ---- projects ----
  const projectsByStatus: CountItem[] = [];
  for (const status of ['not_started', 'planning', 'in_progress', 'review', 'completed', 'cancelled']) {
    const count = projects.filter((p) => p.status === status).length;
    if (count > 0) projectsByStatus.push({ key: status, label: statusLabel(status), count });
  }

  const projectRows: ProjectAnalyticsRow[] = projects.map((p) => {
    const hours = currentEntries
      .filter((e) => e.project_id === p.id)
      .reduce((s, e) => s + e.duration_minutes, 0);
    const rev = currentInvoices
      .filter((i) => i.project_id === p.id)
      .reduce((s, i) => s + i.total, 0);
    const exp = currentExpenses
      .filter((e) => e.project_id === p.id)
      .reduce((s, e) => s + e.amount, 0);
    return {
      id: p.id,
      name: p.name,
      status: p.status,
      progress: p.progress,
      client_name: p.client_name,
      hoursMinutes: hours,
      revenue: round2(rev),
      expenses: round2(exp),
      profit: round2(rev - exp),
    };
  });

  // ---- clients (union of every client attribution source) ----
  const clientMap = new Map<string, ClientAnalyticsRow>();
  const ensureClient = (id: string | null, name: string | null): string => {
    const key = id || 'unassigned';
    if (!clientMap.has(key)) {
      clientMap.set(key, {
        id: key,
        name: name || 'Unassigned',
        revenue: 0,
        projectCount: 0,
        hoursMinutes: 0,
        outstandingTotal: 0,
        outstandingCount: 0,
        expenses: 0,
        profit: 0,
      });
    } else if (name && clientMap.get(key)!.name === 'Unassigned') {
      clientMap.get(key)!.name = name;
    }
    return key;
  };

  for (const inv of currentInvoices) {
    const key = ensureClient(inv.client_id, inv.client_name);
    const row = clientMap.get(key)!;
    row.revenue += inv.total;
  }
  for (const p of projects) {
    const key = ensureClient(p.client_id, p.client_name);
    clientMap.get(key)!.projectCount += 1;
  }
  for (const e of currentEntries) {
    const key = ensureClient(e.client_id, e.client_name);
    clientMap.get(key)!.hoursMinutes += e.duration_minutes;
  }
  for (const o of raw.outstanding) {
    const key = ensureClient(o.client_id, o.client_name);
    const row = clientMap.get(key)!;
    row.outstandingTotal += o.total;
    row.outstandingCount += 1;
  }
  for (const exp of currentExpenses) {
    const key = ensureClient(exp.client_id, exp.client_name);
    clientMap.get(key)!.expenses += exp.amount;
  }

  const clients: ClientAnalyticsRow[] = [...clientMap.values()]
    .map((c) => ({
      ...c,
      revenue: round2(c.revenue),
      outstandingTotal: round2(c.outstandingTotal),
      expenses: round2(c.expenses),
      profit: round2(c.revenue - c.expenses),
    }))
    .sort((a, b) => b.revenue - a.revenue || b.hoursMinutes - a.hoursMinutes);

  return {
    kpis: {
      revenue,
      revenuePrev,
      expenses,
      expensesPrev,
      profit,
      profitPrev,
      hoursMinutes,
      hoursPrevMinutes,
      billableMinutes,
      nonBillableMinutes,
      billableValue,
      tasksCompleted,
      tasksCompletedPrev,
      tasksCreated,
      activeProjects,
      projectsCreated,
      projectsCreatedPrev,
      outstandingTotal,
      outstandingCount,
      overdueTasks: overdueTasks.length,
      completionRate,
      expenseRatio,
    },
    monthly,
    timeSeries,
    timeGranularity,
    productivity,
    revenueByClient,
    revenueByProject,
    expensesByCategory,
    timeByProject,
    timeByClient,
    tasksByStatus,
    tasksByPriority,
    projectsByStatus,
    projects: projectRows,
    clients,
    overdueTaskTitles,
  };
}


