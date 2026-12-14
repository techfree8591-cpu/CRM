'use client';

import { format, parseISO } from 'date-fns';
import { Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { formatCurrencyPrecise } from '@/lib/format';
import { effectiveStatus, invoiceStatusLabel } from '@/queries/finance';
import type { InvoiceDetail, Profile } from '@/types/database';

const stampLabel: Record<string, string> = {
  draft: 'Draft',
  sent: 'Unpaid',
  overdue: 'Overdue',
  paid: 'Paid',
  cancelled: 'Void',
};

const stampTone: Record<string, string> = {
  draft: 'border-zinc-300 text-zinc-400',
  sent: 'border-amber-500/60 text-amber-600',
  overdue: 'border-red-500/60 text-red-600',
  paid: 'border-emerald-500/60 text-emerald-600',
  cancelled: 'border-zinc-400 text-zinc-400',
};

interface InvoicePrintPreviewProps {
  invoice: InvoiceDetail;
  currency: string;
  profile: Profile | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function InvoicePrintPreview({
  invoice,
  currency,
  profile,
  open,
  onOpenChange,
}: InvoicePrintPreviewProps) {
  const status = effectiveStatus(invoice);
  const client = invoice.client;

  const issuedBy = profile?.company_name || profile?.full_name || 'Your business';
  const contactLines = [profile?.email, profile?.phone, profile?.website].filter(Boolean);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Printer className="h-4 w-4" />
            Invoice preview
          </DialogTitle>
          <DialogDescription>
            A4, print-ready. Use your browser&apos;s print dialog to save as PDF or paper.
          </DialogDescription>
        </DialogHeader>

        <div className="print-area overflow-hidden rounded-lg border border-border bg-white text-zinc-900 shadow-sm">
          <div className="relative space-y-7 p-8 text-[13px] leading-relaxed">
            {/* Status stamp */}
            <span
              className={`pointer-events-none absolute right-8 top-7 -rotate-6 rounded-md border-2 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em] ${stampTone[status] ?? stampTone.draft}`}
            >
              {stampLabel[status] ?? invoiceStatusLabel(status)}
            </span>

            {/* Header */}
            <header className="flex items-start justify-between gap-8 pr-24">
              <div className="space-y-1">
                <p className="text-[15px] font-semibold tracking-tight text-zinc-900">{issuedBy}</p>
                {profile?.job_title && <p className="text-[12px] text-zinc-500">{profile.job_title}</p>}
                <div className="mt-1 space-y-0.5 text-[11.5px] text-zinc-500">
                  {contactLines.map((line) => (
                    <p key={line}>{line}</p>
                  ))}
                </div>
              </div>
              <div className="text-right">
                <p className="text-[26px] font-semibold leading-none tracking-[0.14em] text-zinc-900">
                  INVOICE
                </p>
                <p className="mt-2 text-[12px] font-medium tabular-nums text-zinc-600">
                  {invoice.invoice_number}
                </p>
              </div>
            </header>

            <div className="h-px w-full bg-zinc-200" />

            {/* Parties + meta */}
            <section className="grid grid-cols-2 gap-8">
              <div>
                <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
                  Billed to
                </p>
                <p className="text-[13px] font-medium text-zinc-900">
                  {client?.name || 'No client'}
                </p>
                {client?.company && <p className="text-[12px] text-zinc-600">{client.company}</p>}
              </div>
              <div className="space-y-1.5 text-right">
                <div className="flex justify-between gap-6">
                  <span className="text-[11px] uppercase tracking-wide text-zinc-400">Issued</span>
                  <span className="tabular-nums text-zinc-700">
                    {format(parseISO(invoice.issue_date), 'MMM d, yyyy')}
                  </span>
                </div>
                <div className="flex justify-between gap-6">
                  <span className="text-[11px] uppercase tracking-wide text-zinc-400">Due</span>
                  <span className="tabular-nums text-zinc-700">
                    {format(parseISO(invoice.due_date), 'MMM d, yyyy')}
                  </span>
                </div>
                {invoice.project?.name && (
                  <div className="flex justify-between gap-6">
                    <span className="text-[11px] uppercase tracking-wide text-zinc-400">Project</span>
                    <span className="max-w-[160px] truncate text-zinc-700">
                      {invoice.project.name}
                    </span>
                  </div>
                )}
                <div className="flex justify-between gap-6">
                  <span className="text-[11px] uppercase tracking-wide text-zinc-400">Currency</span>
                  <span className="text-zinc-700">{currency}</span>
                </div>
              </div>
            </section>

            {/* Items */}
            <table className="w-full border-collapse">
              <thead>
                <tr className="border-b border-zinc-300">
                  <th className="pb-1.5 text-left text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-400">
                    Description
                  </th>
                  <th className="pb-1.5 text-right text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-400">
                    Qty
                  </th>
                  <th className="pb-1.5 text-right text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-400">
                    Rate
                  </th>
                  <th className="pb-1.5 text-right text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-400">
                    Amount
                  </th>
                </tr>
              </thead>
              <tbody>
                {(invoice.items || []).map((item) => (
                  <tr key={item.id} className="border-b border-zinc-100">
                    <td className="py-2 pr-3 text-zinc-800">{item.description}</td>
                    <td className="py-2 text-right tabular-nums text-zinc-600">
                      {Number(item.quantity)}
                    </td>
                    <td className="py-2 text-right tabular-nums text-zinc-600">
                      {formatCurrencyPrecise(Number(item.unit_price), currency)}
                    </td>
                    <td className="py-2 text-right tabular-nums font-medium text-zinc-900">
                      {formatCurrencyPrecise(Number(item.amount), currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Totals */}
            <section className="ml-auto w-full max-w-[260px] space-y-1.5">
              <div className="flex justify-between text-zinc-600">
                <span>Subtotal</span>
                <span className="tabular-nums">
                  {formatCurrencyPrecise(Number(invoice.subtotal), currency)}
                </span>
              </div>
              <div className="flex justify-between text-zinc-600">
                <span>Tax ({Number(invoice.tax_rate)}%)</span>
                <span className="tabular-nums">
                  {formatCurrencyPrecise(Number(invoice.tax_amount), currency)}
                </span>
              </div>
              <div className="flex justify-between border-t border-zinc-900 pt-2 text-[15px] font-semibold text-zinc-900">
                <span>Total</span>
                <span className="tabular-nums">
                  {formatCurrencyPrecise(Number(invoice.total), currency)}
                </span>
              </div>
            </section>

            {(invoice.notes || invoice.paid_at) && (
              <section className="space-y-2 border-t border-zinc-200 pt-4">
                {invoice.paid_at && (
                  <p className="text-[11.5px] font-medium text-emerald-600">
                    Paid on {format(parseISO(invoice.paid_at), 'MMM d, yyyy')}
                  </p>
                )}
                {invoice.notes && (
                  <>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
                      Notes
                    </p>
                    <p className="whitespace-pre-wrap text-[12px] text-zinc-600">{invoice.notes}</p>
                  </>
                )}
              </section>
            )}

            <footer className="flex items-center justify-between border-t border-zinc-200 pt-4 text-[10.5px] text-zinc-400">
              <span>Thank you for your business.</span>
              <span className="tabular-nums">{invoice.invoice_number}</span>
            </footer>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          <Button onClick={() => window.print()}>
            <Printer className="mr-1.5 h-3.5 w-3.5" />
            Print / Save PDF
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
