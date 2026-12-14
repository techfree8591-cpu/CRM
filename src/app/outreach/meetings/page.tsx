'use client';

import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { CalendarClock } from 'lucide-react';
import { DashboardLayout } from '@/components/layout/dashboard-layout';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Skeleton } from '@/components/ui/skeleton';
import { fetchMeetings } from '@/queries/outreach';
import { OutreachTabs } from '@/components/outreach/outreach-tabs';

export default function OutreachMeetingsPage() {
  const { data: meetings = [], isLoading, error, refetch } = useQuery({
    queryKey: ['outreach', 'meetings'],
    queryFn: fetchMeetings,
  });

  return (
    <DashboardLayout>
      <div className="space-y-4">
        <PageHeader
          title="Meetings"
          description="Calls booked from outreach replies and your booking link."
        />
        <OutreachTabs />

        {isLoading ? (
          <div className="space-y-2">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-14 w-full" />
            ))}
          </div>
        ) : error ? (
          <ErrorState
            title="Failed to load meetings"
            message={`${error.message} — if this mentions a missing table, apply supabase/migrations/0008_outreach_module.sql.`}
            onRetry={() => refetch()}
          />
        ) : meetings.length === 0 ? (
          <EmptyState
            compact
            icon={CalendarClock}
            title="No meetings yet"
            description="Meetings booked via your booking link or Google Calendar sync will appear here."
          />
        ) : (
          <div className="space-y-2">
            {meetings.map((m) => (
              <Card key={m.id} className="flex items-center gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{m.title}</p>
                  <p className="num text-[11px] text-muted-foreground">
                    {format(new Date(m.start_time), 'MMM d, yyyy · h:mm a')} —{' '}
                    {format(new Date(m.end_time), 'h:mm a')} {m.timezone}
                  </p>
                </div>
                <Badge variant="outline" className="capitalize">{m.status}</Badge>
              </Card>
            ))}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
