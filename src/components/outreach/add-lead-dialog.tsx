'use client';

import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Loader2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { createClient } from '@/lib/supabase/client';
import { outreachKeys } from '@/hooks/use-outreach';
import { leadStatusOptions } from './lead-badges';

const leadSchema = z.object({
  first_name: z.string().min(1, 'Required'),
  last_name: z.string().optional(),
  email: z.string().email('Invalid email').optional().or(z.literal('')),
  company_name: z.string().optional(),
  job_title: z.string().optional(),
  phone: z.string().optional(),
  linkedin_url: z.string().optional(),
  website: z.string().optional(),
  deal_value: z.string().optional(),
  status: z.string().optional(),
});

type LeadFormData = z.infer<typeof leadSchema>;

interface AddLeadDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** When set, the dialog edits this lead instead of creating one. */
  lead?: import('@/types/outreach').Lead | null;
}

export function AddLeadDialog({ open, onOpenChange, lead }: AddLeadDialogProps) {
  const isEdit = !!lead;
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { isSubmitting },
  } = useForm<LeadFormData>({
    resolver: zodResolver(leadSchema),
    defaultValues: {
      first_name: lead?.first_name || '',
      last_name: lead?.last_name || '',
      email: lead?.email || '',
      company_name: lead?.company_name || '',
      job_title: lead?.job_title || '',
      phone: lead?.phone || '',
      linkedin_url: lead?.linkedin_url || '',
      website: lead?.website || '',
      deal_value: lead?.deal_value != null ? String(lead.deal_value) : '',
      status: lead?.status || 'new',
    },
  });
  const status = (watch('status') as string) || 'new';

  const onSubmit = async (data: LeadFormData) => {
    setError(null);
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      setError('Not signed in');
      return;
    }
    const deal = data.deal_value ? Number(data.deal_value) : null;
    const patch = {
      first_name: data.first_name,
      last_name: data.last_name || '',
      email: data.email || null,
      company_name: data.company_name || null,
      job_title: data.job_title || null,
      phone: data.phone || null,
      linkedin_url: data.linkedin_url || null,
      website: data.website || null,
      deal_value: Number.isFinite(deal) ? deal : null,
      status: data.status || 'new',
    };
    const { error: insertError } = lead
      ? await supabase.from('leads').update(patch).eq('id', lead.id)
      : await supabase.from('leads').insert({ user_id: user.id, ...patch, source: 'manual' });
    if (insertError) {
      setError(insertError.message);
      return;
    }
    reset();
    onOpenChange(false);
    queryClient.invalidateQueries({ queryKey: outreachKeys.leads() });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[560px]">
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Edit lead' : 'Add lead'}</DialogTitle>
          <DialogDescription>
            {isEdit ? 'Update lead details.' : 'Manual entry — or use CSV import for bulk.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="lead-first">First name *</Label>
              <Input id="lead-first" {...register('first_name')} placeholder="Ada" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="lead-last">Last name</Label>
              <Input id="lead-last" {...register('last_name')} placeholder="Lovelace" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="lead-email">Email</Label>
              <Input id="lead-email" type="email" {...register('email')} placeholder="ada@company.com" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="lead-phone">Phone</Label>
              <Input id="lead-phone" {...register('phone')} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="lead-company">Company</Label>
              <Input id="lead-company" {...register('company_name')} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="lead-title">Job title</Label>
              <Input id="lead-title" {...register('job_title')} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="lead-linkedin">LinkedIn URL</Label>
              <Input id="lead-linkedin" {...register('linkedin_url')} placeholder="https://linkedin.com/in/…" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="lead-website">Website</Label>
              <Input id="lead-website" {...register('website')} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="lead-deal">Deal value ($)</Label>
              <Input id="lead-deal" type="number" min={0} step="0.01" {...register('deal_value')} />
            </div>
            <div className="space-y-1.5">
              <Label>Status</Label>
              <Select value={status} onValueChange={(v: string | null) => setValue('status', v || 'new')}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {leadStatusOptions.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          {error && <p className="text-xs text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isEdit ? 'Save changes' : 'Add lead'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
