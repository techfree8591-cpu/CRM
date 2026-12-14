'use client';

import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { Inbox } from 'lucide-react';
import { DashboardLayout } from '@/components/layout/dashboard-layout';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Skeleton } from '@/components/ui/skeleton';
import { fetchIncomingMessages } from '@/queries/outreach';
import { OutreachTabs } from '@/components/outreach/outreach-tabs';

export default function OutreachInboxPage() {
  const { data: messages = [], isLoading, error, refetch } = useQuery({
    queryKey: ['outreach', 'inbox'],
    queryFn: fetchIncomingMessages,
  });

  return (
    <DashboardLayout>
      <div className="space-y-4">
        <PageHeader
          title="Inbox"
          description="Replies classified by AI — positive signals surface here first."
        />
        <OutreachTabs />

        {isLoading ? (
          <div className="space-y-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-16 w-full" />
            ))}
          </div>
        ) : error ? (
          <ErrorState
            title="Failed to load inbox"
            message={`${error.message} — if this mentions a missing table, apply supabase/migrations/0008_outreach_module.sql.`}
            onRetry={() => refetch()}
          />
        ) : messages.length === 0 ? (
          <EmptyState
            compact
            icon={Inbox}
            title="No replies yet"
            description="Inbound email replies (via Resend webhooks) will appear here classified positive, question, objection, and more."
          />
        ) : (
          <div className="space-y-2">
            {messages.map((m) => (
              <Card key={m.id} className="p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="min-w-0 flex-1 truncate text-sm font-medium">{m.subject || '(no subject)'}</p>
                  <Badge variant="secondary" className="capitalize">{m.classification}</Badge>
                  {m.sentiment === 'positive' && <Badge>Positive</Badge>}
                  {m.requires_human_review && <Badge variant="outline">Needs review</Badge>}
                </div>
                <p className="num mt-1 text-[11px] text-muted-foreground">
                  {m.from_email} · {format(new Date(m.created_at), 'MMM d, yyyy')}
                </p>
                {m.ai_summary && <p className="mt-2 text-[13px]">{m.ai_summary}</p>}
              </Card>
            ))}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
