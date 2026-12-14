import { createClient } from '@/lib/supabase/client';
import { logActivity } from '@/lib/activity';
import { format, parseISO, startOfMonth, subMonths } from 'date-fns';
import type {
  Expense,
  ExpenseWithProject,
  Invoice,
  InvoiceDetail,
  InvoiceItem,
  InvoiceListItem,
} from '@/types/database';
import type { ExpenseFormData, InvoiceFormData } from '@/validations/finance';

const supabase = createClient();

// ============================================================
// STATUS HELPERS
//
// The database keeps its original statuses (draft/sent/paid/
// overdue/cancelled). The Finance UI displays 'sent' as
// "Pending", and 'overdue' is COMPUTED at display time for any
// 'sent' invoice whose due date has passed. These helpers are
// the single source of truth used by every view.
// ============================================================

/** UI label for a stored status. 'sent' is displayed as "Pending". */
export function invoiceStatusLabel(status: Invoice['status']): string {
  switch (status) {
    case 'draft':
      return 'Draft';
    case 'sent':
      return 'Pending';
    case 'paid':
      return 'Paid';
    case 'overdue':
      return 'Overdue';
    case 'cancelled':
      return 'Cancelled';
  }
}

/** True when an invoice is effectively overdue (stored OR past-due 'sent'). */
export function isInvoiceOverdue(inv: Pick<Invoice, 'status' | 'due_date'>): boolean {
  if (inv.status === 'overdue') return true;
  if (inv.status === 'sent' && inv.due_date) {
    const today = new Date().toISOString().slice(0, 10);
    return inv.due_date < today;
  }
  return false;
}

/** Effective status after display-time overdue computation. */
export function effectiveStatus(inv: Pick<Invoice, 'status' | 'due_date'>): Invoice['status'] {
  return isInvoiceOverdue(inv) ? 'overdue' : inv.status;
}

// ============================================================
// INVOICE NUMBER GENERATION (INV-0001, INV-0002, ... per user)
// ============================================================

export async function getNextInvoiceNumber(): Promise<string> {
  const { data, error } = await supabase
    .from('invoices')
    .select('invoice_number')
    .order('created_at', { ascending: false })
    .limit(500);

  if (error) {
    console.error('Error reading invoice numbers:', error);
    throw new Error(error.message);
  }

  let max = 0;
  for (const row of data || []) {
    const match = /^INV-(\d+)$/i.exec(String(row.invoice_number || ''));
    if (match) max = Math.max(max, Number(match[1]));
  }
  return `INV-${String(max + 1).padStart(4, '0')}`;
}

// ============================================================
// TOTALS (historical snapshots, rounded to cents)
// ============================================================

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Per-line amount (rounded to cents) — single source of truth for items AND subtotal. */
function lineAmount(quantity: number, unitPrice: number): number {
  return round2((Number(quantity) || 0) * (Number(unitPrice) || 0));
}

export interface InvoiceTotals {
  subtotal: number;
  tax_rate: number;
  tax_amount: number;
  total: number;
}

/**
 * Compute subtotal/tax/total from line items + tax rate (client-side
 * snapshot). Subtotal is the SUM OF ROUNDED ITEM AMOUNTS so the stored
 * subtotal always equals what the detail sheet shows for the items.
 */
export function computeInvoiceTotals(
  items: Array<{ quantity: number; unit_price: number }>,
  taxRate: number
): InvoiceTotals {
  const subtotal = round2(
    items.reduce((sum, it) => sum + lineAmount(it.quantity, it.unit_price), 0)
  );
  const taxAmount = round2(subtotal * ((Number(taxRate) || 0) / 100));
  return { subtotal, tax_rate: Number(taxRate) || 0, tax_amount: taxAmount, total: round2(subtotal + taxAmount) };
}

// ============================================================
// NORMALIZERS
// ============================================================

interface ClientJoin {
  clients?:
    | Array<{ id: string; name: string; company: string | null; color: string; status: string }>
    | { id: string; name: string; company: string | null; color: string; status: string }
    | null;
}

interface ProjectJoin {
  projects?:
    | Array<{ id: string; name: string; status: string }>
    | { id: string; name: string; status: string }
    | null;
}

