'use client';

import { useEffect, useMemo } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2, Plus, ReceiptText, Trash2 } from 'lucide-react';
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
import { useClients } from '@/hooks/use-clients';
import { useProjects } from '@/hooks/use-projects';
import {
  useCreateInvoice,
  useInvoice,
  useNextInvoiceNumber,
  useUpdateInvoice,
} from '@/hooks/use-finance';
import { useFinanceStore } from '@/stores/finance-store';
import { invoiceFormSchema, type InvoiceFormData } from '@/validations/finance';
import { computeInvoiceTotals } from '@/queries/finance';
import { useAuth } from '@/components/providers/auth-provider';
import { formatCurrencyPrecise } from '@/lib/format';

const emptyItem = { description: '', quantity: 1, unit_price: 0 };

export function InvoiceFormDialog() {
  const { isInvoiceFormOpen, editingInvoice, invoiceDefaults, closeInvoiceForm } = useFinanceStore();
  const { profile } = useAuth();
  const currency = profile?.currency || 'USD';
  const { data: clients = [] } = useClients();
  const { data: projects = [] } = useProjects();
  const { data: nextNumber } = useNextInvoiceNumber();
  // Full invoice (with line items) when editing — the store holds the list row.
  const { data: fullInvoice } = useInvoice(
    isInvoiceFormOpen && editingInvoice ? editingInvoice.id : null
  );
  const createInvoice = useCreateInvoice();
  const updateInvoice = useUpdateInvoice();

  const isEdit = !!editingInvoice;
  // Stable reference so the prefill effect doesn't re-run every render.
  const editItems = useMemo(() => fullInvoice?.items || [], [fullInvoice?.items]);

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    control,
    formState: { errors, isSubmitting },
  } = useForm<InvoiceFormData>({
    resolver: zodResolver(invoiceFormSchema),
    defaultValues: {
      client_id: '',
      project_id: '',
      invoice_number: '',
      status: 'draft',
      issue_date: new Date().toISOString().slice(0, 10),
      due_date: new Date().toISOString().slice(0, 10),
      tax_rate: 0,
      notes: '',
      items: [emptyItem],
    },
  });

  const { fields, append, remove } = useFieldArray({ control, name: 'items' });
  const watchedItems = watch('items');
  const taxRate = Number(watch('tax_rate')) || 0;
  const totals = computeInvoiceTotals(
    (watchedItems || []).map((i) => ({
      quantity: Number(i?.quantity) || 0,
      unit_price: Number(i?.unit_price) || 0,
    })),
    taxRate
  );

  // Populate when opening for edit, or prefill a fresh number when creating.
  useEffect(() => {
    if (!isInvoiceFormOpen) return;
    if (editingInvoice) {
      reset({
        client_id: editingInvoice.client_id,
        project_id: editingInvoice.project_id || '',
        invoice_number: editingInvoice.invoice_number,
        status: editingInvoice.status === 'overdue' ? 'sent' : editingInvoice.status,
        issue_date: editingInvoice.issue_date,
        due_date: editingInvoice.due_date,
        tax_rate: Number(editingInvoice.tax_rate) || 0,
        notes: editingInvoice.notes || '',
        items:
          editItems.length > 0
            ? editItems.map((it) => ({
                description: it.description,
                quantity: Number(it.quantity),
                unit_price: Number(it.unit_price),
              }))
            : [emptyItem],
      });
    } else {
      reset({
        client_id: invoiceDefaults?.client_id || '',
        project_id: invoiceDefaults?.project_id || '',
        invoice_number: '', // auto-filled at submit via getNextInvoiceNumber
        status: 'draft',
        issue_date: new Date().toISOString().slice(0, 10),
        due_date: new Date().toISOString().slice(0, 10),
        tax_rate: 0,
        notes: '',
        items: [emptyItem],
      });
    }
  }, [isInvoiceFormOpen, editingInvoice, invoiceDefaults, editItems, reset]);

  const onSubmit = async (data: InvoiceFormData) => {
    const payload: InvoiceFormData = {
      ...data,
      invoice_number: data.invoice_number?.trim() || nextNumber || '',
      items: data.items.map((i) => ({
        description: i.description,
        quantity: Number(i.quantity),
        unit_price: Number(i.unit_price),
      })),
    };
    if (isEdit && editingInvoice) {
      await updateInvoice.mutateAsync({ id: editingInvoice.id, data: payload });
    } else {
      await createInvoice.mutateAsync(payload);
    }
    closeInvoiceForm();
  };

  const mutationError = isEdit ? updateInvoice.error : createInvoice.error;

  return (
    <Dialog open={isInvoiceFormOpen} onOpenChange={(open) => !open && closeInvoiceForm()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ReceiptText className="h-4 w-4" />
            {isEdit ? `Edit ${editingInvoice?.invoice_number}` : 'New Invoice'}
          </DialogTitle>
          <DialogDescription>
            {isEdit && editingInvoice?.status === 'paid'
              ? 'Paid invoices are locked financial history and cannot be edited.'
              : 'Line item amounts are snapshotted on this invoice — later project rate changes never alter them.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {/* Header row: client / project / status */}
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-2">
              <Label>Client *</Label>
              <Select
                value={watch('client_id')}
                onValueChange={(v: string | null) => setValue('client_id', v || '')}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select client" />
                </SelectTrigger>
                <SelectContent>
                  {clients.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                      {c.company ? ` — ${c.company}` : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.client_id && (
                <p className="text-xs text-destructive">{String(errors.client_id.message)}</p>
              )}
            </div>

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
              <Label>Status</Label>
              <Select
                value={watch('status')}
                onValueChange={(v: string | null) => setValue('status', (v || 'draft') as InvoiceFormData['status'])}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="draft">Draft</SelectItem>
                  <SelectItem value="sent">Pending</SelectItem>
                  <SelectItem value="paid">Paid</SelectItem>
                  <SelectItem value="cancelled">Cancelled</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Number + dates + tax */}
          <div className="grid gap-4 sm:grid-cols-4">
            <div className="space-y-2">
              <Label htmlFor="invoice_number">Invoice #</Label>
              <Input
                id="invoice_number"
                placeholder="Auto: INV-0001"
                {...register('invoice_number')}
              />
              {errors.invoice_number && (
                <p className="text-xs text-destructive">{String(errors.invoice_number.message)}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="issue_date">Issue date</Label>
              <Input id="issue_date" type="date" {...register('issue_date')} />
              {errors.issue_date && (
                <p className="text-xs text-destructive">{String(errors.issue_date.message)}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="due_date">Due date</Label>
              <Input id="due_date" type="date" {...register('due_date')} />
              {errors.due_date && (
                <p className="text-xs text-destructive">{String(errors.due_date.message)}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="tax_rate">Tax rate (%)</Label>
              <Input
                id="tax_rate"
                type="number"
                min="0"
                max="100"
                step="0.01"
                {...register('tax_rate')}
              />
              {errors.tax_rate && (
                <p className="text-xs text-destructive">{String(errors.tax_rate.message)}</p>
              )}
            </div>
          </div>

          {/* Line items */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Line items</Label>
              <Button type="button" variant="outline" size="sm" onClick={() => append(emptyItem)}>
                <Plus className="mr-1 h-3 w-3" />
                Add item
              </Button>
            </div>

            {fields.map((field, index) => (
              <div key={field.id} className="grid grid-cols-[1fr_70px_90px_32px] items-start gap-2">
                <div className="space-y-1">
                  <Input placeholder="Description" {...register(`items.${index}.description`)} />
                  {errors.items?.[index]?.description && (
                    <p className="text-xs text-destructive">
                      {String(errors.items[index]?.description?.message)}
                    </p>
                  )}
                </div>
                <div className="space-y-1">
                  <Input
                    type="number"
                    min="0"
                    step="any"
                    placeholder="Qty"
                    {...register(`items.${index}.quantity`)}
                  />
                  {errors.items?.[index]?.quantity && (
                    <p className="text-xs text-destructive">
                      {String(errors.items[index]?.quantity?.message)}
                    </p>
                  )}
                </div>
                <div className="space-y-1">
                  <Input
                    type="number"
                    min="0"
                    step="any"
                    placeholder="Price"
                    {...register(`items.${index}.unit_price`)}
                  />
                  {errors.items?.[index]?.unit_price && (
                    <p className="text-xs text-destructive">
                      {String(errors.items[index]?.unit_price?.message)}
                    </p>
                  )}
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  disabled={fields.length <= 1}
                  className="text-destructive hover:text-destructive"
                  onClick={() => remove(index)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}

            {typeof errors.items?.message === 'string' && (
              <p className="text-xs text-destructive">{errors.items.message}</p>
            )}

            {/* Live totals preview */}
            <div className="flex justify-end border-t pt-2 text-sm">
              <div className="space-y-0.5 text-right">
                <p className="text-muted-foreground">
                  Subtotal:{' '}
                  <span className="font-medium tabular-nums text-foreground">
                    {formatCurrencyPrecise(totals.subtotal, currency)}
                  </span>
                </p>
                <p className="text-muted-foreground">
                  Tax ({totals.tax_rate}%):{' '}
                  <span className="font-medium tabular-nums text-foreground">
                    {formatCurrencyPrecise(totals.tax_amount, currency)}
                  </span>
                </p>
                <p className="text-base font-semibold">
                  Total: {formatCurrencyPrecise(totals.total, currency)}
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="notes">Notes</Label>
            <Textarea id="notes" rows={2} placeholder="Payment terms, thanks, etc." {...register('notes')} />
          </div>

          {mutationError && (
            <p className="text-sm text-destructive">{mutationError.message}</p>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={closeInvoiceForm}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isEdit ? 'Save changes' : 'Create invoice'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
