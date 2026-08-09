'use client';

import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useProjects } from '@/hooks/use-projects';
import { useCreateExpense, useUpdateExpense } from '@/hooks/use-finance';
import { useFinanceStore } from '@/stores/finance-store';
import {
  EXPENSE_CATEGORIES,
  expenseFormSchema,
  type ExpenseFormData,
} from '@/validations/finance';

export function ExpenseFormDialog() {
  const { isExpenseFormOpen, editingExpense, closeExpenseForm } = useFinanceStore();
  const { data: projects = [] } = useProjects();
  const createExpense = useCreateExpense();
  const updateExpense = useUpdateExpense();

  const isEdit = !!editingExpense;

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<ExpenseFormData>({
    resolver: zodResolver(expenseFormSchema),
    defaultValues: {
      project_id: '',
      description: '',
      amount: 0,
      category: 'Software',
      date: new Date().toISOString().slice(0, 10),
      notes: '',
    },
  });

  useEffect(() => {
    if (!isExpenseFormOpen) return;
    if (editingExpense) {
      reset({
        project_id: editingExpense.project_id || '',
        description: editingExpense.description,
        amount: Number(editingExpense.amount),
        category: editingExpense.category,
        date: editingExpense.date,
        notes: editingExpense.notes || '',
      });
    } else {
      reset({
        project_id: '',
        description: '',
        amount: 0,
        category: 'Software',
        date: new Date().toISOString().slice(0, 10),
        notes: '',
      });
    }
  }, [isExpenseFormOpen, editingExpense, reset]);

  const onSubmit = async (data: ExpenseFormData) => {
    if (isEdit && editingExpense) {
      await updateExpense.mutateAsync({ id: editingExpense.id, data });
    } else {
      await createExpense.mutateAsync(data);
    }
    closeExpenseForm();
  };

  const mutationError = isEdit ? updateExpense.error : createExpense.error;

  return (
    <Dialog open={isExpenseFormOpen} onOpenChange={(open) => !open && closeExpenseForm()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ReceiptText className="h-4 w-4" />
            {isEdit ? 'Edit Expense' : 'Add Expense'}
          </DialogTitle>
          <DialogDescription>Log a cost against a project or your business.</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Project</Label>
              <Select
                value={watch('project_id') || 'none'}
                onValueChange={(v: string | null) => setValue('project_id', v === 'none' ? '' : (v ?? ''))}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="No project" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No project</SelectItem>
                  {projects.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Category</Label>
              <Select
                value={watch('category')}
                onValueChange={(v: string | null) => setValue('category', v || 'Other')}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {EXPENSE_CATEGORIES.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="expense-description">Description *</Label>
            <Input
              id="expense-description"
              placeholder="e.g. Figma plan, hosting, contractor…"
              {...register('description')}
            />
            {errors.description && (
              <p className="text-xs text-destructive">{String(errors.description.message)}</p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="expense-amount">Amount *</Label>
              <Input
                id="expense-amount"
                type="number"
                min="0.01"
                step="0.01"
                placeholder="0.00"
                {...register('amount')}
              />
              {errors.amount && (
                <p className="text-xs text-destructive">{String(errors.amount.message)}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="expense-date">Date *</Label>
              <Input id="expense-date" type="date" {...register('date')} />
              {errors.date && (
                <p className="text-xs text-destructive">{String(errors.date.message)}</p>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="expense-notes">Notes</Label>
            <Textarea id="expense-notes" rows={2} placeholder="Optional details" {...register('notes')} />
          </div>

          {mutationError && <p className="text-sm text-destructive">{mutationError.message}</p>}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={closeExpenseForm}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isEdit ? 'Save changes' : 'Add expense'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
