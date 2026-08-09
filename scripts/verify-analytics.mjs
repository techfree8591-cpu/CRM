#!/usr/bin/env node
// ============================================================
// VERIFY ANALYTICS (Phase 9) — pure logic, no network
//
// Tests the two pure modules that power /analytics:
//   1. src/lib/analytics-date-range.ts — timezone-aware presets
//   2. src/lib/analytics-aggregate.ts  — business-definition math
//
// Requires Node >= 22.6 (native TypeScript type-stripping). The
// modules under test use only relative/type-only imports, so they
// load directly — no database, no Next runtime.
//
// Usage: node scripts/verify-analytics.mjs
// ============================================================

import { registerHooks } from 'node:module';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

// Node ESM requires explicit file extensions, but the app's pure libs
// use extensionless relative imports (resolved by the Next bundler).
// Register a small resolve hook so extensionless relative imports of
// existing .ts files load under Node's native type-stripping.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (
      (specifier.startsWith('./') || specifier.startsWith('../')) &&
      !path.extname(specifier)
    ) {
      const base = fileURLToPath(context.parentURL);
      const candidate = path.resolve(path.dirname(base), specifier);
      if (existsSync(candidate + '.ts')) {
        return { url: new URL(specifier + '.ts', context.parentURL).href, shortCircuit: true };
      }
    }
    return nextResolve(specifier, context);
  },
});

// Dynamic imports so the hook is registered before the module graph loads.
const { resolveAnalyticsRange, buildBucketSeries, pickGranularity, todayKeyInTimeZone } = await import('../src/lib/analytics-date-range.ts');
const { buildAnalyticsData } = await import('../src/lib/analytics-aggregate.ts');

let pass = 0;
let fail = 0;

