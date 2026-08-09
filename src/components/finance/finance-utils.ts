// ============================================================
// FINANCE UI UTILITIES
//
// Client-side period filtering, sorting, and CSV export for the
// Finance workspace. These are presentation helpers only — they
// never touch Supabase, queries, or business rules.
// ============================================================

import { startOfMonth, startOfYear, subMonths } from 'date-fns';
import { effectiveStatus, invoiceStatusLabel } from '@/queries/finance';
import type { ExpenseWithProject, InvoiceListItem } from '@/types/database';

// ============================================================
// PERIOD FILTER
// ============================================================

export type FinancePeriod = 'all' | 'month' | 'quarter' | 'year';

export const financePeriodOptions: Array<{ value: FinancePeriod; label: string }> = [
  { value: 'all', label: 'All time' },
  { value: 'month', label: 'This month' },
  { value: 'quarter', label: 'Last 3 months' },
  { value: 'year', label: 'This year' },
];

export function financePeriodLabel(period: FinancePeriod): string {
  return financePeriodOptions.find((o) => o.value === period)?.label ?? 'All time';
}

/** Inclusive start boundary as 'yyyy-MM-dd', or null for 'all'. */
function periodStartKey(period: FinancePeriod): string | null {
  const now = new Date();
  switch (period) {
    case 'month':
      return startOfMonth(now).toISOString().slice(0, 10);
    case 'quarter':
      return startOfMonth(subMonths(now, 2)).toISOString().slice(0, 10);
    case 'year':
      return startOfYear(now).toISOString().slice(0, 10);
    default:
      return null;
  }
}

export function filterInvoicesByPeriod(
  list: InvoiceListItem[],
  period: FinancePeriod
): InvoiceListItem[] {
  const start = periodStartKey(period);
  if (!start) return list;
  return list.filter((inv) => (inv.issue_date || '') >= start);
}

export function filterExpensesByPeriod(
  list: ExpenseWithProject[],
  period: FinancePeriod
): ExpenseWithProject[] {
  const start = periodStartKey(period);
  if (!start) return list;
  return list.filter((exp) => (exp.date || '') >= start);
}

// ============================================================
// SEARCH (client-side — matches number/client and description/category)
// ============================================================

export function applyInvoiceQuery(
  list: InvoiceListItem[],
  query: string | null | undefined
): InvoiceListItem[] {
  const q = (query || '').trim().toLowerCase();
  if (!q) return list;
  return list.filter(
    (inv) =>
      inv.invoice_number.toLowerCase().includes(q) ||
      inv.client?.name?.toLowerCase().includes(q) ||
      inv.client?.company?.toLowerCase().includes(q)
  );
}

export function applyExpenseQuery(
  list: ExpenseWithProject[],
  query: string | null | undefined
): ExpenseWithProject[] {
  const q = (query || '').trim().toLowerCase();
  if (!q) return list;
  return list.filter(
    (exp) =>
      exp.description.toLowerCase().includes(q) ||
      exp.category.toLowerCase().includes(q) ||
      (exp.project?.name ?? '').toLowerCase().includes(q)
  );
}

// ============================================================
// VISIBLE-ROWS COMPUTATION
//
// Single source of truth for "what the workspace table shows" —
// used by both the table components (display) and the Finance
// page (CSV export) so export always matches the visible rows.
// ============================================================

export interface InvoiceViewOptions {
  query?: string | null;
  period?: FinancePeriod;
  sort?: InvoiceSort;
}

export interface ExpenseViewOptions {
  query?: string | null;
  period?: FinancePeriod;
  sort?: ExpenseSort;
}

export function computeVisibleInvoices(
  list: InvoiceListItem[],
  { query, period = 'all', sort = 'newest' }: InvoiceViewOptions
): InvoiceListItem[] {
  return sortInvoices(filterInvoicesByPeriod(applyInvoiceQuery(list, query), period), sort);
}

export function computeVisibleExpenses(
  list: ExpenseWithProject[],
  { query, period = 'all', sort = 'newest' }: ExpenseViewOptions
): ExpenseWithProject[] {
  return sortExpenses(filterExpensesByPeriod(applyExpenseQuery(list, query), period), sort);
}

// ============================================================
// SORTING
// ============================================================

export type InvoiceSort = 'newest' | 'oldest' | 'due' | 'amount';
export type ExpenseSort = 'newest' | 'oldest' | 'amount';

export const invoiceSortOptions: Array<{ value: InvoiceSort; label: string }> = [
  { value: 'newest', label: 'Newest' },
  { value: 'oldest', label: 'Oldest' },
  { value: 'due', label: 'Due date' },
  { value: 'amount', label: 'Amount' },
];

export const expenseSortOptions: Array<{ value: ExpenseSort; label: string }> = [
  { value: 'newest', label: 'Newest' },
  { value: 'oldest', label: 'Oldest' },
  { value: 'amount', label: 'Amount' },
];

export function sortInvoices(
  list: InvoiceListItem[],
  sort: InvoiceSort
): InvoiceListItem[] {
  if (sort === 'newest' || sort === 'oldest') {
    return [...list].sort((a, b) =>
      sort === 'newest'
        ? (b.issue_date || '').localeCompare(a.issue_date || '')
        : (a.issue_date || '').localeCompare(b.issue_date || '')
    );
  }
  if (sort === 'due') {
    return [...list].sort((a, b) =>
      (a.due_date || '').localeCompare(b.due_date || '')
    );
  }
  return [...list].sort((a, b) => (Number(b.total) || 0) - (Number(a.total) || 0));
}

export function sortExpenses(
  list: ExpenseWithProject[],
  sort: ExpenseSort
): ExpenseWithProject[] {
  if (sort === 'amount') {
    return [...list].sort((a, b) => (Number(b.amount) || 0) - (Number(a.amount) || 0));
  }
  return [...list].sort((a, b) =>
    sort === 'newest'
      ? (b.date || '').localeCompare(a.date || '')
      : (a.date || '').localeCompare(b.date || '')
  );
}

// ============================================================
// CSV EXPORT
// ============================================================

function csvCell(value: string | number): string {
  const s = String(value ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function exportCsv(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number>>
): void {
  const csv = [headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export interface ExportPayload {
  filename: string;
  headers: string[];
  rows: Array<Array<string | number>>;
}

export function buildInvoiceExport(rows: InvoiceListItem[]): ExportPayload {
  const today = new Date().toISOString().slice(0, 10);
  return {
    filename: `invoices-${today}.csv`,
    headers: ['Invoice #', 'Client', 'Project', 'Issued', 'Due', 'Status', 'Total'],
    rows: rows.map((inv) => [
      inv.invoice_number,
      inv.client?.name || inv.client?.company || '',
      inv.project?.name || '',
      inv.issue_date || '',
      inv.due_date || '',
      invoiceStatusLabel(effectiveStatus(inv)),
      (Number(inv.total) || 0).toFixed(2),
    ]),
  };
}

export function buildExpenseExport(rows: ExpenseWithProject[]): ExportPayload {
  const today = new Date().toISOString().slice(0, 10);
  return {
    filename: `expenses-${today}.csv`,
    headers: ['Date', 'Description', 'Category', 'Project', 'Amount'],
    rows: rows.map((exp) => [
      exp.date || '',
      exp.description,
      exp.category,
      exp.project?.name || '',
      (Number(exp.amount) || 0).toFixed(2),
    ]),
  };
}
