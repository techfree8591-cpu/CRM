'use client';

import { useMemo, useState } from 'react';
import { addDays, format, parseISO } from 'date-fns';
import { CheckCircle2, Clock3, Loader2, ReceiptText, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error-state';
import { useAuth } from '@/components/providers/auth-provider';
import { useCreateInvoice, useUnbilledTime } from '@/hooks/use-finance';
import { formatCurrency } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { UnbilledGroup } from '@/queries/finance';
import type { InvoiceFormData } from '@/validations/finance';

interface BillUnbilledHoursDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function buildInvoiceInput(group: UnbilledGroup): InvoiceFormData {
  const today = new Date();
  return {
    client_id: group.client_id,
    project_id: group.project_id,
    status: 'draft',
    issue_date: format(today, 'yyyy-MM-dd'),
    due_date: format(addDays(today, 14), 'yyyy-MM-dd'),
    tax_rate: 0,
    notes: `Billable hours for ${group.project_name} (${format(
      parseISO(group.first_date),
      'MMM d'
    )} – ${format(parseISO(group.last_date), 'MMM d, yyyy')}).`,
    items: [
      {
        description: `Professional services — ${group.hours}h on ${group.project_name}`,
        quantity: group.hours,
        unit_price: group.rate,
      },
    ],
  };
}

export function BillUnbilledHoursDialog({ open, onOpenChange }: BillUnbilledHoursDialogProps) {
  const { profile } = useAuth();
  const currency = profile?.currency || 'USD';
  const { data, isLoading, isError, error, refetch } = useUnbilledTime();
  const createInvoice = useCreateInvoice();

  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const [createdCount, setCreatedCount] = useState(0);

  const groups = data ?? [];

  const selected = useMemo(
    () => groups.filter((g) => !excluded.has(g.project_id)),
    [groups, excluded]
  );

  const selectedTotal = selected.reduce((sum, g) => sum + g.amount, 0);
  const selectedHours = selected.reduce((sum, g) => sum + g.hours, 0);

  const toggle = (projectId: string) => {
    setExcluded((prev) => {
      const next = new Set(prev);
      if (next.has(projectId)) next.delete(projectId);
      else next.add(projectId);
      return next;
    });
  };

  const handleCreate = async () => {
    if (selected.length === 0) return;
    let count = 0;
    for (const group of selected) {
      await createInvoice.mutateAsync(buildInvoiceInput(group));
      count += 1;
    }
    setCreatedCount(count);
    setExcluded(new Set());
    await refetch();
  };

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setCreatedCount(0);
      setExcluded(new Set());
    }
    onOpenChange(next);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ReceiptText className="h-4 w-4" />
            Bill unbilled hours
          </DialogTitle>
          <DialogDescription>
            Billable time that no invoice covers yet. Each project becomes one draft invoice you
            can review before sending.
          </DialogDescription>
        </DialogHeader>

        {createdCount > 0 ? (
          <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/5 p-4">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
              <div className="space-y-1">
                <p className="text-sm font-medium">
                  {createdCount} draft invoice{createdCount === 1 ? '' : 's'} created
                </p>
                <p className="text-xs text-muted-foreground">
                  Find them in the Invoices tab with status “Draft”. Review the line items, then
                  send when you&apos;re ready.
                </p>
              </div>
            </div>
          </div>
        ) : isLoading ? (
          <div className="space-y-2">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-14 w-full" />
            ))}
          </div>
        ) : isError ? (
          <ErrorState
            title="Couldn't load billable time"
            message={error?.message || 'Try again in a moment.'}
            onRetry={() => refetch()}
          />
        ) : groups.length === 0 ? (
          <EmptyState
            compact
            icon={Sparkles}
            title="Nothing left to bill"
            description="Every completed billable time entry is already covered by an invoice."
          />
        ) : (
          <div className="space-y-2">
            {groups.map((group) => {
              const isSelected = !excluded.has(group.project_id);
              return (
                <button
                  key={group.project_id}
                  type="button"
                  onClick={() => toggle(group.project_id)}
                  className={cn(
                    'flex w-full items-start gap-3 rounded-lg border p-3 text-left transition-colors',
                    isSelected
                      ? 'border-primary/40 bg-primary/[0.04]'
                      : 'border-border bg-surface-2/40 hover:bg-surface-2/70'
                  )}
                >
                  <span
                    className={cn(
                      'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors',
                      isSelected
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border bg-transparent'
                    )}
                  >
                    {isSelected && <CheckCircle2 className="h-3 w-3" strokeWidth={3} />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="truncate text-[13px] font-medium">
                        {group.project_name}
                      </span>
                      <span className="shrink-0 text-[13px] font-semibold num">
                        {formatCurrency(group.amount, currency)}
                      </span>
                    </span>
                    <span className="mt-0.5 flex items-center justify-between gap-3 text-[11px] text-muted-foreground">
                      <span className="truncate">{group.client_name}</span>
                      <span className="flex shrink-0 items-center gap-2 num">
                        <span className="inline-flex items-center gap-1">
                          <Clock3 className="h-3 w-3" />
                          {group.hours}h
                        </span>
                        <span>·</span>
                        <span>{group.entry_count} entries</span>
                        <span>·</span>
                        <span>{formatCurrency(group.rate, currency)}/h</span>
                      </span>
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        )}

        <DialogFooter className="items-center gap-3 sm:justify-between">
          <p className="text-xs text-muted-foreground num">
            {selected.length > 0
              ? `${selectedHours}h · ${formatCurrency(selectedTotal, currency)} across ${selected.length} project${selected.length === 1 ? '' : 's'}`
              : 'Select at least one project'}
          </p>
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={() => handleOpenChange(false)}>
              {createdCount > 0 ? 'Done' : 'Cancel'}
            </Button>
            <Button
              onClick={handleCreate}
              disabled={selected.length === 0 || createInvoice.isPending || createdCount > 0}
            >
              {createInvoice.isPending ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <ReceiptText className="mr-1.5 h-3.5 w-3.5" />
              )}
              Create {selected.length || ''} draft invoice{selected.length === 1 ? '' : 's'}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