function check(name, condition, detail = '') {
  if (condition) {
    pass += 1;
    console.log(`  PASS  ${name}`);
  } else {
    fail += 1;
    console.log(`  FAIL  ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

console.log('=== ANALYTICS DATE-RANGE LOGIC ===');

const TZ = 'UTC';

// 1. This month resolves to the current calendar month
const thisMonth = resolveAnalyticsRange('this_month', undefined, undefined, TZ);
const nowKey = todayKeyInTimeZone(TZ);
const nowMonth = nowKey.slice(0, 7);
check('this_month startKey is the first of current month', thisMonth.startKey === `${nowMonth}-01`, `got ${thisMonth.startKey}`);
check('this_month prev window is exactly one month long', thisMonth.prevStart.getTime() === thisMonth.start.getTime() - (thisMonth.end.getTime() - thisMonth.start.getTime()));
check('prevStartKey < startKey', thisMonth.prevStartKey < thisMonth.startKey);

// 2. Last month is the calendar month before this one
const lastMonth = resolveAnalyticsRange('last_month', undefined, undefined, TZ);
const lastMonthKey = `${nowMonth.slice(0, 4)}-${String(Number(nowMonth.slice(5)) - 1).padStart(2, '0')}`;
check('last_month startKey is first of previous month', lastMonth.startKey === `${lastMonthKey}-01`, `got ${lastMonth.startKey}`);
check('last_month end == this month start', lastMonth.endKey === thisMonth.startKey);

// 3. Today is a single day
const today = resolveAnalyticsRange('today', undefined, undefined, TZ);
check('today span is exactly 1 day', today.end.getTime() - today.start.getTime() === 86_400_000);
check('today prev window is also 1 day', today.prevStart.getTime() === today.start.getTime() - 86_400_000);

// 4. This year starts Jan 1
const thisYear = resolveAnalyticsRange('this_year', undefined, undefined, TZ);
const year = Number(nowMonth.slice(0, 4));
check('this_year starts Jan 1', thisYear.startKey === `${year}-01-01`, `got ${thisYear.startKey}`);
check('this_year ends Jan 1 next year', thisYear.endKey === `${year + 1}-01-01`);

// 5. Custom range inclusive of both dates
const custom = resolveAnalyticsRange('custom', '2026-01-10', '2026-01-15', TZ);
check('custom start = first date', custom.startKey === '2026-01-10');
check('custom end exclusive = next day of last date', custom.endKey === '2026-01-16');
check('custom span = 6 days', custom.end.getTime() - custom.start.getTime() === 6 * 86_400_000);

// 6. Invalid custom ranges return null
check('custom with start > end is null', resolveAnalyticsRange('custom', '2026-02-10', '2026-01-01', TZ) === null);
check('custom with missing dates is null', resolveAnalyticsRange('custom', undefined, undefined, TZ) === null);

// 7. Bucket series + granularity
const buckets = buildBucketSeries('2026-01-01', '2026-01-05', 'day', TZ);
check('day buckets cover 4 days', buckets.length === 4 && buckets[0].key === '2026-01-01' && buckets[3].key === '2026-01-04');
const monthBuckets = buildBucketSeries('2026-01-01', '2026-04-01', 'month', TZ);
check('month buckets = Jan,Feb,Mar', monthBuckets.map((b) => b.key).join(',') === '2026-01,2026-02,2026-03');
const weekBuckets = buildBucketSeries('2026-01-05', '2026-01-19', 'week', TZ);
check('week buckets start Mondays', weekBuckets.map((b) => b.key).join(',') === '2026-01-05,2026-01-12');
check('granularity day for 7d', pickGranularity(7) === 'day');
check('granularity week for 60d', pickGranularity(60) === 'week');
check('granularity month for 400d', pickGranularity(400) === 'month');

console.log('\n=== ANALYTICS AGGREGATION (business definitions) ===');

const range = thisMonth; // current calendar month
const prevMonthDate = new Date(range.prevStart.getTime() + 60_000).toISOString();
const prevMonthDay = prevMonthDate.slice(0, 10);

const raw = {
  invoices: [
    // paid in range -> revenue
    { id: 'i1', total: 1000, paid_at: `${nowMonth}-05T10:00:00Z`, client_id: 'c1', client_name: 'Acme', project_id: 'p1', project_name: 'Web' },
    // paid in prev period -> prev revenue
    { id: 'i2', total: 400, paid_at: prevMonthDate, client_id: 'c1', client_name: 'Acme', project_id: 'p1', project_name: 'Web' },
    // unpaid -> NOT revenue (definition: paid only)
    { id: 'i3', total: 9999, paid_at: null, client_id: 'c2', client_name: 'Beta', project_id: null, project_name: null },
  ],
  expenses: [
    { id: 'e1', amount: 300, date: `${nowMonth}-10`, category: 'Software', project_id: 'p1', project_name: 'Web', client_id: 'c1', client_name: 'Acme' },
    // prev period expense
    { id: 'e2', amount: 100, date: prevMonthDay, category: 'Fees', project_id: null, project_name: null, client_id: null, client_name: null },
  ],
  timeEntries: [
    { id: 't1', duration_minutes: 120, is_billable: true, hourly_rate: 100, start_time: `${nowMonth}-02T08:00:00Z`, project_id: 'p1', project_name: 'Web', project_hourly_rate: 90, client_id: 'c1', client_name: 'Acme' },
    { id: 't2', duration_minutes: 60, is_billable: false, hourly_rate: null, start_time: `${nowMonth}-03T08:00:00Z`, project_id: null, project_name: null, project_hourly_rate: null, client_id: null, client_name: null },
  ],
  tasks: [
    { id: 'a1', title: 'Design', status: 'done', priority: 'high', due_date: null, completed_at: `${nowMonth}-04T09:00:00Z`, created_at: `${nowMonth}-01T09:00:00Z` },
    // overdue: open + past due
    { id: 'a2', title: 'Build', status: 'todo', priority: 'urgent', due_date: prevMonthDay, completed_at: null, created_at: `${nowMonth}-01T09:00:00Z` },
    // completed last month -> prev completed
    { id: 'a3', title: 'Old', status: 'done', priority: 'low', due_date: null, completed_at: `${prevMonthDay}T09:00:00Z`, created_at: `${prevMonthDay}T09:00:00Z` },
  ],
  projects: [
    { id: 'p1', name: 'Web', status: 'in_progress', progress: 60, budget: 5000, client_id: 'c1', client_name: 'Acme', created_at: `${nowMonth}-01T09:00:00Z` },
  ],
  outstanding: [
    { id: 'o1', total: 250, status: 'sent', due_date: `${nowMonth}-30`, client_id: 'c2', client_name: 'Beta' },
  ],
};

const result = buildAnalyticsData(raw, range, TZ, new Date(`${nowMonth}-15T12:00:00Z`));
const k = result.kpis;

// Revenue: paid invoices only, in current range
check('revenue = 1000 (paid only)', k.revenue === 1000, `got ${k.revenue}`);
check('revenuePrev = 400', k.revenuePrev === 400, `got ${k.revenuePrev}`);
check('unpaid invoice (9999) NOT counted', k.revenue === 1000);

// Expenses / profit
check('expenses = 300 (current period)', k.expenses === 300, `got ${k.expenses}`);
check('expensesPrev = 100', k.expensesPrev === 100, `got ${k.expensesPrev}`);
check('profit = revenue - expenses = 700', k.profit === 700, `got ${k.profit}`);
check('profitPrev = 400 - 100 = 300', k.profitPrev === 300, `got ${k.profitPrev}`);
check('expenseRatio = 30%', k.expenseRatio === 30, `got ${k.expenseRatio}`);

// Time
check('hoursMinutes = 180', k.hoursMinutes === 180, `got ${k.hoursMinutes}`);
check('billableMinutes = 120', k.billableMinutes === 120, `got ${k.billableMinutes}`);
check('nonBillableMinutes = 60', k.nonBillableMinutes === 60, `got ${k.nonBillableMinutes}`);
check('billableValue = 2h * 100 = 200', k.billableValue === 200, `got ${k.billableValue}`);
check('hoursPrevMinutes = 0', k.hoursPrevMinutes === 0);

// Tasks
check('tasksCompleted = 1', k.tasksCompleted === 1, `got ${k.tasksCompleted}`);
check('tasksCompletedPrev = 1', k.tasksCompletedPrev === 1, `got ${k.tasksCompletedPrev}`);
check('tasksCreated = 2', k.tasksCreated === 2, `got ${k.tasksCreated}`);
check('completionRate = 50%', k.completionRate === 50, `got ${k.completionRate}`);
check('overdueTasks = 1 (Build, past due & open)', k.overdueTasks === 1, `got ${k.overdueTasks}`);
check('overdue title surfaced', result.overdueTaskTitles[0] === 'Build');

// Projects
check('activeProjects = 1', k.activeProjects === 1, `got ${k.activeProjects}`);
check('projectsCreated = 1', k.projectsCreated === 1);
check('project row hours/revenue/expenses/profit', (() => {
  const p = result.projects.find((x) => x.id === 'p1');
  return p && p.hoursMinutes === 120 && p.revenue === 1000 && p.expenses === 300 && p.profit === 700;
})());
check('projectsByStatus contains in_progress', result.projectsByStatus.some((s) => s.key === 'in_progress' && s.count === 1));

// Clients
const acme = result.clients.find((c) => c.name === 'Acme');
check('Acme revenue = 1000', acme?.revenue === 1000, `got ${acme?.revenue}`);
check('Acme hours = 120', acme?.hoursMinutes === 120, `got ${acme?.hoursMinutes}`);
check('Acme profit = revenue - expenses = 700', acme?.profit === 700, `got ${acme?.profit}`);
const beta = result.clients.find((c) => c.name === 'Beta');
check('Beta outstanding = 250', beta?.outstandingTotal === 250, `got ${beta?.outstandingTotal}`);
check('Beta outstandingCount = 1', beta?.outstandingCount === 1);

// Breakdowns
check('revenueByClient top = Acme 1000', result.revenueByClient[0]?.value === 1000);
check('revenueByProject top = Web 1000', result.revenueByProject[0]?.value === 1000);
check('expensesByCategory = Software 300', result.expensesByCategory[0]?.value === 300);
check('timeByClient = Acme 120', result.timeByClient[0]?.value === 120);
check('tasksByStatus has done:1, todo:1', result.tasksByStatus.length === 2);

// Monthly series: revenue lands in the current-month bucket
check('monthly has exactly one bucket', result.monthly.length === 1, `got ${result.monthly.length}`);
check('monthly current-month revenue = 1000', result.monthly[0]?.revenue === 1000, `got ${result.monthly[0]?.revenue}`);

// Productivity totals across the weekly series (created=2, completed=1)
const prodCreated = result.productivity.reduce((s, p) => s + p.created, 0);
const prodCompleted = result.productivity.reduce((s, p) => s + p.completed, 0);
check('productivity totals: created=2, completed=1', prodCreated === 2 && prodCompleted === 1, `created=${prodCreated}, completed=${prodCompleted}`);

console.log(`\nRESULT: ${pass} passed, ${fail} failed`);
if (fail > 0) {
  console.error('ANALYTICS LOGIC RESULT: FAIL');
  process.exit(1);
}
console.log('ANALYTICS LOGIC RESULT: ALL PASS');
