import { create } from 'zustand';
import type { ExpenseWithProject, InvoiceListItem } from '@/types/database';
import type { FinanceSearchParams } from '@/validations/finance';

// UI-only state managed by Zustand.
// Data fetching managed by React Query (see hooks/use-finance.ts).

interface FinanceStore {
  // Invoice list state
  searchParams: FinanceSearchParams;
  selectedInvoice: InvoiceListItem | null;

  // Dialogs
  isInvoiceFormOpen: boolean;
  editingInvoice: InvoiceListItem | null;
  /** Prefill values for a brand-new invoice (contextual quick-create). */
  invoiceDefaults: { client_id?: string; project_id?: string } | null;
  isDeleteInvoiceOpen: boolean;
  deleteInvoiceTarget: InvoiceListItem | null;

  isExpenseFormOpen: boolean;
  editingExpense: ExpenseWithProject | null;
  isDeleteExpenseOpen: boolean;
  deleteExpenseTarget: ExpenseWithProject | null;

  // Actions
  setSearchParams: (params: Partial<FinanceSearchParams>) => void;
  setSelectedInvoice: (invoice: InvoiceListItem | null) => void;
  openInvoiceForm: (
    invoice?: InvoiceListItem,
    defaults?: { client_id?: string; project_id?: string }
  ) => void;
  closeInvoiceForm: () => void;
  openDeleteInvoice: (invoice: InvoiceListItem) => void;
  closeDeleteInvoice: () => void;
  openExpenseForm: (expense?: ExpenseWithProject) => void;
  closeExpenseForm: () => void;
  openDeleteExpense: (expense: ExpenseWithProject) => void;
  closeDeleteExpense: () => void;
}

export const useFinanceStore = create<FinanceStore>((set) => ({
  searchParams: {
    query: '',
    status: '',
    project_id: '',
  },
  selectedInvoice: null,

  isInvoiceFormOpen: false,
  editingInvoice: null,
  invoiceDefaults: null,
  isDeleteInvoiceOpen: false,
  deleteInvoiceTarget: null,

  isExpenseFormOpen: false,
  editingExpense: null,
  isDeleteExpenseOpen: false,
  deleteExpenseTarget: null,

  setSearchParams: (params) =>
    set((state) => ({
      searchParams: { ...state.searchParams, ...params },
    })),

  setSelectedInvoice: (invoice) => set({ selectedInvoice: invoice }),

  openInvoiceForm: (invoice, defaults) =>
    set({
      isInvoiceFormOpen: true,
      editingInvoice: invoice || null,
      invoiceDefaults: invoice ? null : defaults || null,
    }),
  closeInvoiceForm: () =>
    set({ isInvoiceFormOpen: false, editingInvoice: null, invoiceDefaults: null }),

  openDeleteInvoice: (invoice) =>
    set({ isDeleteInvoiceOpen: true, deleteInvoiceTarget: invoice }),
  closeDeleteInvoice: () =>
    set({ isDeleteInvoiceOpen: false, deleteInvoiceTarget: null }),

  openExpenseForm: (expense) =>
    set({ isExpenseFormOpen: true, editingExpense: expense || null }),
  closeExpenseForm: () => set({ isExpenseFormOpen: false, editingExpense: null }),

  openDeleteExpense: (expense) =>
    set({ isDeleteExpenseOpen: true, deleteExpenseTarget: expense }),
  closeDeleteExpense: () =>
    set({ isDeleteExpenseOpen: false, deleteExpenseTarget: null }),
}));