function normalizeInvoice(
  row: Record<string, unknown> & Invoice,
  includeClient = true,
  includeProject = true
): InvoiceListItem {
  const out: Record<string, unknown> = { ...row };
  if (includeClient) {
    const cj = row as ClientJoin;
    const client = Array.isArray(cj.clients) ? cj.clients[0] : cj.clients;
    out.client = client ?? null;
  }
  if (includeProject) {
    const pj = row as ProjectJoin;
    const project = Array.isArray(pj.projects) ? pj.projects[0] : pj.projects;
    out.project = project ?? null;
  }
  delete out.clients;
  delete out.projects;
  return out as unknown as InvoiceListItem;
}

function normalizeExpense(
  row: Record<string, unknown> & Expense
): ExpenseWithProject {
  const out: Record<string, unknown> = { ...row };
  const pj = row as ProjectJoin;
  const project = Array.isArray(pj.projects) ? pj.projects[0] : pj.projects;
  out.project = project ?? null;
  delete out.projects;
  return out as unknown as ExpenseWithProject;
}

// ============================================================
// INVOICE LIST + DETAIL
// ============================================================

export interface FetchInvoicesParams {
  query?: string;
  status?: string; // '' = all
  project_id?: string; // '' = all
}

export async function fetchInvoices(params: FetchInvoicesParams = {}): Promise<InvoiceListItem[]> {
  let query = supabase
    .from('invoices')
    .select(
      '*, clients ( id, name, company, color, status ), projects ( id, name, status )'
    )
    .order('created_at', { ascending: false })
    .limit(500);

  if (params.project_id) query = query.eq('project_id', params.project_id);
  if (params.query) query = query.ilike('invoice_number', `%${params.query}%`);

  const { data, error } = await query;

  if (error) {
    console.error('Error fetching invoices:', error);
    throw new Error(error.message);
  }

  // Status filter applied in JS so 'sent' + past-due shows as Overdue.
  const list = (data || []).map((row) =>
    normalizeInvoice(row as unknown as Record<string, unknown> & Invoice)
  );
  const want = params.status || '';
  return want ? list.filter((inv) => effectiveStatus(inv) === want) : list;
}

export async function fetchInvoice(invoiceId: string): Promise<InvoiceDetail> {
  const { data, error } = await supabase
    .from('invoices')
    .select('*, clients ( id, name, company, color, status ), projects ( id, name, status )')
    .eq('id', invoiceId)
    .single();

  if (error) {
    console.error('Error fetching invoice:', error);
    throw new Error(error.message);
  }

  const invoice = normalizeInvoice(data as Record<string, unknown> & Invoice);

  const { data: items, error: itemsError } = await supabase
    .from('invoice_items')
    .select('*')
    .eq('invoice_id', invoiceId)
    .order('sort_order', { ascending: true });

  if (itemsError) {
    console.error('Error fetching invoice items:', itemsError);
    throw new Error(itemsError.message);
  }

  return { ...invoice, items: (items || []) as InvoiceItem[] } as InvoiceDetail;
}

// ============================================================
// INVOICE MUTATIONS
// ============================================================

async function insertInvoiceItems(
  invoiceId: string,
  items: InvoiceFormData['items']
): Promise<InvoiceItem[]> {
  const rows = items.map((item, i) => ({
    invoice_id: invoiceId,
    description: item.description,
    quantity: Number(item.quantity),
    unit_price: Number(item.unit_price),
    amount: lineAmount(item.quantity, item.unit_price),
    sort_order: i,
  }));

  const { data, error } = await supabase.from('invoice_items').insert(rows).select();

  if (error) {
    console.error('Error inserting invoice items:', error);
    throw new Error(error.message);
  }

  return (data || []) as InvoiceItem[];
}

