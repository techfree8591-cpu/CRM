'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BarChart3, Download } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DashboardLayout } from '@/components/layout/dashboard-layout';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useOutreachCampaigns, useOutreachLeads } from '@/hooks/use-outreach';
import { OutreachTabs } from '@/components/outreach/outreach-tabs';
import type { AnalyticsResponse } from '@/lib/outreach/analytics/types';

const CHART_FILL = 'var(--primary, #818cf8)';

function ChartCard({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <Card className="p-4">
      <p className="text-sm font-semibold">{title}</p>
      <div className="mt-3 h-[240px] w-full">{children}</div>
    </Card>
  );
}

function SimpleBars({ data, xKey, yKey }: { data: Array<Record<string, unknown>>; xKey: string; yKey: string }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 4, right: 8, bottom: 0, left: -12 }}>
        <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
        <XAxis dataKey={xKey} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
        <YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} allowDecimals={false} />
        <Tooltip cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
        <Bar dataKey={yKey} fill={CHART_FILL} radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export default function OutreachAnalyticsPage() {
  const [range, setRange] = useState('30');
  const [campaignId, setCampaignId] = useState('all');
  const [source, setSource] = useState('all');

  const { data: campaigns = [] } = useOutreachCampaigns();
  const { data: leads = [] } = useOutreachLeads();

  const sources = useMemo(
    () => Array.from(new Set(leads.map((l) => l.source).filter(Boolean))) as string[],
    [leads]
  );

  const queryString = useMemo(() => {
    const params = new URLSearchParams({ dateRange: range });
    if (campaignId !== 'all') params.set('campaignId', campaignId);
    if (source !== 'all') params.set('leadSource', source);
    return params.toString();
  }, [range, campaignId, source]);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['outreach', 'analytics', queryString],
    queryFn: async () => {
      const res = await fetch(`/api/outreach/analytics?${queryString}`);
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Failed to load analytics');
      return json as AnalyticsResponse;
    },
  });

  const emailFunnel = useMemo(() => {
    const rows = data?.campaigns ?? [];
    const sum = (k: 'sent' | 'delivered' | 'opened' | 'replies') =>
      rows.reduce((s, c) => s + (c[k] ?? 0), 0);
    return [
      { stage: 'Sent', count: sum('sent') },
      { stage: 'Delivered', count: sum('delivered') },
      { stage: 'Opened', count: sum('opened') },
      { stage: 'Replied', count: sum('replies') },
    ];
  }, [data]);

  const replyBars = useMemo(() => {
    if (!data) return [];
    const r = data.replies;
    return [
      { label: 'Positive', count: r.positive },
      { label: 'Questions', count: r.questions },
      { label: 'Objections', count: r.objections },
      { label: 'Negative', count: r.negative },
      { label: 'Neutral', count: r.neutral },
      { label: 'OOO', count: r.outOfOffice },
      { label: 'Meeting req.', count: r.meetingRequests },
      { label: 'Wrong person', count: r.wrongPerson },
      { label: 'Referral', count: r.referral },
      { label: 'Unsubscribe', count: r.unsubscribe },
      { label: 'Unknown', count: r.unknown },
    ].filter((b) => b.count > 0);
  }, [data]);

  const temperatureBars = useMemo(
    () =>
      ['hot', 'warm', 'cold'].map((t) => ({
        label: t,
        count: leads.filter((l) => l.temperature === t).length,
      })),
    [leads]
  );

  const exportHref = `/api/outreach/analytics/export?type=campaigns`;

  return (
    <DashboardLayout>
      <div className="space-y-4">
        <PageHeader
          title="Outreach analytics"
          description="Funnel, pipeline, and reply intelligence across campaigns."
          actions={
            <Button
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 px-2.5 text-xs"
              render={<a href={exportHref} />}
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </Button>
          }
        />
        <OutreachTabs />

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Select value={range} onValueChange={(v: string | null) => setRange(v || '30')}>
            <SelectTrigger className="w-full sm:w-[160px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="7">Last 7 days</SelectItem>
              <SelectItem value="30">Last 30 days</SelectItem>
              <SelectItem value="90">Last 90 days</SelectItem>
              <SelectItem value="all">All time</SelectItem>
            </SelectContent>
          </Select>
          <Select value={campaignId} onValueChange={(v: string | null) => setCampaignId(v || 'all')}>
            <SelectTrigger className="w-full sm:w-[200px]">
              <SelectValue placeholder="All campaigns" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All campaigns</SelectItem>
              {campaigns.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={source} onValueChange={(v: string | null) => setSource(v || 'all')}>
            <SelectTrigger className="w-full sm:w-[170px]">
              <SelectValue placeholder="All sources" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All sources</SelectItem>
              {sources.map((s) => (
                <SelectItem key={s} value={s}>
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {data?.periodLabel && (
            <span className="text-xs text-muted-foreground">{data.periodLabel}</span>
          )}
        </div>

        {isLoading ? (
          <>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-[86px] w-full" />
              ))}
            </div>
            <div className="grid gap-3 lg:grid-cols-2">
              <Skeleton className="h-[300px] w-full" />
              <Skeleton className="h-[300px] w-full" />
            </div>
          </>
        ) : error ? (
          <ErrorState
            title="Failed to load outreach analytics"
            message={`${error instanceof Error ? error.message : 'Something went wrong'} — if this mentions a missing table, apply supabase/migrations/0008_outreach_module.sql.`}
            onRetry={() => refetch()}
          />
        ) : !data || leads.length === 0 ? (
          <EmptyState
            compact
            icon={BarChart3}
            title="No outreach data yet"
            description="Import leads and run a campaign — funnel analytics will appear here."
          />
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {(data.kpis ?? []).slice(0, 8).map((kpi, i) => (
                <Card key={`${kpi.label}-${i}`} className="p-4">
                  <p className="truncate text-xs font-medium text-muted-foreground">{kpi.label}</p>
                  <p className="num mt-1.5 text-[22px] font-semibold leading-none tracking-tight">
                    {kpi.value}
                  </p>
                  {kpi.changeLabel && (
                    <p className="mt-1.5 truncate text-xs text-muted-foreground">{kpi.changeLabel}</p>
                  )}
                </Card>
              ))}
            </div>

            <div className="grid gap-3 lg:grid-cols-2">
              <ChartCard title="Email funnel (sent → replied)">
                <SimpleBars data={emailFunnel} xKey="stage" yKey="count" />
              </ChartCard>
              <ChartCard title="Pipeline stage breakdown">
                <SimpleBars
                  data={(data.pipeline ?? []).map((p) => ({ label: p.label, count: p.count }))}
                  xKey="label"
                  yKey="count"
                />
              </ChartCard>
              <ChartCard title="Reply classifications">
                {replyBars.length > 0 ? (
                  <SimpleBars data={replyBars} xKey="label" yKey="count" />
                ) : (
                  <p className="text-xs text-muted-foreground">No classified replies in this range.</p>
                )}
              </ChartCard>
              <ChartCard title="Leads by temperature">
                <SimpleBars data={temperatureBars} xKey="label" yKey="count" />
              </ChartCard>
              <ChartCard title="Leads by source">
                <SimpleBars
                  data={(data.leadSources ?? []).map((s) => ({ label: s.label, count: s.leads }))}
                  xKey="label"
                  yKey="count"
                />
              </ChartCard>
              <ChartCard title="Monthly leads & replies">
                <SimpleBars
                  data={(data.monthly ?? []).map((m) => ({ label: m.label, leads: m.leads, replies: m.replies }))}
                  xKey="label"
                  yKey="leads"
                />
              </ChartCard>
            </div>
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
