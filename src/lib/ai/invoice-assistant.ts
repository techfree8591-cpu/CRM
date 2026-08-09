// ============================================================
// INVOICE ASSISTANCE (pure, deterministic)
//
// Helps with unpaid invoices:
//   - identify overdue invoices (same rule as the Finance module)
//   - summarise invoice status
//   - suggest follow-up wording
//   - generate a professional payment reminder draft
//
// NEVER sends anything — the UI only offers copy-to-clipboard.
// All values come from the real invoice + client rows.
// ============================================================

import { differenceInCalendarDays, format, parseISO } from 'date-fns';
import type { InvoiceAssistance } from './types';

export interface InvoiceAssistanceInput {
  invoice_number: string;
  status: string;
  total: number;
  issue_date: string;
  due_date: string;
  client_name: string | null;
  currency: string;
  today_key: string; // yyyy-MM-dd
}

/** Same overdue rule as queries/finance.ts: stored overdue OR past-due sent. */
export function isInvoiceOverdue(
  status: string,
  dueDate: string,
  todayKey: string
): boolean {
  if (status === 'overdue') return true;
  if (status === 'sent' && dueDate) return dueDate < todayKey;
  return false;
}

function currencyAmount(amount: number, currency: string): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

function formatDate(dateKey: string): string {
  return format(parseISO(dateKey), 'MMM d, yyyy');
}

/**
 * Produce a summary + follow-up wording + a ready-to-copy reminder
 * draft for an unpaid invoice. The draft includes real values only.
 */
export function invoiceAssistance(input: InvoiceAssistanceInput): InvoiceAssistance {
  const overdue = isInvoiceOverdue(input.status, input.due_date, input.today_key);
  const days = differenceInCalendarDays(parseISO(input.due_date), parseISO(input.today_key));
  const daysOverdue = Math.abs(days);
  const amount = currencyAmount(input.total, input.currency);
  const client = input.client_name ?? 'the client';
  const dueDate = formatDate(input.due_date);

  // ---- Status summary ----
  let summary: string;
  if (input.status === 'paid') {
    summary = `${input.invoice_number} is paid. Nothing to do.`;
  } else if (input.status === 'cancelled') {
    summary = `${input.invoice_number} was cancelled.`;
  } else if (input.status === 'draft') {
    summary = `${input.invoice_number} is still a draft (${amount}) — send it to ${client} when ready.`;
  } else if (overdue) {
    summary = `${input.invoice_number} (${amount}) from ${client} is ${daysOverdue} day${daysOverdue === 1 ? '' : 's'} past its ${dueDate} due date.`;
  } else {
    summary = `${input.invoice_number} (${amount}) from ${client} is due ${dueDate}.`;
  }

  // ---- Follow-up wording (scales with how overdue it is) ----
  let followUpSuggestion: string;
  if (input.status === 'paid' || input.status === 'cancelled') {
    followUpSuggestion = 'No follow-up needed.';
  } else if (input.status === 'draft') {
    followUpSuggestion = 'Send the invoice so the client can schedule payment.';
  } else if (!overdue) {
    followUpSuggestion = 'No follow-up needed yet — the invoice is not overdue.';
  } else if (daysOverdue <= 7) {
    followUpSuggestion = 'A friendly nudge is appropriate — clients often simply forgot.';
  } else if (daysOverdue <= 30) {
    followUpSuggestion = 'Follow up firmly, reference the original invoice, and offer to resend it.';
  } else {
    followUpSuggestion = 'Escalate: make the request direct, restate the amount, and set a clear expectation for payment.';
  }

  // ---- Professional reminder draft ----
  const reminderDraft =
    input.status === 'paid' || input.status === 'cancelled'
      ? ''
      : `Subject: Payment reminder — ${input.invoice_number} (${amount})

Hi ${client},

I hope you're doing well.

This is a friendly reminder that invoice ${input.invoice_number} for ${amount} was due on ${dueDate}${
          overdue ? ` and is now ${daysOverdue} day${daysOverdue === 1 ? '' : 's'} past due` : ''
        }.

If you've already sent payment, please ignore this message. Otherwise, could you let me know when payment can be expected? I've attached a copy of the invoice for your reference — happy to resend it if needed.

Thanks for your business,
[Your name]`;

  return {
    is_overdue: overdue,
    days_overdue: overdue ? daysOverdue : 0,
    summary,
    follow_up_suggestion: followUpSuggestion,
    reminder_draft: reminderDraft,
  };
}