export async function createInvoice(input: InvoiceFormData): Promise<InvoiceDetail> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  const totals = computeInvoiceTotals(input.items, input.tax_rate);
  const isPaid = input.status === 'paid';

  const { data: invoice, error } = await supabase
    .from('invoices')
    .insert({
      user_id: user.id,
      client_id: input.client_id,
      project_id: input.project_id || null,
      invoice_number: input.invoice_number || (await getNextInvoiceNumber()),
      status: input.status,
      issue_date: input.issue_date,
      due_date: input.due_date,
      subtotal: totals.subtotal,
      tax_rate: totals.tax_rate,
      tax_amount: totals.tax_amount,
      total: totals.total,
      notes: input.notes || null,
      paid_at: isPaid ? new Date().toISOString() : null,
    })
    .select()
    .single();

  if (error) {
    if (error.code === '23505') {
      throw new Error('That invoice number is already in use. Choose a different one.');
    }
    console.error('Error creating invoice:', error);
    throw new Error(error.message);
  }

  const items = await insertInvoiceItems(invoice.id, input.items);

  void logActivity({
    entityType: 'invoice',
    entityId: invoice.id,
    action: isPaid ? 'created_paid' : 'created',
    description: `Created invoice ${invoice.invoice_number} (${invoiceStatusLabel(invoice.status)})`,
    metadata: {
      invoice_id: invoice.id,
      invoice_number: invoice.invoice_number,
      total: totals.total,
      client_id: input.client_id,
      project_id: input.project_id || null,
      status: invoice.status,
    },
  });

  return { ...(invoice as Invoice), items, client: null, project: null };
}

export async function updateInvoice(
  invoiceId: string,
  input: InvoiceFormData
): Promise<InvoiceDetail> {
  // Paid invoices are locked financial history (also enforced by a DB trigger).
  const { data: existing, error: readError } = await supabase
    .from('invoices')
    .select('status, paid_at')
    .eq('id', invoiceId)
    .single();

  if (readError) {
    console.error('Error reading invoice before update:', readError);
    throw new Error(readError.message);
  }
  if (existing.status === 'paid') {
    throw new Error('Paid invoices are locked and cannot be edited.');
  }

  const totals = computeInvoiceTotals(input.items, input.tax_rate);
  const isPaid = input.status === 'paid';

  const { data: invoice, error } = await supabase
    .from('invoices')
    .update({
      client_id: input.client_id,
      project_id: input.project_id || null,
      invoice_number: input.invoice_number,
      status: input.status,
      issue_date: input.issue_date,
      due_date: input.due_date,
      subtotal: totals.subtotal,
      tax_rate: totals.tax_rate,
      tax_amount: totals.tax_amount,
      total: totals.total,
      notes: input.notes || null,
      paid_at: isPaid ? existing.paid_at || new Date().toISOString() : null,
    })
    .eq('id', invoiceId)
    .select()
    .single();

  if (error) {
    if (error.code === '23505') {
      throw new Error('That invoice number is already in use. Choose a different one.');
    }
    console.error('Error updating invoice:', error);
    throw new Error(error.message);
  }

  // Replace line items (delete + reinsert) — historical amounts only change
  // while the invoice is still a draft/pending; paid invoices are locked above.
  const { error: deleteError } = await supabase
    .from('invoice_items')
    .delete()
    .eq('invoice_id', invoiceId);

  if (deleteError) {
    console.error('Error clearing invoice items:', deleteError);
    throw new Error(deleteError.message);
  }

  const items = await insertInvoiceItems(invoice.id, input.items);

  void logActivity({
    entityType: 'invoice',
    entityId: invoice.id,
    action: isPaid ? 'marked_paid' : 'updated',
    description: `Updated invoice ${invoice.invoice_number}${isPaid ? ' — marked as paid' : ''}`,
    metadata: {
      invoice_id: invoice.id,
      invoice_number: invoice.invoice_number,
      total: totals.total,
      status: invoice.status,
    },
  });

  return { ...(invoice as Invoice), items, client: null, project: null };
}

/** Locked-invoices check + delete (cascades to items). */
export async function deleteInvoice(invoice: Invoice): Promise<void> {
  if (invoice.status === 'paid') {
    throw new Error('Paid invoices are locked and cannot be deleted.');
  }

  const { error } = await supabase.from('invoices').delete().eq('id', invoice.id);

  if (error) {
    console.error('Error deleting invoice:', error);
    throw new Error(error.message);
  }

  void logActivity({
    entityType: 'invoice',
    entityId: invoice.id,
    action: 'deleted',
    description: `Deleted invoice ${invoice.invoice_number}`,
    metadata: { invoice_id: invoice.id, invoice_number: invoice.invoice_number },
  });
}

