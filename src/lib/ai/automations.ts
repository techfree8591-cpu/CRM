// ============================================================
// AUTOMATION ENGINE (pure, deterministic, on-demand)
//
// Safe internal automations that DETECT issues in the user's
// data. Nothing here runs on a schedule or writes to the
// database — the API route (`/api/ai/automations`) invokes these
// checks explicitly and optionally records ONE activity entry.
//
// Detections:
//   - overdue invoices
//   - overdue tasks
//   - approaching project deadlines (next N days)
//   - at-risk projects (low progress near deadline)
// ============================================================

import { differenceInCalendarDays, parseISO } from 'date-fns';
import type { AutomationCheckResult, AiListItem } from './types';

export interface AutomationInput {
  today_key: string; // yyyy-MM-dd
  tasks: Array<{
    id: string;
    title: string;
    status: string;
    priority: string;
    due_date: string | null;
    project_name?: string | null;
  }>;
  projects: Array<{
    id: string;
    name: string;
    status: string;
    deadline: string | null;
    progress: number;
    client_name?: string | null;
  }>;
  invoices: Array<{
    id: string;
    invoice_number: string;
    status: string;
    due_date: string;
    total: number;
    client_name?: string | null;
  }>;
}

const ACTIVE_TASK_STATUSES = new Set(['todo', 'in_progress', 'review']);
const ACTIVE_PROJECT_STATUSES = new Set([
  'not_started',
  'planning',
  'in_progress',
  'review',
]);

function daysBetween(dateKey: string, todayKey: string): number {
  return differenceInCalendarDays(parseISO(dateKey), parseISO(todayKey));
}

export function detectOverdueInvoices(input: AutomationInput): AiListItem[] {
  const items: AiListItem[] = [];
  for (const inv of input.invoices) {
    if (inv.status === 'cancelled') continue;
    const days = daysBetween(inv.due_date, input.today_key);
    const overdue = inv.status === 'overdue' || (inv.status === 'sent' && days < 0);
    if (overdue) {
      items.push({
        id: `invoice-${inv.id}`,
        kind: 'invoice',
        title: `${inv.invoice_number} · ${inv.client_name ?? 'Unknown client'}`,
        reason: `${days > 0 ? `Overdue by ${Math.abs(days)} day${Math.abs(days) === 1 ? '' : 's'}` : 'Overdue'} · ${inv.total.toLocaleString(undefined, {
          style: 'currency',
          currency: 'USD',
          maximumFractionDigits: 0,
        })}`,
        action: 'Send a payment reminder.',
        severity: days <= -7 ? 'critical' : 'warning',
      });
    }
  }
  return items;
}

export function detectOverdueTasks(input: AutomationInput): AiListItem[] {
  const items: AiListItem[] = [];
  for (const t of input.tasks) {
    if (!ACTIVE_TASK_STATUSES.has(t.status)) continue;
    if (!t.due_date) continue;
    const days = daysBetween(t.due_date, input.today_key);
    if (days < 0) {
      items.push({
        id: `task-${t.id}`,
        kind: 'task',
        title: t.title,
        reason: `Overdue by ${Math.abs(days)} day${Math.abs(days) === 1 ? '' : 's'}${t.project_name ? ` · ${t.project_name}` : ''}`,
        action: 'Complete or reschedule this task.',
        severity: days <= -3 ? 'critical' : 'warning',
      });
    }
  }
  return items;
}

/** Projects with a deadline within `withinDays` days (or already past). */
export function detectApproachingDeadlines(
  input: AutomationInput,
  withinDays = 7
): AiListItem[] {
  const items: AiListItem[] = [];
  for (const p of input.projects) {
    if (!ACTIVE_PROJECT_STATUSES.has(p.status)) continue;
    if (!p.deadline) continue;
    const days = daysBetween(p.deadline, input.today_key);
    if (days >= 0 && days <= withinDays) {
      items.push({
        id: `project-${p.id}`,
        kind: 'project',
        title: p.name,
        reason: `Deadline in ${days} day${days === 1 ? '' : 's'} · ${p.progress}% complete`,
        action: p.progress < 80 ? 'Push progress forward.' : 'Finalise remaining work.',
        severity: days <= 2 || p.progress < 50 ? 'warning' : 'info',
      });
    }
  }
  return items;
}

/** Active projects with low progress close to the deadline (risk of slipping). */
export function detectAtRiskProjects(input: AutomationInput): AiListItem[] {
  const items: AiListItem[] = [];
  for (const p of input.projects) {
    if (!ACTIVE_PROJECT_STATUSES.has(p.status)) continue;
    if (!p.deadline) continue;
    const days = daysBetween(p.deadline, input.today_key);
    if (days < 0 || days > 14) continue;
    const isAtRisk = p.progress < 30 || (days <= 7 && p.progress < 50);
    if (isAtRisk) {
      items.push({
        id: `project-${p.id}`,
        kind: 'project',
        title: p.name,
        reason: `${p.progress}% complete with ${days < 0 ? 'deadline passed' : `${days} day${days === 1 ? '' : 's'} to deadline`}`,
        action: 'Prioritise this project — risk of missing the deadline.',
        severity: days < 0 || p.progress < 30 ? 'critical' : 'warning',
      });
    }
  }
  return items;
}

/** Run every detection and aggregate a short human summary. */
export function runAutomationChecks(
  input: AutomationInput,
  withinDays = 7
): AutomationCheckResult {
  const overdue_invoices = detectOverdueInvoices(input);
  const overdue_tasks = detectOverdueTasks(input);
  const approaching_deadlines = detectApproachingDeadlines(input, withinDays);
  const at_risk_projects = detectAtRiskProjects(input);

  const total = overdue_invoices.length + overdue_tasks.length + approaching_deadlines.length + at_risk_projects.length;

  const parts: string[] = [];
  if (overdue_invoices.length) parts.push(`${overdue_invoices.length} overdue invoice${overdue_invoices.length === 1 ? '' : 's'}`);
  if (overdue_tasks.length) parts.push(`${overdue_tasks.length} overdue task${overdue_tasks.length === 1 ? '' : 's'}`);
  if (approaching_deadlines.length) parts.push(`${approaching_deadlines.length} deadline${approaching_deadlines.length === 1 ? '' : 's'} in the next ${withinDays} days`);
  if (at_risk_projects.length) parts.push(`${at_risk_projects.length} at-risk project${at_risk_projects.length === 1 ? '' : 's'}`);

  const summary =
    total === 0
      ? `No issues detected — ${input.tasks.length} task${input.tasks.length === 1 ? '' : 's'} and ${input.projects.length} project${input.projects.length === 1 ? '' : 's'} look on track.`
      : `Found ${total} item${total === 1 ? '' : 's'} needing attention: ${parts.join(', ')}.`;

  return {
    run_at: new Date().toISOString(),
    overdue_invoices,
    overdue_tasks,
    approaching_deadlines,
    at_risk_projects,
    summary,
    total_attention_items: total,
  };
}
