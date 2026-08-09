'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Plus, FileSignature, Trash2, Loader2, CalendarDays, DollarSign } from 'lucide-react';
import { format } from 'date-fns';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error-state';
import { clientContractSchema, type ClientContractFormData } from '@/validations/client';
import {
  useClientContracts,
  useCreateClientContract,
  useDeleteClientContract,
} from '@/hooks/use-client-detail';
import { formatCurrencyPrecise } from '@/lib/format';
import { useAuth } from '@/components/providers/auth-provider';
import type { Contract } from '@/types/database';

const contractStatusConfig: Record<Contract['status'], { label: string; variant: 'default' | 'secondary' | 'outline' | 'destructive' }> = {
  draft: { label: 'Draft', variant: 'outline' },
  active: { label: 'Active', variant: 'default' },
  completed: { label: 'Completed', variant: 'secondary' },
  terminated: { label: 'Terminated', variant: 'destructive' },
};

export function ClientContractsTab({ clientId }: { clientId: string }) {
  const { profile } = useAuth();
  const currency = profile?.currency || 'USD';
  const [showForm, setShowForm] = useState(false);
  const { data, isLoading, isError, error, refetch } = useClientContracts(clientId);
  const createContract = useCreateClientContract(clientId);
  const deleteContract = useDeleteClientContract(clientId);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm<ClientContractFormData>({
    resolver: zodResolver(clientContractSchema),
    defaultValues: {
      title: '',
      content: '',
      status: 'draft',
      value: '',
      start_date: '',
      end_date: '',
    },
  });

  const selectedStatus = watch('status');

  const onSubmit = async (data: ClientContractFormData) => {
    await createContract.mutateAsync(data);
    reset({ title: '', content: '', status: 'draft', value: '', start_date: '', end_date: '' });
    setShowForm(false);
  };

  const handleDelete = async (contract: Contract) => {
    setDeleteId(contract.id);
    try {
      await deleteContract.mutateAsync(contract);
    } finally {
      setDeleteId(null);
    }
  };

  return (
    <div className="space-y-4">
      {!showForm && (
        <Button variant="outline" size="sm" onClick={() => setShowForm(true)}>
          <Plus className="mr-2 h-4 w-4" />
          Add Contract
        </Button>
      )}

      {showForm && (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-3 rounded-lg border p-4">
          <div className="flex items-center justify-between">
            <Label className="text-sm font-medium">New Contract</Label>
            <Select
              value={selectedStatus}
              onValueChange={(v: string | null) => {
                if (v) setValue('status', v as ClientContractFormData['status']);
              }}
            >
              <SelectTrigger className="w-[140px] h-8">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="draft">Draft</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="completed">Completed</SelectItem>
                <SelectItem value="terminated">Terminated</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Input placeholder="Contract title" {...register('title')} aria-label="Contract title" />
            {errors.title && <p className="text-xs text-destructive">{errors.title.message}</p>}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label className="text-xs">Value</Label>
              <div className="relative">
                <DollarSign className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input type="number" step="0.01" min="0" placeholder="0.00" className="pl-9" {...register('value')} />
              </div>
              {errors.value && <p className="text-xs text-destructive">{errors.value.message}</p>}
            </div>
            <div className="space-y-2">
              <Label className="text-xs">Start Date</Label>
              <Input type="date" {...register('start_date')} />
            </div>
            <div className="space-y-2">
              <Label className="text-xs">End Date</Label>
              <Input type="date" {...register('end_date')} />
            </div>
          </div>
          <Textarea
            placeholder="Contract terms / content..."
            rows={3}
            {...register('content')}
            aria-label="Contract content"
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setShowForm(false);
                reset({ title: '', content: '', status: 'draft', value: '', start_date: '', end_date: '' });
              }}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={createContract.isPending}>
              {createContract.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save Contract
            </Button>
          </div>
        </form>
      )}

      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 2 }).map((_, i) => (
            <Skeleton key={i} className="h-[88px] w-full rounded-lg" />
          ))}
        </div>
      ) : isError ? (
        <ErrorState
          title="Failed to load contracts"
          message={error?.message || 'Could not load client contracts.'}
          onRetry={() => refetch()}
          className="py-8"
        />
      ) : !data || data.length === 0 ? (
        <EmptyState
          icon={FileSignature}
          title="No contracts yet"
          description="Add contracts to track agreements with this client."
          className="py-8"
        />
      ) : (
        <div className="space-y-3">
          {data.map((contract) => (
            <Card key={contract.id}>
              <CardContent className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="text-sm font-medium">{contract.title}</h4>
                      <Badge variant={contractStatusConfig[contract.status].variant}>
                        {contractStatusConfig[contract.status].label}
                      </Badge>
                    </div>
                    {contract.value !== null && contract.value !== undefined && (
                      <p className="mt-1 text-sm font-semibold">
                        {formatCurrencyPrecise(Number(contract.value), currency)}
                      </p>
                    )}
                    {(contract.start_date || contract.end_date) && (
                      <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                        <CalendarDays className="h-3 w-3" />
                        {contract.start_date ? format(new Date(contract.start_date), 'MMM d, yyyy') : '?'}
                        {' — '}
                        {contract.end_date ? format(new Date(contract.end_date), 'MMM d, yyyy') : 'ongoing'}
                      </p>
                    )}
                    {contract.content && (
                      <p className="mt-1.5 text-sm text-muted-foreground whitespace-pre-wrap line-clamp-3">
                        {contract.content}
                      </p>
                    )}
                  </div>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="shrink-0"
                    disabled={deleteId === contract.id}
                    onClick={() => handleDelete(contract)}
                  >
                    {deleteId === contract.id ? (
                      <Loader2 className="h-4 w-4 animate-spin text-destructive" />
                    ) : (
                      <Trash2 className="h-4 w-4 text-destructive" />
                    )}
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