/** Quick action: mark a pending/draft invoice as paid today. */
export async function markInvoicePaid(invoice: Invoice): Promise<Invoice> {
  if (invoice.status === 'paid') return invoice;
  if (invoice.status === 'cancelled') {
    throw new Error('A cancelled invoice cannot be marked as paid.');
  }

  const { data, error } = await supabase
    .from('invoices')
    .update({ status: 'paid', paid_at: new Date().toISOString() })
    .eq('id', invoice.id)
    .select()
    .single();

  if (error) {
    console.error('Error marking invoice paid:', error);
    throw new Error(error.message);
  }

  void logActivity({
    entityType: 'invoice',
    entityId: invoice.id,
    action: 'marked_paid',
    description: `Marked invoice ${invoice.invoice_number} as paid`,
    metadata: { invoice_id: invoice.id, invoice_number: invoice.invoice_number },
  });

  return data as Invoice;
}

// ============================================================
// EXPENSES
// ============================================================

export interface FetchExpensesParams {
  query?: string;
  project_id?: string; // '' = all
}

export async function fetchExpensesList(params: FetchExpensesParams = {}): Promise<ExpenseWithProject[]> {
  let query = supabase
    .from('expenses')
    .select('*, projects ( id, name, status )')
    .order('date', { ascending: false })
    .limit(500);

  if (params.project_id) query = query.eq('project_id', params.project_id);
  if (params.query) query = query.ilike('description', `%${params.query}%`);

  const { data, error } = await query;

  if (error) {
    console.error('Error fetching expenses:', error);
    throw new Error(error.message);
  }

  return (data || []).map((row) =>
    normalizeExpense(row as unknown as Record<string, unknown> & Expense)
  );
}

export async function createExpense(input: ExpenseFormData): Promise<Expense> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  const { data: expense, error } = await supabase
    .from('expenses')
    .insert({
      user_id: user.id,
      project_id: input.project_id || null,
      description: input.description,
      amount: round2(Number(input.amount)),
      category: input.category,
      date: input.date,
      notes: input.notes || null,
    })
    .select()
    .single();

  if (error) {
    console.error('Error creating expense:', error);
    throw new Error(error.message);
  }

  void logActivity({
    entityType: 'expense',
    entityId: expense.id,
    action: 'created',
    description: `Logged expense: ${expense.description}`,
    metadata: { expense_id: expense.id, amount: expense.amount, category: expense.category },
  });

  return expense as Expense;
}

export async function updateExpense(
  expenseId: string,
  input: ExpenseFormData
): Promise<Expense> {
  const { data: expense, error } = await supabase
    .from('expenses')
    .update({
      project_id: input.project_id || null,
      description: input.description,
      amount: round2(Number(input.amount)),
      category: input.category,
      date: input.date,
      notes: input.notes || null,
    })
    .eq('id', expenseId)
    .select()
    .single();

  if (error) {
    console.error('Error updating expense:', error);
    throw new Error(error.message);
  }

  void logActivity({
    entityType: 'expense',
    entityId: expense.id,
    action: 'updated',
    description: `Updated expense: ${expense.description}`,
    metadata: { expense_id: expense.id, amount: expense.amount },
  });

  return expense as Expense;
}

export async function deleteExpense(expense: Expense): Promise<void> {
  const { error } = await supabase.from('expenses').delete().eq('id', expense.id);

  if (error) {
    console.error('Error deleting expense:', error);
    throw new Error(error.message);
  }

  void logActivity({
    entityType: 'expense',
    entityId: expense.id,
    action: 'deleted',
    description: `Deleted expense: ${expense.description}`,
    metadata: { expense_id: expense.id },
  });
}

// ============================================================
// AGGREGATES (paid-only revenue = cash basis, per decision)
// ============================================================

// ============================================================
// UNBILLED TIME (one-click billing)
//
// There is no invoice_item → time_entry link in the schema, so
// "unbilled" is derived deterministically: billable, completed
// time entries that started AFTER the most recent non-cancelled
// invoice issued for the same project. Older projects with no
// invoices simply offer everything.
// ============================================================

