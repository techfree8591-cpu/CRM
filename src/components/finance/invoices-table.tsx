'use client';

import { useMemo } from 'react';
import {
  ArrowUpDown,
  CheckCircle2,
  Eye,
  Pencil,
  Plus,
  ReceiptText,
  Search,
  Trash2,
} from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useInvoices, useMarkInvoicePaid } from '@/hooks/use-finance';
import { useFinanceStore } from '@/stores/finance-store';
import { useAuth } from '@/components/providers/auth-provider';
import { formatCurrencyPrecise } from '@/lib/format';
import { effectiveStatus, invoiceStatusLabel } from '@/queries/finance';
import {
  computeVisibleInvoices,
  financePeriodLabel,
  invoiceSortOptions,
  type FinancePeriod,
  type InvoiceSort,
} from '@/components/finance/finance-utils';
const statusVariants: Record<
  string,
  'default' | 'secondary' | 'outline' | 'destructive'
> = {
  draft: 'outline',
  sent: 'default',
  paid: 'secondary',
  overdue: 'destructive',
  cancelled: 'outline',
};

interface InvoicesTableProps {
  period?: FinancePeriod;
  sort?: InvoiceSort;
  onSortChange?: (sort: InvoiceSort) => void;
}

export function InvoicesTable({
  period = 'all',
  sort = 'newest',
  onSortChange,
}: InvoicesTableProps) {
  const { profile } = useAuth();
  const currency = profile?.currency || 'USD';
  const { searchParams, setSearchParams, setSelectedInvoice, openInvoiceForm, openDeleteInvoice } =
    useFinanceStore();

  // Search is applied client-side (number + client name) in `filtered` below —
  // the server query stays unfiltered so client-name searches still work.
  const { data, isLoading, isError, error, refetch } = useInvoices({
    status: searchParams.status || undefined,
    project_id: searchParams.project_id || undefined,
  });
  const markPaid = useMarkInvoicePaid();

  const hasActiveFilter = !!(searchParams.query || searchParams.status) || period !== 'all';

  const filtered = useMemo(
    () => computeVisibleInvoices(data || [], { query: searchParams.query, period, sort }),
    [data, searchParams.query, period, sort]
  );

  const total = filtered.reduce((sum, inv) => sum + (Number(inv.total) || 0), 0);

  return (
    <Card>
      <CardContent className="space-y-4 pt-4">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1">
            <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchParams.query || ''}
              onChange={(e) => setSearchParams({ query: e.target.value })}
              placeholder="Search by number or client…"
              className="pl-8"
            />
          </div>
          <Select
            value={searchParams.status || 'all'}
            onValueChange={(v: string | null) => setSearchParams({ status: v === 'all' ? '' : (v ?? '') })}
          >
            <SelectTrigger className="w-[140px]" aria-label="Filter by status">
              <SelectValue placeholder="All statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="draft">Draft</SelectItem>
              <SelectItem value="sent">Pending</SelectItem>
              <SelectItem value="paid">Paid</SelectItem>
              <SelectItem value="overdue">Overdue</SelectItem>
              <SelectItem value="cancelled">Cancelled</SelectItem>
            </SelectContent>
          </Select>
          <Select
            value={sort}
            onValueChange={(v: string | null) => v && onSortChange?.(v as InvoiceSort)}
          >
            <SelectTrigger className="w-[130px]" aria-label="Sort invoices">
              <ArrowUpDown className="size-3.5" />
              <SelectValue placeholder="Sort" />
            </SelectTrigger>
            <SelectContent>
              {invoiceSortOptions.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button onClick={() => openInvoiceForm()}>
            <Plus className="mr-2 h-4 w-4" />
            New Invoice
          </Button>
        </div>

        {filtered.length > 0 && (
          <p className="text-sm text-muted-foreground">
            {filtered.length} invoice{filtered.length === 1 ? '' : 's'} · Total{' '}
            <span className="font-semibold tabular-nums">
              {formatCurrencyPrecise(total, currency)}
            </span>
            {period !== 'all' && (
              <span className="ml-1.5 text-xs text-muted-foreground/70">
                ({financePeriodLabel(period).toLowerCase()})
              </span>
            )}
          </p>
        )}

        {isLoading ? (
          <div className="space-y-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-11 w-full" />
            ))}
          </div>
        ) : isError ? (
          <ErrorState
            title="Failed to load invoices"
            message={error?.message || 'Could not load invoices.'}
            onRetry={() => refetch()}
            className="py-8"
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            compact
            icon={ReceiptText}
            title={hasActiveFilter ? 'No matching invoices' : 'No invoices yet'}
            description="Create your first invoice to start tracking revenue."
            action={{ label: 'New Invoice', onClick: () => openInvoiceForm() }}
            className="py-8"
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Invoice</TableHead>
                <TableHead>Client</TableHead>
                <TableHead>Project</TableHead>
                <TableHead>Due</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((invoice) => {
                const eff = effectiveStatus(invoice);
                return (
                  <TableRow key={invoice.id} className="cursor-pointer" onClick={() => setSelectedInvoice(invoice)}>
                    <TableCell className="font-medium">{invoice.invoice_number}</TableCell>
                    <TableCell>{invoice.client?.name || invoice.client?.company || '—'}</TableCell>
                    <TableCell className="max-w-[140px] truncate text-muted-foreground">
                      {invoice.project?.name || '—'}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {format(parseISO(invoice.due_date), 'MMM d, yyyy')}
                    </TableCell>
                    <TableCell>
                      <Badge variant={statusVariants[eff]}>
                        {invoiceStatusLabel(eff)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">
                      {formatCurrencyPrecise(Number(invoice.total), currency)}
                    </TableCell>
                    <TableCell className="text-right">
                      <div
                        className="flex items-center justify-end gap-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          title="View"
                          onClick={() => setSelectedInvoice(invoice)}
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                        {invoice.status !== 'paid' && (
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            title="Edit"
                            onClick={() => openInvoiceForm(invoice)}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                        )}
                        {invoice.status === 'sent' && (
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            title="Mark as paid"
                            className="text-emerald-600 hover:text-emerald-600"
                            disabled={markPaid.isPending}
                            onClick={() => markPaid.mutate(invoice)}
                          >
                            <CheckCircle2 className="h-4 w-4" />
                          </Button>
                        )}
                        {invoice.status !== 'paid' && (
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            title="Delete"
                            className="text-destructive hover:text-destructive"
                            onClick={() => openDeleteInvoice(invoice)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
