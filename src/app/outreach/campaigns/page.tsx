'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Megaphone, Plus } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { DashboardLayout } from '@/components/layout/dashboard-layout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { PageHeader } from '@/components/ui/page-header';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useOutreachCampaigns } from '@/hooks/use-outreach';
import { useOutreachStore } from '@/stores/outreach-store';
import { createClient } from '@/lib/supabase/client';
import { OutreachTabs } from '@/components/outreach/outreach-tabs';

const campaignSchema = z.object({
  name: z.string().min(1, 'Required'),
  description: z.string().optional(),
  daily_send_limit: z.string().optional(),
});

type CampaignFormData = z.infer<typeof campaignSchema>;

const statusVariant: Record<string, 'default' | 'secondary' | 'outline'> = {
  draft: 'outline',
  active: 'default',
  paused: 'secondary',
  completed: 'secondary',
};

export default function OutreachCampaignsPage() {
  const { data: campaigns = [], isLoading, error, refetch } = useOutreachCampaigns();
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const filteredCampaigns =
    statusFilter === 'all' ? campaigns : campaigns.filter((c) => c.status === statusFilter);
  const counts = {
    total: campaigns.length,
    active: campaigns.filter((c) => c.status === 'active').length,
    draft: campaigns.filter((c) => c.status === 'draft').length,
    completed: campaigns.filter((c) => c.status === 'completed').length,
  };
  const newOpen = useOutreachStore((s) => s.newCampaignOpen);
  const setNewOpen = useOutreachStore((s) => s.setNewCampaignOpen);
  const [createError, setCreateError] = useState<string | null>(null);

  const { register, handleSubmit, reset, formState: { isSubmitting } } = useForm<CampaignFormData>({
    resolver: zodResolver(campaignSchema),
    defaultValues: { name: '', description: '', daily_send_limit: '20' },
  });

  const onSubmit = async (data: CampaignFormData) => {
    setCreateError(null);
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      setCreateError('Not signed in');
      return;
    }
    const limit = data.daily_send_limit ? Number(data.daily_send_limit) : 20;
    const { error: insertError } = await supabase.from('campaigns').insert({
      user_id: user.id,
      name: data.name,
      description: data.description || null,
      status: 'draft',
      daily_send_limit: Number.isFinite(limit) ? limit : 20,
    });
    if (insertError) {
      setCreateError(insertError.message);
      return;
    }
    reset();
    setNewOpen(false);
    refetch();
  };

  return (
    <DashboardLayout>
      <div className="space-y-4">
        <PageHeader
          title="Campaigns"
          description="Sequences with steps, enrollment, and daily send limits."
          actions={
            <Button size="sm" className="h-8 gap-1.5 px-2.5 text-xs" onClick={() => setNewOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              New campaign
            </Button>
          }
        />
        <OutreachTabs />

        {!isLoading && campaigns.length > 0 && (
          <>
            <div className="grid gap-3 sm:grid-cols-4">
              {[
                { label: 'Total campaigns', value: counts.total },
                { label: 'Active', value: counts.active },
                { label: 'Drafts', value: counts.draft },
                { label: 'Completed', value: counts.completed },
              ].map((kpi) => (
                <Card key={kpi.label} className="p-4">
                  <p className="truncate text-xs font-medium text-muted-foreground">{kpi.label}</p>
                  <p className="num mt-1.5 text-[22px] font-semibold leading-none">{kpi.value}</p>
                </Card>
              ))}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {['all', 'draft', 'active', 'paused', 'completed'].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStatusFilter(s)}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-medium capitalize transition-colors duration-150 ease-out active:scale-[0.98] ${
                    statusFilter === s
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </>
        )}

        {isLoading ? (
          <div className="space-y-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-14 w-full" />
            ))}
          </div>
        ) : error ? (
          <ErrorState
            title="Failed to load campaigns"
            message={`${error.message} — if this mentions a missing table, apply supabase/migrations/0008_outreach_module.sql.`}
            onRetry={() => refetch()}
          />
        ) : filteredCampaigns.length === 0 ? (
          <EmptyState
            compact
            icon={Megaphone}
            title="No campaigns yet"
            description="Create a campaign, add steps, then enroll leads."
            action={{ label: 'New campaign', onClick: () => setNewOpen(true) }}
          />
        ) : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {filteredCampaigns.map((c) => (
              <Link key={c.id} href={`/outreach/campaigns/${c.id}`}>
                <Card className="h-full p-4 transition-shadow duration-150 ease-out hover:shadow-card">
                  <div className="flex items-start justify-between gap-2">
                    <p className="min-w-0 truncate text-sm font-semibold">{c.name}</p>
                    <Badge variant={statusVariant[c.status] ?? 'outline'} className="capitalize">
                      {c.status}
                    </Badge>
                  </div>
                  {c.description && (
                    <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{c.description}</p>
                  )}
                  <p className="num mt-3 text-[11px] text-muted-foreground">
                    {c.total_steps} steps · limit {c.daily_send_limit}/day
                  </p>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </div>

      <Dialog open={newOpen} onOpenChange={setNewOpen}>
        <DialogContent className="sm:max-w-[480px]">
          <DialogHeader>
            <DialogTitle>New campaign</DialogTitle>
            <DialogDescription>Starts as a draft — add steps and enroll leads from its page.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="camp-name">Name *</Label>
              <Input id="camp-name" {...register('name')} placeholder="Q1 SaaS founders" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="camp-desc">Description</Label>
              <Textarea id="camp-desc" rows={3} {...register('description')} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="camp-limit">Daily send limit</Label>
              <Input id="camp-limit" type="number" min={1} {...register('daily_send_limit')} />
            </div>
            {createError && <p className="text-xs text-destructive">{createError}</p>}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setNewOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                Create campaign
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
