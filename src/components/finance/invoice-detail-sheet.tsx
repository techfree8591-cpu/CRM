'use client';

import { useState } from 'react';
import {
  Building2,
  CalendarDays,
  Check,
  Copy,
  FolderKanban,
  History,
  Pencil,
  Printer,
  ReceiptText,
  Trash2,
} from 'lucide-react';
import { differenceInCalendarDays, format, parseISO } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error-state';
import {
  useInvoice,
  useInvoiceActivities,
  useMarkInvoicePaid,
} from '@/hooks/use-finance';
import { useFinanceStore } from '@/stores/finance-store';
import { useAuth } from '@/components/providers/auth-provider';
import { effectiveStatus, invoiceStatusLabel } from '@/queries/finance';
import { InvoiceAssistantPanel } from '@/components/ai/invoice-assistant-panel';
import { InvoicePrintPreview } from '@/components/finance/invoice-print-preview';
import { formatCurrencyPrecise, formatCurrency } from '@/lib/format';
import type { InvoiceDetail, Profile } from '@/types/database';

const statusBadgeVariant: Record<string, 'default' | 'secondary' | 'outline' | 'destructive'> = {
  draft: 'outline',
  sent: 'default',
  paid: 'secondary',
  overdue: 'destructive',
  cancelled: 'outline',
};

/** Plain-text reminder a freelancer can paste into email/WhatsApp. */
function buildPaymentReminder(
  invoice: InvoiceDetail,
  currency: string,
  profile: Profile | null
): string {
  const clientName = invoice.client?.name?.split(' ')[0] || invoice.client?.company || 'there';
  const total = formatCurrency(Number(invoice.total), currency);
  const dueDate = format(parseISO(invoice.due_date), 'MMM d, yyyy');
  const daysLate = differenceInCalendarDays(new Date(), parseISO(invoice.due_date));

  const lines: string[] = [`Hi ${clientName},`, ''];

  if (daysLate > 0) {
    lines.push(
      `A quick reminder that invoice ${invoice.invoice_number} for ${total} is now ${daysLate} day${daysLate === 1 ? '' : 's'} past due (due ${dueDate}).`
    );
  } else {
    lines.push(
      `A friendly reminder that invoice ${invoice.invoice_number} for ${total} is due on ${dueDate}.`
    );
  }

  if (invoice.project?.name) {
    lines.push('', `Project: ${invoice.project.name}`);
  }

  lines.push(
    '',
    'Payment details are on the invoice. If this has already been handled, please disregard this note — and thank you.',
    '',
    'Best regards,',
    profile?.full_name || '',
    profile?.company_name ? `${profile.company_name}` : ''
  );

  return lines
    .filter((line, index, arr) => !(line === '' && arr[index - 1] === '' && index === arr.length - 1))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}


function ActivityList({ invoiceId }: { invoiceId: string }) {
  const { data: activities, isLoading, isError, error, refetch } = useInvoiceActivities(invoiceId);

  if (isLoading) {
    return (
      <div className="space-y-2">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-12 w-full" />
        ))}
      </div>
    );
  }
  if (isError) {
    return (
      <ErrorState
        title="Failed to load activity"
        message={error?.message || 'Could not load activity.'}
        onRetry={() => refetch()}
        className="py-8"
      />
    );
  }
  if (!activities || activities.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">
        No activity recorded for this invoice yet.
      </p>
    );
  }

  return (
    <div className="space-y-1">
      {activities.map((a) => (
        <div key={a.id} className="rounded-lg border px-3 py-2 text-sm">
          <div className="flex items-center justify-between gap-2">
            <p className="font-medium">{a.description || a.action}</p>
            <span className="shrink-0 text-xs text-muted-foreground">
              {format(parseISO(a.created_at), 'MMM d, h:mm a')}
            </span>
          </div>
          <p className="mt-0.5 text-xs capitalize text-muted-foreground">{a.action}</p>
        </div>
      ))}
    </div>
  );
}