export interface UnbilledGroup {
  project_id: string;
  project_name: string;
  client_id: string;
  client_name: string;
  entry_count: number;
  minutes: number;
  hours: number;
  amount: number;
  /** Volume-weighted hourly rate used for the invoice line item. */
  rate: number;
  first_date: string;
  last_date: string;
}

interface RawUnbilledEntry {
  id: string;
  start_time: string;
  duration_minutes: number | null;
  hourly_rate: number | null;
  project_id: string | null;
  projects:
    | {
        id: string;
        name: string;
        client_id: string | null;
        hourly_rate: number | null;
        clients: { id: string; name: string } | { id: string; name: string }[] | null;
      }
    | {
        id: string;
        name: string;
        client_id: string | null;
        hourly_rate: number | null;
        clients: { id: string; name: string } | { id: string; name: string }[] | null;
      }[]
    | null;
}

export async function fetchUnbilledTime(): Promise<UnbilledGroup[]> {
  const [entriesRes, invoicesRes] = await Promise.all([
    supabase
      .from('time_entries')
      .select(
        'id, start_time, duration_minutes, hourly_rate, project_id, projects ( id, name, client_id, hourly_rate, clients ( id, name ) )'
      )
      .eq('is_billable', true)
      .not('end_time', 'is', null)
      .not('duration_minutes', 'is', null)
      .order('start_time', { ascending: true }),
    supabase
      .from('invoices')
      .select('project_id, issue_date')
      .not('project_id', 'is', null)
      .neq('status', 'cancelled')
      .order('issue_date', { ascending: false }),
  ]);

  if (entriesRes.error) throw entriesRes.error;
  if (invoicesRes.error) throw invoicesRes.error;

  // Latest invoice issue date per project → everything before it is billed.
  const cutoff = new Map<string, string>();
  for (const inv of (invoicesRes.data ?? []) as Array<{ project_id: string; issue_date: string }>) {
    if (!cutoff.has(inv.project_id)) cutoff.set(inv.project_id, inv.issue_date);
  }

  const groups = new Map<string, UnbilledGroup>();

  for (const raw of (entriesRes.data ?? []) as unknown as RawUnbilledEntry[]) {
    if (!raw.project_id || !raw.projects) continue;
    const project = Array.isArray(raw.projects) ? raw.projects[0] : raw.projects;
    if (!project?.client_id) continue;

    const lastBilled = cutoff.get(raw.project_id);
    if (lastBilled && raw.start_time.slice(0, 10) <= lastBilled) continue;

    const client = Array.isArray(project.clients) ? project.clients[0] : project.clients;
    const minutes = Number(raw.duration_minutes) || 0;
    if (minutes <= 0) continue;

    const rate = Number(raw.hourly_rate ?? project.hourly_rate ?? 0) || 0;
    const amount = Math.round((minutes / 60) * rate * 100) / 100;

    const existing = groups.get(raw.project_id);
    if (existing) {
      existing.entry_count += 1;
      existing.minutes += minutes;
      existing.amount = Math.round((existing.amount + amount) * 100) / 100;
      existing.last_date = raw.start_time.slice(0, 10);
    } else {
      groups.set(raw.project_id, {
        project_id: raw.project_id,
        project_name: project.name,
        client_id: project.client_id,
        client_name: client?.name ?? 'Unknown client',
        entry_count: 1,
        minutes,
        hours: 0,
        amount,
        rate,
        first_date: raw.start_time.slice(0, 10),
        last_date: raw.start_time.slice(0, 10),
      });
    }
  }

  return Array.from(groups.values())
    .map((g) => {
      const hours = Math.round((g.minutes / 60) * 100) / 100;
      return {
        ...g,
        hours,
        rate: hours > 0 ? Math.round((g.amount / hours) * 100) / 100 : g.rate,
      };
    })
    .sort((a, b) => b.amount - a.amount);
}

export interface FinanceSummary {
  revenueThisMonth: number;
  expensesThisMonth: number;
  profitThisMonth: number;
  revenueAllTime: number;
  expensesAllTime: number;
  profitAllTime: number;
  outstandingTotal: number;
  outstandingCount: number;
  overdueTotal: number;
  overdueCount: number;
  totalBilled: number; // all non-cancelled invoices
  collected: number; // paid invoices total
}

