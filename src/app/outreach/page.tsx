'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { CalendarClock, Megaphone } from 'lucide-react';
import { format } from 'date-fns';
import { DashboardLayout } from '@/components/layout/dashboard-layout';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Skeleton } from '@/components/ui/skeleton';
import { useOutreachLeads } from '@/hooks/use-outreach';
import { fetchMeetings, fetchRecentInteractions } from '@/queries/outreach';
import { formatCurrency } from '@/lib/format';
import { OutreachTabs } from '@/components/outreach/outreach-tabs';
import { useOutreachStore } from '@/stores/outreach-store';

const STAGES = [
  'new',
  'researched',
  'contacted',
  'replied',
  'positive_reply',
  'meeting_scheduled',
  'proposal',
  'client',
] as const;

const STAGE_LABELS: Record<(typeof STAGES)[number], string> = {
  new: 'New',
  researched: 'Researched',
  contacted: 'Contacted',
  replied: 'Replied',
  positive_reply: 'Positive',
  meeting_scheduled: 'Meeting',
  proposal: 'Proposal',
  client: 'Client',
};

function KpiCard({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Card className="p-4">
      <p className="truncate text-xs font-medium text-muted-foreground">{label}</p>
      <p className="num mt-1.5 text-[22px] font-semibold leading-none tracking-tight">{value}</p>
      {hint && <p className="mt-1.5 truncate text-xs text-muted-foreground">{hint}</p>}
    </Card>
  );
}

export default function OutreachOverviewPage() {
  const setImportOpen = useOutreachStore((s) => s.setImportOpen);
  const { data: leads = [], isLoading, error, refetch } = useOutreachLeads();
  const meetingsQuery = useQuery({ queryKey: ['outreach', 'meetings'], queryFn: fetchMeetings });
  const activityQuery = useQuery({
    queryKey: ['outreach', 'recent-interactions'],
    queryFn: () => fetchRecentInteractions(8),
  });

  const stats = useMemo(() => {
    const countAtLeast = (stageIdx: number) =>
      leads.filter((l) => {
        if (l.status === 'lost' || l.status === 'do_not_contact') return false;
        return STAGES.indexOf(l.status as (typeof STAGES)[number]) >= stageIdx;
      }).length;

    const replied = countAtLeast(STAGES.indexOf('replied'));
    const positive = countAtLeast(STAGES.indexOf('positive_reply'));
    const weightedPipeline = leads
      .filter((l) => l.status !== 'lost' && l.status !== 'do_not_contact' && l.status !== 'client')
      .reduce((sum, l) => sum + ((l.deal_value ?? 0) * (l.score ?? 0)) / 100, 0);

    return {
      total: leads.length,
      contacted: countAtLeast(STAGES.indexOf('contacted')),
      replied,
      positivePct: replied > 0 ? Math.round((positive / replied) * 100) : 0,
      meetingsBooked: leads.filter((l) => l.status === 'meeting_scheduled').length,
      converted: leads.filter((l) => l.status === 'client').length,
      weightedPipeline,
      funnel: STAGES.map((s, i) => ({ stage: s, label: STAGE_LABELS[s], count: countAtLeast(i) })),
    };
  }, [leads]);

  const upcoming = (meetingsQuery.data ?? [])
    .filter((m) => new Date(m.start_time) >= new Date())
    .slice(0, 5);
  const maxFunnel = Math.max(1, ...stats.funnel.map((f) => f.count));

  return (
    <DashboardLayout>
      <div className="space-y-4">
        <PageHeader
          title="Outreach overview"
          description="Pipeline health from first touch to converted client."
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" className="h-8 px-2.5 text-xs" onClick={() => setImportOpen(true)}>
                Import CSV
              </Button>
              <Button size="sm" className="h-8 px-2.5 text-xs" render={<Link href="/outreach/leads" />}>
                View leads
              </Button>
            </div>
          }
        />
        <OutreachTabs />

        {isLoading ? (
          <>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {Array.from({ length: 7 }).map((_, i) => (
                <Skeleton key={i} className="h-[86px] w-full" />
              ))}
            </div>
            <Skeleton className="h-[280px] w-full" />
          </>
        ) : error ? (
          <ErrorState
            title="Failed to load outreach overview"
            message={`${error.message} — if this mentions a missing table, apply supabase/migrations/0008_outreach_module.sql.`}
            onRetry={() => refetch()}
          />
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              <KpiCard label="Total leads" value={String(stats.total)} />
              <KpiCard label="Contacted" value={String(stats.contacted)} />
              <KpiCard label="Replied" value={String(stats.replied)} />
              <KpiCard label="Positive reply %" value={`${stats.positivePct}%`} hint="of replied leads" />
              <KpiCard label="Meetings booked" value={String(stats.meetingsBooked)} />
              <KpiCard label="Converted clients" value={String(stats.converted)} hint="status = client" />
              <KpiCard
                label="Weighted pipeline value"
                value={formatCurrency(Math.round(stats.weightedPipeline))}
                hint="Σ deal value × score%"
              />
            </div>

            <div className="grid gap-3 lg:grid-cols-3">
              <Card className="p-4 lg:col-span-2">
                <p className="text-sm font-semibold">Conversion pipeline</p>
                <div className="mt-3 space-y-2">
                  {stats.funnel.map((f) => (
                    <div key={f.stage} className="flex items-center gap-3">
                      <span className="w-20 shrink-0 text-xs text-muted-foreground">{f.label}</span>
                      <div className="h-5 min-w-0 flex-1 overflow-hidden rounded bg-surface-2">
                        <div
                          className="h-full rounded bg-primary/80 transition-[width] duration-200 ease-out"
                          style={{ width: `${Math.max(2, (f.count / maxFunnel) * 100)}%` }}
                        />
                      </div>
                      <span className="num w-10 shrink-0 text-right text-[13px]">{f.count}</span>
                    </div>
                  ))}
                </div>
                {leads.length === 0 && (
                  <p className="mt-3 text-xs text-muted-foreground">
                    Import leads or add one manually to start the funnel.
                  </p>
                )}
              </Card>

              <Card className="p-4">
                <p className="text-sm font-semibold">Upcoming meetings</p>
                <div className="mt-3 space-y-2">
                  {upcoming.length === 0 ? (
                    <p className="text-xs text-muted-foreground">No upcoming outreach meetings.</p>
                  ) : (
                    upcoming.map((m) => (
                      <div key={m.id} className="flex items-center gap-2">
                        <CalendarClock className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                        <p className="min-w-0 flex-1 truncate text-[13px]">{m.title}</p>
                        <span className="num shrink-0 text-[11px] text-muted-foreground">
                          {format(new Date(m.start_time), 'MMM d')}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </Card>
            </div>

            <Card className="p-4">
              <p className="text-sm font-semibold">Recent outreach activity</p>
              <div className="mt-3 space-y-2">
                {(activityQuery.data ?? []).length === 0 ? (
                  <EmptyState
                    compact
                    icon={Megaphone}
                    title="No outreach activity yet"
                    description="Interactions, sends, and replies will appear here."
                  />
                ) : (
                  (activityQuery.data ?? []).map((i) => (
                    <div key={i.id} className="flex items-baseline justify-between gap-3">
                      <p className="min-w-0 truncate text-[13px]">
                        <span className="capitalize">{i.type.replaceAll('_', ' ')}</span>
                        {i.subject && <span className="text-muted-foreground"> — {i.subject}</span>}
                      </p>
                      <span className="num shrink-0 text-[11px] text-muted-foreground">
                        {format(new Date(i.occurred_at), 'MMM d')}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </Card>
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
