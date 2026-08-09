// ============================================================
// DAILY PRIORITY ASSISTANT (pure, deterministic)
//
// Produces a ranked "today" list from the user's real data:
// overdue tasks, due dates, project deadlines, task priority,
// active projects, outstanding invoices and today's calendar
// events.
//
// Every `reason` is a FACT derived from DB rows. The ranking
// order is the recommendation. Both are returned so the UI can
// clearly separate them.
// ============================================================

import { differenceInCalendarDays, parseISO } from 'date-fns';
import type { AiListItem } from './types';

export interface PriorityInput {
  today_key: string; // yyyy-MM-dd (wall-clock, user's timezone)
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
    priority: string;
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
  events: Array<{
    id: string;
    title: string;
    event_type: string;
    start_time: string;
  }>;
}

interface Scored extends AiListItem {
  score: number;
}

const PRIORITY_WEIGHT: Record<string, number> = {
  urgent: 40,
  high: 25,
  medium: 10,
  low: 0,
};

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

/**
 * Rank the user's attention items for today.
 * Returns up to `limit` items sorted by score (desc).
 */
export function computeDailyPriorities(input: PriorityInput, limit = 8): AiListItem[] {
  const scored: Scored[] = [];
  const { today_key } = input;

  // ---- 1. Overdue tasks (highest urgency) ----
  for (const t of input.tasks) {
    if (!ACTIVE_TASK_STATUSES.has(t.status)) continue;
    if (!t.due_date) continue;
    const days = daysBetween(t.due_date, today_key);
    if (days < 0) {
      scored.push({
        id: `task-${t.id}`,
        kind: 'task',
        title: t.title,
        reason: `Task overdue by ${Math.abs(days)} day${Math.abs(days) === 1 ? '' : 's'} (was due ${t.due_date})`,
        action: 'Complete this overdue task or reschedule it today.',
        severity: days <= -3 ? 'critical' : 'warning',
        score: 100 + Math.abs(days) * 2 + (PRIORITY_WEIGHT[t.priority] ?? 0),
      });
    }
  }

  // ---- 2. Tasks due today ----
  for (const t of input.tasks) {
    if (!ACTIVE_TASK_STATUSES.has(t.status)) continue;
    if (!t.due_date) continue;
    const days = daysBetween(t.due_date, today_key);
    if (days === 0) {
      scored.push({
        id: `task-${t.id}`,
        kind: 'task',
        title: t.title,
        reason: 'Due today',
        action: 'Finish or progress this task before the day ends.',
        severity: t.priority === 'urgent' ? 'critical' : 'warning',
        score: 90 + (PRIORITY_WEIGHT[t.priority] ?? 0),
      });
    }
  }

  // ---- 3. High-priority active tasks (no due date, but important) ----
  for (const t of input.tasks) {
    if (!ACTIVE_TASK_STATUSES.has(t.status)) continue;
    if (!t.due_date && (t.priority === 'urgent' || t.priority === 'high')) {
      scored.push({
        id: `task-${t.id}`,
        kind: 'task',
        title: t.title,
        reason: `High-priority task${t.project_name ? ` · ${t.project_name}` : ''}`,
        action: 'Make time for this today.',
        severity: t.priority === 'urgent' ? 'warning' : 'info',
        score: 60 + (PRIORITY_WEIGHT[t.priority] ?? 0),
      });
    }
  }

  // ---- 4. Overdue / outstanding invoices ----
  for (const inv of input.invoices) {
    if (inv.status === 'cancelled') continue;
    const days = daysBetween(inv.due_date, today_key);
    const isOverdue = inv.status === 'overdue' || (inv.status === 'sent' && days < 0);
    if (isOverdue) {
      scored.push({
        id: `invoice-${inv.id}`,
        kind: 'invoice',
        title: `${inv.invoice_number} · ${inv.client_name ?? 'Unknown client'}`,
        reason: `${days > 0 ? `Invoice ${Math.abs(days)} day${Math.abs(days) === 1 ? '' : 's'} overdue` : 'Invoice overdue'} · ${inv.total.toLocaleString(undefined, {
          style: 'currency',
          currency: 'USD',
          maximumFractionDigits: 0,
        })}`,
        action: 'Follow up with the client or send a payment reminder.',
        severity: days <= -7 ? 'critical' : 'warning',
        score: 95 + Math.min(Math.abs(days), 30),
      });
    } else if (inv.status === 'sent' && days >= 0 && days <= 3) {
      scored.push({
        id: `invoice-${inv.id}`,
        kind: 'invoice',
        title: `${inv.invoice_number} · ${inv.client_name ?? 'Unknown client'}`,
        reason: `Invoice due in ${days === 0 ? 'today' : `${days} day${days === 1 ? '' : 's'}`}`,
        action: 'Consider a gentle reminder before it becomes overdue.',
        severity: 'info',
        score: 45,
      });
    }
  }

  // ---- 5. Project deadlines (within 7 days) ----
  for (const p of input.projects) {
    if (!ACTIVE_PROJECT_STATUSES.has(p.status)) continue;
    if (!p.deadline) continue;
    const days = daysBetween(p.deadline, today_key);
    if (days < 0) {
      scored.push({
        id: `project-${p.id}`,
        kind: 'project',
        title: p.name,
        reason: `Project deadline passed ${Math.abs(days)} day${Math.abs(days) === 1 ? '' : 's'} ago (${p.progress}% complete)`,
        action: 'Update the client or reprioritise remaining work.',
        severity: 'critical',
        score: 88 + (p.progress < 50 ? 10 : 0),
      });
    } else if (days <= 7) {
      scored.push({
        id: `project-${p.id}`,
        kind: 'project',
        title: p.name,
        reason: `Deadline ${days === 0 ? 'today' : `in ${days} day${days === 1 ? '' : 's'}`} · ${p.progress}% complete`,
        action: p.progress < 80 ? 'Push progress forward today.' : 'Finalise remaining work.',
        severity: days <= 2 || p.progress < 50 ? 'warning' : 'info',
        score: 80 - days * 5 + (p.progress < 50 ? 15 : 0),
      });
    }
  }

  // ---- 6. Today's calendar events (meetings / deep work) ----
  // Events are already pre-filtered to the user's local day by the
  // callers (context builder / useAiInsights), so no day re-derivation
  // here — re-deriving from UTC parts would drop late-local-day events.
  for (const e of input.events) {
    const start = new Date(e.start_time);
    const time = new Intl.DateTimeFormat('en-US', {
      hour: 'numeric',
      minute: '2-digit',
    }).format(start);
    scored.push({
      id: `event-${e.id}`,
      kind: 'event',
      title: e.title,
      reason: `${e.event_type.replace('_', ' ')} today at ${time}`,
      action: null,
      severity: 'info',
      score: 30,
    });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((s) => ({
    id: s.id,
    kind: s.kind,
    title: s.title,
    reason: s.reason,
    action: s.action,
    severity: s.severity,
  }));
}

/**
 * Extract the single most important "suggested action" from a
 * priority list — used by the dashboard widget.
 */
export function suggestedActionFromPriorities(items: AiListItem[]): string | null {
  const actionable = items.find((i) => i.action);
  return actionable?.action ?? null;
}
