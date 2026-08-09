// ============================================================
// SMART PROJECT INSIGHTS (pure, deterministic)
//
// For a single project, computes from real rows:
//   - progress
//   - overdue work (tasks past due, not done)
//   - remaining tasks
//   - tracked hours
//   - deadline risk (no fabricated predictions — derived from
//     progress vs days-to-deadline)
//   - revenue (paid invoices linked to the project, cash basis)
//   - expenses linked to the project
//   - profitability where the data supports it
// ============================================================

import { differenceInCalendarDays, parseISO } from 'date-fns';
import type { DeadlineRisk, ProjectInsight } from './types';

export interface ProjectInsightInput {
  project: {
    id: string;
    status: string;
    progress: number;
    deadline: string | null;
  };
  tasks: Array<{
    id: string;
    title: string;
    status: string;
    due_date: string | null;
  }>;
  time_entries: Array<{ duration_minutes: number }>;
  invoices: Array<{ status: string; total: number; paid_at: string | null }>;
  expenses: Array<{ amount: number }>;
  today_key: string; // yyyy-MM-dd
}

const ACTIVE_TASK_STATUSES = new Set(['todo', 'in_progress', 'review']);
const DONE = new Set(['done', 'cancelled']);

export function computeProjectInsight(input: ProjectInsightInput): ProjectInsight {
  const { project, today_key } = input;

  // ---- Overdue + remaining tasks ----
  const overdueTasks = input.tasks.filter(
    (t) =>
      ACTIVE_TASK_STATUSES.has(t.status) &&
      t.due_date &&
      t.due_date < today_key
  );
  const remainingTasks = input.tasks.filter((t) => !DONE.has(t.status));

  // ---- Tracked hours ----
  const trackedMinutes = input.time_entries.reduce(
    (sum, e) => sum + (Number(e.duration_minutes) || 0),
    0
  );
  const trackedHours = Math.round((trackedMinutes / 60) * 10) / 10;

  // ---- Deadline risk (only when a deadline exists) ----
  let deadlineRisk: DeadlineRisk = 'none';
  let daysToDeadline: number | null = null;
  if (project.deadline) {
    daysToDeadline = differenceInCalendarDays(
      parseISO(project.deadline),
      parseISO(today_key)
    );
    if (daysToDeadline < 0) {
      deadlineRisk = 'high';
    } else if (daysToDeadline <= 3) {
      deadlineRisk = project.progress >= 80 ? 'medium' : 'high';
    } else if (daysToDeadline <= 7) {
      deadlineRisk = project.progress >= 70 ? 'medium' : 'high';
    } else if (daysToDeadline <= 14) {
      deadlineRisk = project.progress < 40 ? 'medium' : 'low';
    } else {
      deadlineRisk = 'low';
    }
  }

  // ---- Finance: revenue (paid, cash basis) + expenses ----
  const revenue = input.invoices
    .filter((inv) => inv.status === 'paid')
    .reduce((sum, inv) => sum + (Number(inv.total) || 0), 0);
  const expenses = input.expenses.reduce(
    (sum, e) => sum + (Number(e.amount) || 0),
    0
  );
  const hasFinancialData = input.invoices.length > 0 || input.expenses.length > 0;
  const profit = hasFinancialData ? Math.round((revenue - expenses) * 100) / 100 : null;

  // ---- Human-readable insight lines ----
  const insights: string[] = [];
  insights.push(`${project.progress}% progress with ${remainingTasks.length} open task${remainingTasks.length === 1 ? '' : 's'}.`);
  if (overdueTasks.length > 0) {
    insights.push(`${overdueTasks.length} task${overdueTasks.length === 1 ? '' : 's'} past due.`);
  } else if (remainingTasks.length > 0) {
    insights.push('No overdue tasks — good pacing.');
  }
  insights.push(`${trackedHours}h tracked.`);
  if (project.deadline && daysToDeadline !== null) {
    if (deadlineRisk === 'high') {
      insights.push(
        `Deadline ${daysToDeadline < 0 ? `passed ${Math.abs(daysToDeadline)} day${Math.abs(daysToDeadline) === 1 ? '' : 's'} ago` : `in ${daysToDeadline} day${daysToDeadline === 1 ? '' : 's'}`} with only ${project.progress}% complete — at risk.`
      );
    } else if (deadlineRisk === 'medium') {
      insights.push(`Deadline in ${daysToDeadline} day${daysToDeadline === 1 ? '' : 's'} — keep the pace up.`);
    } else if (daysToDeadline >= 0) {
      insights.push(`Deadline in ${daysToDeadline} day${daysToDeadline === 1 ? '' : 's'} — comfortably on track.`);
    }
  } else {
    insights.push('No deadline set.');
  }
  if (hasFinancialData) {
    insights.push(
      `Revenue ${revenue.toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })} · Expenses ${expenses.toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })} · ${profit !== null && profit >= 0 ? 'Profit' : 'Loss'} ${Math.abs(profit ?? 0).toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })}.`
    );
  } else {
    insights.push('No invoices or expenses recorded for this project yet.');
  }

  return {
    project_id: project.id,
    progress: project.progress,
    overdue_tasks_count: overdueTasks.length,
    remaining_tasks_count: remainingTasks.length,
    tracked_hours: trackedHours,
    deadline: project.deadline,
    days_to_deadline: daysToDeadline,
    deadline_risk: deadlineRisk,
    revenue: Math.round(revenue * 100) / 100,
    expenses: Math.round(expenses * 100) / 100,
    profit,
    has_financial_data: hasFinancialData,
    insights,
  };
}
