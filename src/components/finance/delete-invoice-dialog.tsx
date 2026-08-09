'use client';

import { Loader2, ReceiptText } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useDeleteInvoice } from '@/hooks/use-finance';
import { useFinanceStore } from '@/stores/finance-store';
import { formatCurrencyPrecise } from '@/lib/format';
import { useAuth } from '@/components/providers/auth-provider';

export function DeleteInvoiceDialog() {
  const { profile } = useAuth();
  const currency = profile?.currency || 'USD';
  const { isDeleteInvoiceOpen, deleteInvoiceTarget, closeDeleteInvoice } = useFinanceStore();
  const deleteInvoice = useDeleteInvoice();

  const isPaid = deleteInvoiceTarget?.status === 'paid';

  const onConfirm = async () => {
    if (!deleteInvoiceTarget) return;
    await deleteInvoice.mutateAsync(deleteInvoiceTarget);
    closeDeleteInvoice();
  };

  return (
    <Dialog
      open={isDeleteInvoiceOpen}
      onOpenChange={(open) => !open && closeDeleteInvoice()}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ReceiptText className="h-4 w-4" />
            Delete invoice
          </DialogTitle>
          <DialogDescription>
            {isPaid
              ? 'This invoice has been paid and is locked financial history — it cannot be deleted.'
              : `This will permanently delete ${deleteInvoiceTarget?.invoice_number || 'this invoice'} and all of its line items. This cannot be undone.`}
          </DialogDescription>
        </DialogHeader>

        {!isPaid && deleteInvoiceTarget && (
          <div className="rounded-lg border bg-muted/40 p-3 text-sm">
            <p className="font-medium">{deleteInvoiceTarget.invoice_number}</p>
            <p className="mt-0.5 text-muted-foreground">
              {deleteInvoiceTarget.client?.name || '—'} ·{' '}
              {formatCurrencyPrecise(Number(deleteInvoiceTarget.total), currency)}
            </p>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={closeDeleteInvoice} disabled={deleteInvoice.isPending}>
            {isPaid ? 'Close' : 'Cancel'}
          </Button>
          {!isPaid && (
            <Button
              variant="destructive"
              onClick={onConfirm}
              disabled={deleteInvoice.isPending}
            >
              {deleteInvoice.isPending && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Delete invoice
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
