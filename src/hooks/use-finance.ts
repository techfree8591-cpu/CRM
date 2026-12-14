'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createExpense,
  createInvoice,
  deleteExpense,
  deleteInvoice,
  fetchExpenseActivities,
  fetchExpensesList,
  fetchFinanceSummary,
  fetchInvoice,
  fetchInvoiceActivities,
  fetchInvoices,
  fetchMonthlyFinance,
  fetchRevenueByClient,
  fetchRevenueByProject,
  fetchUnbilledTime,
  getNextInvoiceNumber,
  markInvoicePaid,
  updateExpense,
  updateInvoice,
  type FetchExpensesParams,
  type FetchInvoicesParams,
} from '@/queries/finance';
import type {
  Expense,
  Invoice,
  InvoiceDetail,
} from '@/types/database';
import type { ExpenseFormData, InvoiceFormData } from '@/validations/finance';
import { dashboardKeys } from '@/hooks/use-dashboard';
import { projectDetailKeys } from '@/hooks/use-project-detail';
import { clientDetailKeys } from '@/hooks/use-client-detail';

// ============================================================
// QUERY KEYS
// ============================================================

export const financeKeys = {
  all: ['finance'] as const,
  invoices: (params: FetchInvoicesParams) => ['finance', 'invoices', params] as const,
  invoice: (id: string) => ['finance', 'invoice', id] as const,
  nextNumber: ['finance', 'next-number'] as const,
  summary: ['finance', 'summary'] as const,
  monthly: ['finance', 'monthly'] as const,
  revenueByClient: ['finance', 'revenue-by-client'] as const,
  revenueByProject: ['finance', 'revenue-by-project'] as const,
  expenses: (params: FetchExpensesParams) => ['finance', 'expenses', params] as const,
  unbilled: ['finance', 'unbilled-time'] as const,
  invoiceActivities: (id: string) => ['finance', 'invoice-activities', id] as const,
  expenseActivities: (id: string) => ['finance', 'expense-activities', id] as const,
};

// ============================================================
// QUERIES
// ============================================================

export function useInvoices(params: FetchInvoicesParams = {}) {
  return useQuery({
    queryKey: financeKeys.invoices(params),
    queryFn: () => fetchInvoices(params),
    staleTime: 15 * 1000,
  });
}

export function useInvoice(invoiceId: string | null) {
  return useQuery({
    queryKey: financeKeys.invoice(invoiceId ?? ''),
    queryFn: () => fetchInvoice(invoiceId as string),
    enabled: !!invoiceId,
    staleTime: 30 * 1000,
  });
}

export function useNextInvoiceNumber() {
  return useQuery({
    queryKey: financeKeys.nextNumber,
    queryFn: getNextInvoiceNumber,
    staleTime: 60 * 1000,
  });
}

export function useFinanceSummary() {
  return useQuery({
    queryKey: financeKeys.summary,
    queryFn: fetchFinanceSummary,
    staleTime: 30 * 1000,
  });
}

export function useMonthlyFinance() {
  return useQuery({
    queryKey: financeKeys.monthly,
    queryFn: fetchMonthlyFinance,
    staleTime: 60 * 1000,
  });
}

export function useRevenueByClient() {
  return useQuery({
    queryKey: financeKeys.revenueByClient,
    queryFn: fetchRevenueByClient,
    staleTime: 60 * 1000,
  });
}

export function useRevenueByProject() {
  return useQuery({
    queryKey: financeKeys.revenueByProject,
    queryFn: fetchRevenueByProject,
    staleTime: 60 * 1000,
  });
}

export function useUnbilledTime() {
  return useQuery({
    queryKey: financeKeys.unbilled,
    queryFn: fetchUnbilledTime,
    staleTime: 30 * 1000,
  });
}

export function useExpensesList(params: FetchExpensesParams = {}) {
  return useQuery({
    queryKey: financeKeys.expenses(params),
    queryFn: () => fetchExpensesList(params),
    staleTime: 15 * 1000,
  });
}

export function useInvoiceActivities(invoiceId: string | null) {
  return useQuery({
    queryKey: financeKeys.invoiceActivities(invoiceId ?? ''),
    queryFn: () => fetchInvoiceActivities(invoiceId as string),
    enabled: !!invoiceId,
    staleTime: 30 * 1000,
  });
}

export function useExpenseActivities(expenseId: string | null) {
  return useQuery({
    queryKey: financeKeys.expenseActivities(expenseId ?? ''),
    queryFn: () => fetchExpenseActivities(expenseId as string),
    enabled: !!expenseId,
    staleTime: 30 * 1000,
  });
}

// ============================================================
// MUTATIONS — cross-module invalidation so the Dashboard,
// Project detail (linked invoices), and Client detail (revenue)
// stay in sync with every finance change.
// ============================================================

function invalidateFinance(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: financeKeys.all });
  queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
}

function invalidateInvoiceLinks(
  queryClient: ReturnType<typeof useQueryClient>,
  invoice: InvoiceDetail | Invoice | null | undefined
) {
  if (!invoice) return;
  if (invoice.project_id) {
    queryClient.invalidateQueries({ queryKey: projectDetailKeys.invoices(invoice.project_id) });
  }
  if (invoice.client_id) {
    queryClient.invalidateQueries({ queryKey: clientDetailKeys.revenue(invoice.client_id) });
    queryClient.invalidateQueries({ queryKey: clientDetailKeys.detail(invoice.client_id) });
  }
}

export function useCreateInvoice() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: InvoiceFormData) => createInvoice(input),
    onSuccess: (invoice) => {
      invalidateFinance(queryClient);
      invalidateInvoiceLinks(queryClient, invoice);
    },
  });
}

export function useUpdateInvoice() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: InvoiceFormData }) =>
      updateInvoice(id, data),
    onSuccess: (invoice) => {
      invalidateFinance(queryClient);
      invalidateInvoiceLinks(queryClient, invoice);
    },
  });
}

export function useDeleteInvoice() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (invoice: Invoice) => deleteInvoice(invoice),
    onSuccess: (_, invoice) => {
      invalidateFinance(queryClient);
      invalidateInvoiceLinks(queryClient, invoice);
    },
  });
}

export function useMarkInvoicePaid() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (invoice: Invoice) => markInvoicePaid(invoice),
    onSuccess: (invoice) => {
      invalidateFinance(queryClient);
      invalidateInvoiceLinks(queryClient, invoice);
    },
  });
}

export function useCreateExpense() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: ExpenseFormData) => createExpense(input),
    onSuccess: () => {
      invalidateFinance(queryClient);
    },
  });
}

export function useUpdateExpense() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: ExpenseFormData }) =>
      updateExpense(id, data),
    onSuccess: () => {
      invalidateFinance(queryClient);
    },
  });
}

export function useDeleteExpense() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (expense: Expense) => deleteExpense(expense),
    onSuccess: () => {
      invalidateFinance(queryClient);
    },
  });
}