export async function fetchFinanceSummary(): Promise<FinanceSummary> {
  const monthStart = startOfMonth(new Date()).toISOString();

  const [invoicesRes, expensesRes, outstandingRes] = await Promise.all([
    supabase.from('invoices').select('total, status, paid_at'),
    supabase.from('expenses').select('amount, date'),
    supabase.from('invoices').select('total, status, due_date'),
  ]);

  for (const r of [invoicesRes, expensesRes, outstandingRes]) {
    if (r.error) {
      console.error('Error fetching finance summary:', r.error);
      throw new Error(r.error.message);
    }
  }

  const invoices = (invoicesRes.data || []) as Array<{ total: number; status: string; paid_at: string | null }>;
  const expenses = (expensesRes.data || []) as Array<{ amount: number; date: string }>;
  const outstanding = (outstandingRes.data || []) as Array<{ total: number; status: string; due_date: string }>;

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
      if (inv.paid_at && inv.paid_at >= monthStart) revenueThisMonth += total;
    }
  }

  let expensesThisMonth = 0;
  let expensesAllTime = 0;
  const today = new Date().toISOString().slice(0, 10);
  for (const exp of expenses) {
    const amount = Number(exp.amount) || 0;
    expensesAllTime += amount;
    if (String(exp.date).slice(0, 10) >= today.slice(0, 7) + '-01') expensesThisMonth += amount;
  }

  let outstandingTotal = 0;
  let outstandingCount = 0;
  let overdueTotal = 0;
  let overdueCount = 0;
  for (const inv of outstanding) {
    if (inv.status === 'cancelled') continue;
    const eff = effectiveStatus(inv as Pick<Invoice, 'status' | 'due_date'>);
    if (eff === 'overdue') {
      overdueTotal += Number(inv.total) || 0;
      overdueCount += 1;
      outstandingTotal += Number(inv.total) || 0;
      outstandingCount += 1;
    } else if (eff === 'sent') {
      outstandingTotal += Number(inv.total) || 0;
      outstandingCount += 1;
    }
  }

  return {
    revenueThisMonth: round2(revenueThisMonth),
    expensesThisMonth: round2(expensesThisMonth),
    profitThisMonth: round2(revenueThisMonth - expensesThisMonth),
    revenueAllTime: round2(revenueAllTime),
    expensesAllTime: round2(expensesAllTime),
    profitAllTime: round2(revenueAllTime - expensesAllTime),
    outstandingTotal: round2(outstandingTotal),
    outstandingCount,
    overdueTotal: round2(overdueTotal),
    overdueCount,
    totalBilled: round2(totalBilled),
    collected: round2(collected),
  };
}

// ============================================================
// MONTHLY REVENUE / EXPENSES / PROFIT (last 12 months)
// ============================================================

export interface MonthlyFinancePoint {
  month: string; // "MMM" e.g. "Jan"
  key: string; // "yyyy-MM"
  revenue: number;
  expenses: number;
  profit: number;
}

export async function fetchMonthlyFinance(): Promise<MonthlyFinancePoint[]> {
  const since = subMonths(new Date(), 11);

  const [paidRes, expRes] = await Promise.all([
    supabase
      .from('invoices')
      .select('total, paid_at')
      .eq('status', 'paid')
      .not('paid_at', 'is', null)
      .gte('paid_at', since.toISOString()),
    supabase
      .from('expenses')
      .select('amount, date')
      .gte('date', since.toISOString().slice(0, 10)),
  ]);

  for (const r of [paidRes, expRes]) {
    if (r.error) {
      console.error('Error fetching monthly finance:', r.error);
      throw new Error(r.error.message);
    }
  }

  const points: MonthlyFinancePoint[] = Array.from({ length: 12 }, (_, i) => {
    const d = subMonths(new Date(), 11 - i);
    return {
      month: format(d, 'MMM'),
      key: format(d, 'yyyy-MM'),
      revenue: 0,
      expenses: 0,
      profit: 0,
    };
  });

  const index = new Map(points.map((p, i) => [p.key, i]));

  for (const inv of paidRes.data || []) {
    const key = format(parseISO(inv.paid_at as string), 'yyyy-MM');
    const i = index.get(key);
    if (i !== undefined) points[i].revenue += Number(inv.total) || 0;
  }

  for (const exp of expRes.data || []) {
    const key = String(exp.date).slice(0, 7);
    const i = index.get(key);
    if (i !== undefined) points[i].expenses += Number(exp.amount) || 0;
  }

  for (const p of points) {
    p.revenue = round2(p.revenue);
    p.expenses = round2(p.expenses);
    p.profit = round2(p.revenue - p.expenses);
  }

  return points;
}

