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
import { useDeleteExpense } from '@/hooks/use-finance';
import { useFinanceStore } from '@/stores/finance-store';
import { formatCurrencyPrecise } from '@/lib/format';
import { useAuth } from '@/components/providers/auth-provider';

export function DeleteExpenseDialog() {
  const { profile } = useAuth();
  const currency = profile?.currency || 'USD';
  const { isDeleteExpenseOpen, deleteExpenseTarget, closeDeleteExpense } = useFinanceStore();
  const deleteExpense = useDeleteExpense();

  const onConfirm = async () => {
    if (!deleteExpenseTarget) return;
    await deleteExpense.mutateAsync(deleteExpenseTarget);
    closeDeleteExpense();
  };

  return (
    <Dialog
      open={isDeleteExpenseOpen}
      onOpenChange={(open) => !open && closeDeleteExpense()}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ReceiptText className="h-4 w-4" />
            Delete expense
          </DialogTitle>
          <DialogDescription>
            This will permanently delete this expense. This cannot be undone.
          </DialogDescription>
        </DialogHeader>

        {deleteExpenseTarget && (
          <div className="rounded-lg border bg-muted/40 p-3 text-sm">
            <p className="font-medium">{deleteExpenseTarget.description}</p>
            <p className="mt-0.5 text-muted-foreground">
              {deleteExpenseTarget.category} ·{' '}
              {formatCurrencyPrecise(Number(deleteExpenseTarget.amount), currency)}
            </p>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={closeDeleteExpense} disabled={deleteExpense.isPending}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={onConfirm} disabled={deleteExpense.isPending}>
            {deleteExpense.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Delete expense
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
