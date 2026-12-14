'use client';

import { use, useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowLeft, ArrowUp, Loader2, Plus, Trash2 } from 'lucide-react';
import { DashboardLayout } from '@/components/layout/dashboard-layout';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { useOutreachLeads } from '@/hooks/use-outreach';
import { createClient } from '@/lib/supabase/client';
import {
  fetchCampaign,
  fetchCampaignSteps,
  fetchCampaignLeads,
} from '@/queries/outreach';
import { OutreachTabs } from '@/components/outreach/outreach-tabs';
import type { CampaignStep } from '@/types/outreach';

interface StepDraft {
  key: string;
  channel: string;
  delay_days: number;
  subject: string;
  body: string;
}

const toDrafts = (steps: CampaignStep[]): StepDraft[] =>
  steps.map((s) => ({
    key: s.id,
    channel: s.channel,
    delay_days: s.delay_days,
    subject: s.subject || '',
    body: s.body || '',
  }));

export default function CampaignDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const queryClient = useQueryClient();
  const { data: leads = [] } = useOutreachLeads();
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [enrollOpen, setEnrollOpen] = useState(false);
  const [enrollSelected, setEnrollSelected] = useState<Set<string>>(new Set());
  const [stepDrafts, setStepDrafts] = useState<StepDraft[] | null>(null);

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
  const messagesQuery = useQuery({
    queryKey: ['outreach', 'campaign-messages', id],
    queryFn: async () => {
      const supabase = createClient();
      const { data, error: err } = await supabase
        .from('outreach_messages')
        .select('status')
        .eq('campaign_id', id);
      if (err) throw new Error(err.message);
      return data ?? [];
    },
  });

  const campaign = campaignQuery.data;
  const leadNameById = new Map(
    leads.map((l) => [l.id, l.full_name || l.company_name || l.email || l.id])
  );
  const drafts = stepDrafts ?? toDrafts(stepsQuery.data ?? []);

  const messageStats = useMemo(() => {
    const msgs = messagesQuery.data ?? [];
    const count = (s: string) => msgs.filter((m) => m.status === s).length;
    return {
      sent: count('sent') + count('delivered') + count('opened'),
      delivered: count('delivered') + count('opened'),
      opened: count('opened'),
      replied: count('replied'),
    };
  }, [messagesQuery.data]);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['outreach', 'campaign', id] });
    queryClient.invalidateQueries({ queryKey: ['outreach', 'campaign-steps', id] });
    queryClient.invalidateQueries({ queryKey: ['outreach', 'campaign-leads', id] });
    queryClient.invalidateQueries({ queryKey: ['outreach', 'campaigns'] });
  };

  const updateStatus = async (status: string) => {
    setError(null);
    const supabase = createClient();
    const { error: updateError } = await supabase
      .from('campaigns')
      .update({ status })
      .eq('id', id);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    invalidate();
  };

  const updateDraft = (key: string, patch: Partial<StepDraft>) =>
    setStepDrafts(drafts.map((d) => (d.key === key ? { ...d, ...patch } : d)));

  const addStep = () =>
    setStepDrafts([
      ...drafts,
      {
        key: `new-${Date.now()}`,
        channel: 'email',
        delay_days: drafts.length === 0 ? 0 : (drafts[drafts.length - 1].delay_days + 3),
        subject: '',
        body: '',
      },
    ]);

  const removeStep = (key: string) => setStepDrafts(drafts.filter((d) => d.key !== key));

  const moveStep = (index: number, dir: -1 | 1) => {
    const next = [...drafts];
    const target = index + dir;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    setStepDrafts(next);
  };

  const saveSteps = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/outreach/campaigns/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          steps: drafts.map((d, i) => ({
            step_number: i + 1,
            channel: d.channel,
            delay_days: d.delay_days,
            subject: d.subject || null,
            body: d.body || null,
          })),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to save steps');
      setNotice('Sequence saved.');
      setStepDrafts(null);
      invalidate();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save steps');
    } finally {
      setBusy(false);
    }
  };

  const handleEnroll = async () => {
    if (enrollSelected.size === 0) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/outreach/campaigns/${id}/enroll`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ leadIds: [...enrollSelected] }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Enrollment failed');
      setNotice(
        data.blocked?.length
          ? `Enrolled ${data.enrolled ?? 0}. Blocked: ${data.blocked.map((b: { reason: string }) => b.reason).join(', ')}`
          : `Enrolled ${data.enrolled ?? enrollSelected.size} lead(s).`
      );
      setEnrollOpen(false);
      setEnrollSelected(new Set());
      invalidate();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Enrollment failed');
    } finally {
      setBusy(false);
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

            <div className="grid gap-3 sm:grid-cols-4">
              {[
                { label: 'Sent', value: messageStats.sent },
                { label: 'Delivered', value: messageStats.delivered },
                { label: 'Opened', value: messageStats.opened },
                { label: 'Replied', value: messageStats.replied },
              ].map((kpi) => (
                <Card key={kpi.label} className="p-4">
                  <p className="truncate text-xs font-medium text-muted-foreground">{kpi.label}</p>
                  <p className="num mt-1.5 text-[22px] font-semibold leading-none">{kpi.value}</p>
                </Card>
              ))}
            </div>

            {error && <p className="text-xs text-destructive">{error}</p>}
            {notice && <p className="text-xs text-muted-foreground">{notice}</p>}

            <Tabs defaultValue="sequence" className="min-h-0 gap-0">
              <TabsList variant="line" className="h-10 w-full justify-start gap-4 rounded-none bg-transparent p-0">
                <TabsTrigger value="sequence">Sequence</TabsTrigger>
                <TabsTrigger value="leads">Leads ({(enrolledQuery.data ?? []).length})</TabsTrigger>
              </TabsList>

              <TabsContent value="sequence" className="space-y-3 pt-4">
                {stepsQuery.isLoading ? (
                  <Skeleton className="h-24 w-full" />
                ) : drafts.length === 0 ? (
                  <EmptyState
                    compact
                    icon={Plus}
                    title="No steps yet"
                    description="Add the first email or LinkedIn step, then save the sequence."
                    action={{ label: 'Add step', onClick: addStep }}
                  />
                ) : (
                  drafts.map((step, i) => (
                    <Card key={step.key} className="space-y-3 p-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="num text-xs font-semibold text-muted-foreground">
                          Step {i + 1}
                        </span>
                        <Select
                          value={step.channel}
                          onValueChange={(v: string | null) => updateDraft(step.key, { channel: v || 'email' })}
                        >
                          <SelectTrigger className="h-8 w-[140px] text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="email">Email</SelectItem>
                            <SelectItem value="linkedin">LinkedIn</SelectItem>
                            <SelectItem value="phone">Phone</SelectItem>
                          </SelectContent>
                        </Select>
                        <div className="flex items-center gap-1.5">
                          <Label htmlFor={`delay-${step.key}`} className="text-xs">
                            Delay (days)
                          </Label>
                          <Input
                            id={`delay-${step.key}`}
                            type="number"
                            min={0}
                            className="h-8 w-[70px]"
                            value={step.delay_days}
                            onChange={(e) => updateDraft(step.key, { delay_days: Number(e.target.value) || 0 })}
                          />
                        </div>
                        <div className="ml-auto flex gap-1">
                          <Button variant="ghost" size="icon-xs" title="Move up" onClick={() => moveStep(i, -1)} disabled={i === 0}>
                            <ArrowUp className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            title="Move down"
                            onClick={() => moveStep(i, 1)}
                            disabled={i === drafts.length - 1}
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            title="Delete step"
                            className="text-destructive hover:text-destructive"
                            onClick={() => removeStep(step.key)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor={`subject-${step.key}`}>Subject / opening line</Label>
                        <Input
                          id={`subject-${step.key}`}
                          value={step.subject}
                          onChange={(e) => updateDraft(step.key, { subject: e.target.value })}
                          placeholder="Step subject or LinkedIn opening…"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor={`body-${step.key}`}>Template body</Label>
                        <Textarea
                          id={`body-${step.key}`}
                          rows={3}
                          value={step.body}
                          onChange={(e) => updateDraft(step.key, { body: e.target.value })}
                          placeholder="Use {{first_name}} and {{company}} variables where supported."
                        />
                      </div>
                    </Card>
                  ))
                )}
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" className="h-8" onClick={addStep}>
                    <Plus className="mr-1.5 h-3.5 w-3.5" />
                    Add step
                  </Button>
                  <Button size="sm" className="h-8" onClick={saveSteps} disabled={busy || drafts.length === 0}>
                    {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Save sequence
                  </Button>
                </div>
              </TabsContent>

              <TabsContent value="leads" className="space-y-3 pt-4">
                <div className="flex justify-end">
                  <Button size="sm" className="h-8 gap-1.5 px-2.5 text-xs" onClick={() => setEnrollOpen(true)}>
                    <Plus className="h-3.5 w-3.5" />
                    Enroll leads
                  </Button>
                </div>
                {enrolledQuery.isLoading ? (
                  <Skeleton className="h-24 w-full" />
                ) : (enrolledQuery.data ?? []).length === 0 ? (
                  <EmptyState compact icon={Plus} title="No leads enrolled" description="Enroll leads to start this sequence." />
                ) : (
                  <div className="space-y-2">
                    {(enrolledQuery.data ?? []).map((cl) => (
                      <div
                        key={`${cl.campaign_id}-${cl.lead_id}`}
                        className="flex items-center justify-between gap-2 rounded-md border border-border px-3 py-2"
                      >
                        <p className="min-w-0 truncate text-[13px]">
                          {leadNameById.get(cl.lead_id) ?? cl.lead_id}
                        </p>
                        <Badge variant="outline">
                          <span className="num">Step {cl.current_step}</span> · {cl.stopped_reason || cl.status}
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}
              </TabsContent>
            </Tabs>
          </>
        )}
      </div>

      <Dialog open={enrollOpen} onOpenChange={setEnrollOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle>Enroll leads</DialogTitle>
            <DialogDescription>
              Eligibility checks (suppression, contactability, duplicates) run server-side.
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-[50vh] space-y-1 overflow-y-auto">
            {leads.map((l) => (
              <label key={l.id} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-[13px] hover:bg-surface-2">
                <input
                  type="checkbox"
                  checked={enrollSelected.has(l.id)}
                  onChange={(e) =>
                    setEnrollSelected((prev) => {
                      const next = new Set(prev);
                      if (e.target.checked) next.add(l.id);
                      else next.delete(l.id);
                      return next;
                    })
                  }
                  className="h-4 w-4 rounded border-input accent-primary"
                />
                <span className="min-w-0 flex-1 truncate">
                  {l.full_name || l.company_name || l.email || l.id}
                </span>
                <span className="num shrink-0 text-[11px] text-muted-foreground">{l.status}</span>
              </label>
            ))}
            {leads.length === 0 && <p className="text-xs text-muted-foreground">No leads available.</p>}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEnrollOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleEnroll} disabled={busy || enrollSelected.size === 0}>
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Enroll {enrollSelected.size > 0 ? enrollSelected.size : ''}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
