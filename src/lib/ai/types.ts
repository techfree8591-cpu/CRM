// ============================================================
// AI LAYER — SHARED TYPES
//
// These types are pure (no server/client imports) so they can be
// shared between the server-side engine/context builder and the
// client-side widgets that reuse the same deterministic logic.
//
// The deterministic engine NEVER invents values: every number in
// an answer is computed from rows the authenticated user owns
// (RLS-scoped), using the same definitions as the Finance module
// (paid invoices = cash-basis revenue; overdue = stored OR
// past-due 'sent').
// ============================================================

import type {
  CalendarEvent,
  Invoice,
  Project,
  Task,
} from '@/types/database';

// ------------------------------------------------------------
// CONTEXT BUNDLE (server-built snapshot of the user's data)
// ------------------------------------------------------------

export interface AiFinanceSummary {
  revenueThisMonth: number;
  revenueAllTime: number;
  expensesThisMonth: number;
  profitThisMonth: number;
  outstandingTotal: number;
  outstandingCount: number;
  overdueTotal: number;
  overdueCount: number;
  totalBilled: number;
  collected: number;
}

export interface AiInvoiceRow {
  id: string;
  invoice_number: string;
  status: Invoice['status'];
  total: number;
  issue_date: string;
  due_date: string;
  paid_at: string | null;
  client_name: string | null;
  project_name: string | null;
  project_id: string | null;
  days_overdue: number | null; // null when not overdue
}

export interface AiTaskRow {
  id: string;
  title: string;
  status: Task['status'];
  priority: Task['priority'];
  due_date: string | null;
  project_id: string | null;
  project_name: string | null;
  is_overdue: boolean;
  is_due_today: boolean;
}

export interface AiProjectRow {
  id: string;
  name: string;
  status: Project['status'];
  priority: Project['priority'];
  progress: number;
  deadline: string | null;
  budget: number | null;
  hourly_rate: number | null;
  client_name: string | null;
  days_to_deadline: number | null;
  at_risk: boolean;
}

export interface AiTimeRow {
  id: string;
  project_id: string | null;
  project_name: string | null;
  duration_minutes: number;
  is_billable: boolean;
}

export interface AiEventRow {
  id: string;
  title: string;
  event_type: CalendarEvent['event_type'];
  start_time: string;
}

export interface AiKnowledgeRow {
  id: string;
  title: string;
  category: string;
  tags: string[];
  content: string | null;
}

export interface AiActivityRow {
  id: string;
  description: string | null;
  action: string;
  created_at: string;
}

export interface AiContextBundle {
  generated_at: string;
  today_key: string; // yyyy-MM-dd in the user's timezone
  currency: string;
  timezone: string;
  finance: AiFinanceSummary;
  invoices: AiInvoiceRow[];
  tasks: AiTaskRow[];
  projects: AiProjectRow[];
  time_this_week_minutes: number;
  time_by_project: Array<{ project_id: string | null; project_name: string | null; minutes: number }>;
  events_today: AiEventRow[];
  knowledge: AiKnowledgeRow[];
  recent_activity: AiActivityRow[];
}

// ------------------------------------------------------------
// PRIORITY ITEMS (daily priorities + attention lists)
// ------------------------------------------------------------

export type AiListItemKind = 'task' | 'project' | 'invoice' | 'event';

export interface AiListItem {
  id: string;
  kind: AiListItemKind;
  title: string;
  /** Factual basis from the user's data, e.g. "Invoice INV-0001 overdue by 5 days". */
  reason: string;
  /** Suggested action — the recommendation, clearly separated from the fact. */
  action: string | null;
  /** Severity for UI colouring. */
  severity: 'critical' | 'warning' | 'info';
}

// ------------------------------------------------------------
// ENGINE ANSWER
// ------------------------------------------------------------

export type AiAnswerMode = 'engine' | 'llm' | 'error';

export interface AiEngineAnswer {
  intent: string;
  mode: AiAnswerMode;
  /** Human answer text (line-broken plain text). */
  answer: string;
  /** Data tables the answer is grounded in. */
  sources: string[];
  /** Structured list items (priorities, overdue invoices, tasks...). */
  items: AiListItem[];
  /** Optional disclaimer, e.g. when the LLM provider was not used. */
  disclaimer?: string;
}

// ------------------------------------------------------------
// PROJECT INSIGHTS
// ------------------------------------------------------------

export type DeadlineRisk = 'none' | 'low' | 'medium' | 'high';

export interface ProjectInsight {
  project_id: string;
  progress: number;
  overdue_tasks_count: number;
  remaining_tasks_count: number;
  tracked_hours: number;
  deadline: string | null;
  days_to_deadline: number | null;
  deadline_risk: DeadlineRisk;
  revenue: number;
  expenses: number;
  profit: number | null; // null when there is no financial data to compare
  has_financial_data: boolean;
  insights: string[]; // human-readable bullet lines
}

// ------------------------------------------------------------
// INVOICE ASSISTANCE
// ------------------------------------------------------------

export interface InvoiceAssistance {
  is_overdue: boolean;
  days_overdue: number;
  summary: string;
  follow_up_suggestion: string;
  reminder_draft: string;
}

// ------------------------------------------------------------
// AUTOMATION CHECKS
// ------------------------------------------------------------

export interface AutomationCheckResult {
  run_at: string;
  overdue_invoices: AiListItem[];
  overdue_tasks: AiListItem[];
  approaching_deadlines: AiListItem[];
  at_risk_projects: AiListItem[];
  summary: string;
  total_attention_items: number;
}
