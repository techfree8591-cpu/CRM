import { z } from 'zod';

// ============================================================
// FINANCE VALIDATION SCHEMAS
//
// Status semantics (per the agreed architecture):
//   - The database keeps its original statuses (draft / sent /
//     paid / overdue / cancelled) — unchanged.
//   - The UI DISPLAYS 'sent' as "Pending".
//   - 'overdue' is COMPUTED at display time (a 'sent' invoice
//     whose due_date has passed) — never stored by the app.
// ============================================================

export const invoiceStatusSchema = z.enum(['draft', 'sent', 'paid', 'overdue', 'cancelled']);

export type InvoiceStatus = z.infer<typeof invoiceStatusSchema>;

/** Editable statuses in the form — 'overdue' is derived, never chosen. */
export const editableInvoiceStatusSchema = z.enum(['draft', 'sent', 'paid', 'cancelled']);
export type EditableInvoiceStatus = z.infer<typeof editableInvoiceStatusSchema>;

export const invoiceItemSchema = z.object({
  description: z.string().trim().min(1, 'Description is required'),
  quantity: z.coerce.number().min(0.01, 'Quantity must be at least 0.01'),
  unit_price: z.coerce.number().min(0, 'Unit price cannot be negative'),
});

export type InvoiceItemFormData = z.infer<typeof invoiceItemSchema>;

export const invoiceFormSchema = z
  .object({
    client_id: z.string().trim().min(1, 'Client is required'),
    project_id: z.string().optional(),
    invoice_number: z
      .string()
      .trim()
      .optional()
      .refine((v) => !v || v.length <= 50, 'Invoice number is too long'),
    status: editableInvoiceStatusSchema,
    issue_date: z.string().trim().min(1, 'Issue date is required'),
    due_date: z.string().trim().min(1, 'Due date is required'),
    tax_rate: z.coerce.number().min(0, 'Tax rate cannot be negative').max(100, 'Tax rate cannot exceed 100%'),
    notes: z.string().optional(),
    items: z.array(invoiceItemSchema).min(1, 'Add at least one line item'),
  })
  .refine((data) => !data.due_date || !data.issue_date || data.due_date >= data.issue_date, {
    message: 'Due date must be on or after the issue date',
    path: ['due_date'],
  });

export type InvoiceFormData = z.infer<typeof invoiceFormSchema>;

// ============================================================
// EXPENSE
// ============================================================

export const expenseFormSchema = z.object({
  project_id: z.string().optional(),
  description: z.string().trim().min(1, 'Description is required'),
  amount: z.coerce.number().min(0.01, 'Amount must be greater than 0'),
  category: z.string().trim().min(1, 'Category is required'),
  date: z.string().trim().min(1, 'Date is required'),
  notes: z.string().optional(),
});

export type ExpenseFormData = z.infer<typeof expenseFormSchema>;

/** Preset expense categories offered in the UI (free text also allowed). */
export const EXPENSE_CATEGORIES = [
  'Software',
  'Hardware',
  'Subscriptions',
  'Marketing',
  'Travel',
  'Office',
  'Contractors',
  'Education',
  'Fees',
  'Other',
] as const;

// ============================================================
// SEARCH / FILTERS
// ============================================================

export const financeSearchSchema = z.object({
  query: z.string().optional(),
  status: z.string().optional(), // '' = all
  project_id: z.string().optional(),
});

export type FinanceSearchParams = z.infer<typeof financeSearchSchema>;
