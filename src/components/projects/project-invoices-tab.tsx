'use client';

import { ReceiptText, CalendarDays } from 'lucide-react';
import { format, isBefore, parseISO, startOfDay } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error-state';
import { useProjectInvoices } from '@/hooks/use-project-detail';
import { useAuth } from '@/components/providers/auth-provider';
import { formatCurrencyPrecise } from '@/lib/format';
import type { Invoice } from '@/types/database';

const invoiceStatusConfig: Record<
  Invoice['status'],
  { label: string; variant: 'default' | 'secondary' | 'outline' | 'destructive' }
> = {
  draft: { label: 'Draft', variant: 'outline' },
  sent: { label: 'Sent', variant: 'default' },
  paid: { label: 'Paid', variant: 'secondary' },
  overdue: { label: 'Overdue', variant: 'destructive' },
  cancelled: { label: 'Cancelled', variant: 'outline' },
};

export function ProjectInvoicesTab({ projectId }: { projectId: string }) {
  const { profile } = useAuth();
  const currency = profile?.currency || 'USD';
  const { data, isLoading, isError, error, refetch } = useProjectInvoices(projectId);

  const totalBilled = (data ?? []).reduce((sum, inv) => sum + (Number(inv.total) || 0), 0);
  const totalPaid = (data ?? [])
    .filter((inv) => inv.status === 'paid')
    .reduce((sum, inv) => sum + (Number(inv.total) || 0), 0);

  return (
    <div className="space-y-4">
      {(data ?? []).length > 0 && (
        <div className="grid grid-cols-2 gap-3">
          <Card>
            <CardContent className="p-3">
              <p className="text-xs text-muted-foreground">Total billed</p>
              <p className="mt-0.5 text-lg font-bold">{formatCurrencyPrecise(totalBilled, currency)}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3">
              <p className="text-xs text-muted-foreground">Paid</p>
              <p className="mt-0.5 text-lg font-bold text-emerald-600 dark:text-emerald-400">
                {formatCurrencyPrecise(totalPaid, currency)}
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 2 }).map((_, i) => (
            <Skeleton key={i} className="h-[88px] w-full rounded-lg" />
          ))}
        </div>
      ) : isError ? (
        <ErrorState
          title="Failed to load invoices"
          message={error?.message || 'Could not load project invoices.'}
          onRetry={() => refetch()}
          className="py-8"
        />
      ) : !data || data.length === 0 ? (
        <EmptyState
          icon={ReceiptText}
          title="No invoices linked"
          description="Invoices created for this project in Finance will appear here."
          className="py-8"
        />
      ) : (
        <div className="space-y-2">
          {data.map((invoice) => {
            const overdue =
              invoice.status === 'overdue' ||
              (invoice.status === 'sent' &&
                invoice.due_date &&
                isBefore(parseISO(invoice.due_date), startOfDay(new Date())));
            return (
              <div key={invoice.id} className="rounded-lg border p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{invoice.invoice_number}</p>
                    <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                      <CalendarDays className="h-3 w-3" />
                      Issued {format(new Date(invoice.issue_date), 'MMM d, yyyy')}
                      {invoice.due_date && (
                        <>
                          {' · '}Due {format(new Date(invoice.due_date), 'MMM d, yyyy')}
                        </>
                      )}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <Badge
                      variant={invoiceStatusConfig[invoice.status].variant}
                      className={overdue ? 'bg-destructive text-destructive-foreground' : undefined}
                    >
                      {overdue && invoice.status === 'sent' ? 'Overdue' : invoiceStatusConfig[invoice.status].label}
                    </Badge>
                    <p className="text-sm font-semibold">
                      {formatCurrencyPrecise(Number(invoice.total), currency)}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
