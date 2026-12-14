'use client';

import { use, useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Loader2, Plus } from 'lucide-react';
import { DashboardLayout } from '@/components/layout/dashboard-layout';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useOutreachLeads } from '@/hooks/use-outreach';
import { createClient } from '@/lib/supabase/client';
import {
  fetchCampaign,
  fetchCampaignSteps,
  fetchCampaignLeads,
} from '@/queries/outreach';
import { OutreachTabs } from '@/components/outreach/outreach-tabs';

export default function CampaignDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const queryClient = useQueryClient();
  const { data: leads = [] } = useOutreachLeads();
  const [enrollLeadId, setEnrollLeadId] = useState('');
  const [enrolling, setEnrolling] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const campaignQuery = useQuery({
    queryKey: ['outreach', 'campaign', id],
    queryFn: () => fetchCampaign(id),
  });
  const stepsQuery = useQuery({
    queryKey: ['outreach', 'campaign-steps', id],
    queryFn: () => fetchCampaignSteps(id),
  });
  const enrolledQuery = useQuery({
    queryKey: ['outreach', 'campaign-leads', id],
    queryFn: () => fetchCampaignLeads(id),
  });

  const campaign = campaignQuery.data;
  const leadNameById = new Map(leads.map((l) => [l.id, l.full_name || l.company_name || l.email || l.id]));

  const updateStatus = async (status: string) => {
    const supabase = createClient();
    const { error: updateError } = await supabase
      .from('campaigns')
      .update({ status })
      .eq('id', id);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    queryClient.invalidateQueries({ queryKey: ['outreach', 'campaign', id] });
    queryClient.invalidateQueries({ queryKey: ['outreach', 'campaigns'] });
  };

  const handleEnroll = async () => {
    if (!enrollLeadId) return;
    setEnrolling(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/outreach/campaigns/${id}/enroll`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ leadIds: [enrollLeadId] }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Enrollment failed');
      setNotice(
        data.blocked?.length
          ? `Blocked: ${data.blocked.map((b: { reason: string }) => b.reason).join(', ')}`
          : 'Lead enrolled.'
      );
      enrolledQuery.refetch();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Enrollment failed');
    } finally {
      setEnrolling(false);
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            className="h-7 gap-1 px-2 text-xs"
            render={<Link href="/outreach/campaigns" />}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Campaigns
          </Button>
        </div>
        <OutreachTabs />

        {campaignQuery.isLoading ? (
          <Skeleton className="h-40 w-full" />
        ) : !campaign ? (
          <EmptyState compact icon={Plus} title="Campaign not found" description="It may have been deleted." />
        ) : (
          <>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h1 className="flex items-center gap-2 text-base font-semibold tracking-tight">
                  {campaign.name}
                  <Badge variant="outline" className="capitalize">{campaign.status}</Badge>
                </h1>
                {campaign.description && (
                  <p className="mt-1 text-[13px] text-muted-foreground">{campaign.description}</p>
                )}
              </div>
              <Select value={campaign.status} onValueChange={(v: string | null) => v && updateStatus(v)}>
                <SelectTrigger className="w-[160px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {['draft', 'active', 'paused', 'completed'].map((s) => (
                    <SelectItem key={s} value={s} className="capitalize">
                      {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {error && <p className="text-xs text-destructive">{error}</p>}
            {notice && <p className="text-xs text-muted-foreground">{notice}</p>}

            <div className="grid gap-3 lg:grid-cols-2">
              <Card className="p-4">
                <p className="text-sm font-semibold">Steps</p>
                <div className="mt-3 space-y-2">
                  {stepsQuery.isLoading ? (
                    <Skeleton className="h-10 w-full" />
                  ) : (stepsQuery.data ?? []).length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      No steps yet. Add steps via the campaign builder API (POST
                      /api/outreach/campaigns/{campaign.id}) — steps are created with channels and
                      delays.
                    </p>
                  ) : (
                    (stepsQuery.data ?? []).map((step) => (
                      <div key={step.id} className="flex items-center justify-between gap-2 rounded-md border border-border px-3 py-2">
                        <p className="min-w-0 truncate text-[13px]">
                          <span className="num text-muted-foreground">#{step.step_number}</span>{' '}
                          {step.subject || step.channel}
                        </p>
                        <span className="num shrink-0 text-[11px] text-muted-foreground">
                          {step.channel} · +{step.delay_days}d
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </Card>

              <Card className="p-4">
                <p className="text-sm font-semibold">Enrolled leads</p>
                <div className="mt-3 flex gap-2">
                  <Select value={enrollLeadId} onValueChange={(v: string | null) => setEnrollLeadId(v || '')}>
                    <SelectTrigger className="flex-1">
                      <SelectValue placeholder="Pick a lead…" />
                    </SelectTrigger>
                    <SelectContent>
                      {leads.map((l) => (
                        <SelectItem key={l.id} value={l.id}>
                          {l.full_name || l.company_name || l.email || l.id}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button size="sm" className="h-8" onClick={handleEnroll} disabled={enrolling || !enrollLeadId}>
                    {enrolling ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                    Enroll
                  </Button>
                </div>
                <div className="mt-3 space-y-2">
                  {enrolledQuery.isLoading ? (
                    <Skeleton className="h-10 w-full" />
                  ) : (enrolledQuery.data ?? []).length === 0 ? (
                    <p className="text-xs text-muted-foreground">No leads enrolled yet.</p>
                  ) : (
                    (enrolledQuery.data ?? []).map((cl) => (
                      <div key={`${cl.campaign_id}-${cl.lead_id}`} className="flex items-center justify-between gap-2 rounded-md border border-border px-3 py-2">
                        <p className="min-w-0 truncate text-[13px]">{leadNameById.get(cl.lead_id) ?? cl.lead_id}</p>
                        <Badge variant="outline">{cl.stopped_reason || cl.status}</Badge>
                      </div>
                    ))
                  )}
                </div>
              </Card>
            </div>
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
