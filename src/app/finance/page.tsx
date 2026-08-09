'use client';

import { useMemo, useState } from 'react';
import { Download, Plus } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error-state';
import { PageHeader } from '@/components/ui/page-header';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { FinanceSummaryCards } from '@/components/finance/finance-summary-cards';
import { FinanceChart } from '@/components/finance/finance-chart';
import { RevenueBreakdown } from '@/components/finance/revenue-breakdown';
import { InvoicesTable } from '@/components/finance/invoices-table';
import { InvoiceFormDialog } from '@/components/finance/invoice-form-dialog';
import { InvoiceDetailSheet } from '@/components/finance/invoice-detail-sheet';
import { DeleteInvoiceDialog } from '@/components/finance/delete-invoice-dialog';
import { ExpensesList } from '@/components/finance/expenses-list';
import { ExpenseFormDialog } from '@/components/finance/expense-form-dialog';
import { DeleteExpenseDialog } from '@/components/finance/delete-expense-dialog';
import {
  useFinanceSummary,
  useMonthlyFinance,
  useRevenueByClient,
  useRevenueByProject,
  useInvoices,
  useExpensesList,
} from '@/hooks/use-finance';
import { useFinanceStore } from '@/stores/finance-store';
import { useAuth } from '@/components/providers/auth-provider';
import {
  buildExpenseExport,
  buildInvoiceExport,
  computeVisibleExpenses,
  computeVisibleInvoices,
  exportCsv,
  financePeriodOptions,
  type ExpenseSort,
  type FinancePeriod,
  type InvoiceSort,
} from '@/components/finance/finance-utils';

export default function FinancePage() {
  const { profile } = useAuth();
  const currency = profile?.currency || 'USD';
  const { searchParams, openInvoiceForm } = useFinanceStore();

  const summary = useFinanceSummary();
  const monthly = useMonthlyFinance();
  const byClient = useRevenueByClient();
  const byProject = useRevenueByProject();

  // Shared with the workspace tables below (same query keys → one fetch).
  // Search is applied client-side (number + client name), so it is not sent
  // to the server — this keeps client-name searches working.
  const invoices = useInvoices({
    status: searchParams.status || undefined,
    project_id: searchParams.project_id || undefined,
  });
  const expenses = useExpensesList({ project_id: searchParams.project_id || undefined });

  const [period, setPeriod] = useState<FinancePeriod>('all');
  const [activeTab, setActiveTab] = useState('invoices');
  const [invoiceSort, setInvoiceSort] = useState<InvoiceSort>('newest');
  const [expenseSort, setExpenseSort] = useState<ExpenseSort>('newest');

  // Export mirrors exactly what the active tab shows (same helpers + inputs).
  const exportPayload = useMemo(() => {
    if (activeTab === 'expenses') {
      return buildExpenseExport(
        computeVisibleExpenses(expenses.data || [], {
          query: searchParams.query,
          period,
          sort: expenseSort,
        })
      );
    }
    return buildInvoiceExport(
      computeVisibleInvoices(invoices.data || [], {
        query: searchParams.query,
        period,
        sort: invoiceSort,
      })
    );
  }, [
    activeTab,
    invoices.data,
    expenses.data,
    searchParams.query,
    period,
    invoiceSort,
    expenseSort,
  ]);

  const isLoading =
    summary.isLoading || monthly.isLoading || byClient.isLoading || byProject.isLoading;
  const isError = summary.isError || monthly.isError || byClient.isError || byProject.isError;
  const error =
    summary.error || monthly.error || byClient.error || byProject.error || null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Finance"
        description="Invoices, expenses, and cash-basis revenue — paid invoices only count as income."
        actions={
          <>
            <Select
              value={period}
              onValueChange={(v: string | null) => v && setPeriod(v as FinancePeriod)}
            >
              <SelectTrigger size="sm" className="w-[130px]" aria-label="Date range">
                <SelectValue placeholder="Period" />
              </SelectTrigger>
              <SelectContent>
                {financePeriodOptions.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                exportCsv(exportPayload.filename, exportPayload.headers, exportPayload.rows)
              }
              disabled={exportPayload.rows.length === 0}
            >
              <Download className="mr-1.5 h-3.5 w-3.5" />
              Export
            </Button>
            <Button size="sm" onClick={() => openInvoiceForm()}>
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              New Invoice
            </Button>
          </>
        }
      />

      {isLoading ? (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-[86px] w-full" />
            ))}
          </div>
          <div className="grid gap-4 xl:grid-cols-3">
            <Skeleton className="h-[320px] w-full xl:col-span-2" />
            <Skeleton className="h-[320px] w-full" />
          </div>
        </div>
      ) : isError ? (
        <ErrorState
          title="Failed to load finance data"
          message={error?.message || 'Could not load finance data.'}
          onRetry={() => {
            summary.refetch();
            monthly.refetch();
            byClient.refetch();
            byProject.refetch();
          }}
        />
      ) : (
        <>
          <FinanceSummaryCards data={summary.data!} currency={currency} />

          <div className="grid gap-4 xl:grid-cols-3">
            <div className="xl:col-span-2">
              <FinanceChart data={monthly.data || []} currency={currency} />
            </div>
            <div>
              <RevenueBreakdown
                byClient={byClient.data || []}
                byProject={byProject.data || []}
                currency={currency}
              />
            </div>
          </div>

          <Tabs value={activeTab} onValueChange={setActiveTab}>
            <TabsList>
              <TabsTrigger value="invoices">Invoices</TabsTrigger>
              <TabsTrigger value="expenses">Expenses</TabsTrigger>
            </TabsList>
            <TabsContent value="invoices" className="pt-4">
              <InvoicesTable period={period} sort={invoiceSort} onSortChange={setInvoiceSort} />
            </TabsContent>
            <TabsContent value="expenses" className="pt-4">
              <ExpensesList period={period} sort={expenseSort} onSortChange={setExpenseSort} />
            </TabsContent>
          </Tabs>
        </>
      )}

      {/* Dialogs + sheet */}
      <InvoiceFormDialog />
      <InvoiceDetailSheet />
      <DeleteInvoiceDialog />
      <ExpenseFormDialog />
      <DeleteExpenseDialog />
    </div>
  );
}