// ============================================================
// REVENUE BREAKDOWNS (paid only — cash basis)
// ============================================================

export interface RevenueBreakdownItem {
  id: string;
  name: string;
  revenue: number;
  count: number;
}

/** Revenue by client — paid invoices grouped by client. */
export async function fetchRevenueByClient(): Promise<RevenueBreakdownItem[]> {
  const { data, error } = await supabase
    .from('invoices')
    .select('total, client_id, clients ( id, name, company )')
    .eq('status', 'paid')
    .not('paid_at', 'is', null)
    .order('paid_at', { ascending: false })
    .limit(1000);

  if (error) {
    console.error('Error fetching revenue by client:', error);
    throw new Error(error.message);
  }

  const map = new Map<string, RevenueBreakdownItem>();
  for (const row of data || []) {
    const cj = row as { total: number; client_id: string; clients?: Array<{ id: string; name: string; company: string | null }> | { id: string; name: string; company: string | null } | null };
    const client = Array.isArray(cj.clients) ? cj.clients[0] : cj.clients;
    const key = cj.client_id || 'unknown';
    const entry = map.get(key) || {
      id: key,
      name: client?.name || client?.company || 'Unknown client',
      revenue: 0,
      count: 0,
    };
    entry.revenue += Number(row.total) || 0;
    entry.count += 1;
    map.set(key, entry);
  }

  return [...map.values()]
    .map((i) => ({ ...i, revenue: round2(i.revenue) }))
    .sort((a, b) => b.revenue - a.revenue);
}

/** Project income — paid invoices grouped by project (project_id may be null). */
export async function fetchRevenueByProject(): Promise<RevenueBreakdownItem[]> {
  const { data, error } = await supabase
    .from('invoices')
    .select('total, project_id, projects ( id, name, status )')
    .eq('status', 'paid')
    .not('paid_at', 'is', null)
    .order('paid_at', { ascending: false })
    .limit(1000);

  if (error) {
    console.error('Error fetching revenue by project:', error);
    throw new Error(error.message);
  }

  const map = new Map<string, RevenueBreakdownItem>();
  for (const row of data || []) {
    const pj = row as { total: number; project_id: string | null; projects?: Array<{ id: string; name: string; status: string }> | { id: string; name: string; status: string } | null };
    const project = Array.isArray(pj.projects) ? pj.projects[0] : pj.projects;
    const key = pj.project_id || 'unassigned';
    const entry = map.get(key) || {
      id: key,
      name: project?.name || 'Unassigned',
      revenue: 0,
      count: 0,
    };
    entry.revenue += Number(row.total) || 0;
    entry.count += 1;
    map.set(key, entry);
  }

  return [...map.values()]
    .map((i) => ({ ...i, revenue: round2(i.revenue) }))
    .sort((a, b) => b.revenue - a.revenue);
}

// ============================================================
// ACTIVITY TIMELINES
// ============================================================

export async function fetchInvoiceActivities(invoiceId: string) {
  const { data, error } = await supabase
    .from('activities')
    .select('*')
    .eq('entity_type', 'invoice')
    .eq('entity_id', invoiceId)
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) {
    console.error('Error fetching invoice activities:', error);
    throw new Error(error.message);
  }

  return data || [];
}

export async function fetchExpenseActivities(expenseId: string) {
  const { data, error } = await supabase
    .from('activities')
    .select('*')
    .eq('entity_type', 'expense')
    .eq('entity_id', expenseId)
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) {
    console.error('Error fetching expense activities:', error);
    throw new Error(error.message);
  }

  return data || [];
}