export function InvoiceDetailSheet() {
  const { profile } = useAuth();
  const currency = profile?.currency || 'USD';
  const { selectedInvoice, setSelectedInvoice, openInvoiceForm, openDeleteInvoice } =
    useFinanceStore();
  const { data: invoice, isLoading, isError, error, refetch } = useInvoice(
    selectedInvoice?.id ?? null
  );
  const markPaid = useMarkInvoicePaid();

  const [printOpen, setPrintOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const eff = invoice ? effectiveStatus(invoice) : null;

  const handleCopyReminder = async () => {
    if (!invoice) return;
    try {
      await navigator.clipboard.writeText(buildPaymentReminder(invoice, currency, profile));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <Sheet open={!!selectedInvoice} onOpenChange={(open) => !open && setSelectedInvoice(null)}>
      <SheetContent side="right" className="w-full gap-0 sm:max-w-2xl">
        <SheetHeader>
          {isLoading ? (
            <Skeleton className="h-6 w-40" />
          ) : isError ? (
            <SheetTitle>Invoice</SheetTitle>
          ) : (
            <>
              <SheetTitle className="flex items-center gap-2 text-lg">
                <ReceiptText className="h-5 w-5" />
                {invoice?.invoice_number}
                {eff && <Badge variant={statusBadgeVariant[eff]}>{invoiceStatusLabel(eff)}</Badge>}
              </SheetTitle>
              <SheetDescription>
                Issued {invoice?.issue_date && format(parseISO(invoice.issue_date), 'MMM d, yyyy')}
                {' · '}Due {invoice?.due_date && format(parseISO(invoice.due_date), 'MMM d, yyyy')}
              </SheetDescription>
            </>
          )}
        </SheetHeader>

        {isError ? (
          <ErrorState
            title="Failed to load invoice"
            message={error?.message || 'Could not load invoice.'}
            onRetry={() => refetch()}
            className="py-10"
          />
        ) : isLoading || !invoice ? (
          <div className="space-y-4">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-40 w-full" />
          </div>
        ) : (
          <div className="flex-1 space-y-4 overflow-y-auto px-4 pb-4">
            {/* Quick actions */}
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => setPrintOpen(true)}>
                <Printer className="mr-1 h-3.5 w-3.5" />
                Preview / Print
              </Button>
              {invoice.status !== 'paid' && invoice.status !== 'cancelled' && (
                <Button variant="outline" size="sm" onClick={handleCopyReminder}>
                  {copied ? (
                    <Check className="mr-1 h-3.5 w-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="mr-1 h-3.5 w-3.5" />
                  )}
                  {copied ? 'Reminder copied' : 'Copy reminder'}
                </Button>
              )}
              {invoice.status !== 'paid' && (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setSelectedInvoice(null);
                      openInvoiceForm(invoice);
                    }}
                  >
                    <Pencil className="mr-1 h-3.5 w-3.5" />
                    Edit
                  </Button>
                  {invoice.status === 'sent' && (
                    <Button
                      size="sm"
                      className="bg-emerald-600 hover:bg-emerald-700"
                      disabled={markPaid.isPending}
                      onClick={() => markPaid.mutate(invoice)}
                    >
                      Mark as paid
                    </Button>
                  )}
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-destructive hover:text-destructive"
                    onClick={() => {
                      setSelectedInvoice(null);
                      openDeleteInvoice(invoice);
                    }}
                  >
                    <Trash2 className="mr-1 h-3.5 w-3.5" />
                    Delete
                  </Button>
                </>
              )}
            </div>

            {/* Client / project */}
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-lg border p-3">
                <p className="flex items-center gap-1 text-xs text-muted-foreground">
                  <Building2 className="h-3 w-3" /> Client
                </p>
                <p className="mt-1 truncate text-sm font-medium">
                  {invoice.client?.name || invoice.client?.company || '—'}
                </p>
              </div>
              <div className="rounded-lg border p-3">
                <p className="flex items-center gap-1 text-xs text-muted-foreground">
                  <FolderKanban className="h-3 w-3" /> Project
                </p>
                <p className="mt-1 truncate text-sm font-medium">
                  {invoice.project?.name || '—'}
                </p>
              </div>
            </div>

            {/* Paid info */}
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <CalendarDays className="h-4 w-4" />
              {invoice.paid_at
                ? `Paid on ${format(parseISO(invoice.paid_at), 'MMM d, yyyy')}`
                : invoice.status === 'cancelled'
                  ? 'Cancelled'
                  : 'Not yet paid'}
            </div>

            {/* Line items */}
            <Card>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Item</TableHead>
                      <TableHead className="text-right">Qty</TableHead>
                      <TableHead className="text-right">Price</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(invoice.items || []).map((item) => (
                      <TableRow key={item.id}>
                        <TableCell className="max-w-[160px] truncate">
                          {item.description}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">{item.quantity}</TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatCurrencyPrecise(Number(item.unit_price), currency)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatCurrencyPrecise(Number(item.amount), currency)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            {/* Totals */}
            <div className="space-y-1 rounded-lg border p-4 text-sm">
              <div className="flex justify-between text-muted-foreground">
                <span>Subtotal</span>
                <span className="tabular-nums">
                  {formatCurrencyPrecise(Number(invoice.subtotal), currency)}
                </span>
              </div>
              <div className="flex justify-between text-muted-foreground">
                <span>Tax ({Number(invoice.tax_rate)}%)</span>
                <span className="tabular-nums">
                  {formatCurrencyPrecise(Number(invoice.tax_amount), currency)}
                </span>
              </div>
              <Separator className="my-2" />
              <div className="flex justify-between text-base font-semibold">
                <span>Total</span>
                <span className="tabular-nums">
                  {formatCurrencyPrecise(Number(invoice.total), currency)}
                </span>
              </div>
            </div>

            {invoice.notes && (
              <div className="rounded-lg border p-3 text-sm">
                <p className="text-xs font-medium text-muted-foreground">Notes</p>
                <p className="mt-1 whitespace-pre-wrap">{invoice.notes}</p>
              </div>
            )}

            {/* AI Invoice Assistance */}
            {invoice.status !== 'paid' && invoice.status !== 'cancelled' && (
              <InvoiceAssistantPanel invoice={invoice} currency={currency} timezone={profile?.timezone} />
            )}

            {/* Activity */}
            <Tabs defaultValue="activity">
              <TabsList>
                <TabsTrigger value="activity">
                  <History className="h-3.5 w-3.5" />
                  Activity
                </TabsTrigger>
              </TabsList>
              <TabsContent value="activity" className="pt-2">
                <ActivityList invoiceId={invoice.id} />
              </TabsContent>
            </Tabs>
          </div>
        )}

        {invoice && (
          <InvoicePrintPreview
            invoice={invoice}
            currency={currency}
            profile={profile}
            open={printOpen}
            onOpenChange={setPrintOpen}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}
