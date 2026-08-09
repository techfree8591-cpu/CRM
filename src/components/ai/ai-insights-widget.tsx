'use client';

import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ListChecks,
  Loader2,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error-state';
import { EmptyState } from '@/components/ui/empty-state';
import { useAiInsights } from '@/hooks/use-ai-insights';
import { useAssistantStore } from '@/stores/assistant-store';
import { useQueryClient } from '@tanstack/react-query';
import type { AiListItem } from '@/lib/ai/types';

function severityVariant(severity: 'critical' | 'warning' | 'info'): 'destructive' | 'secondary' | 'outline' {
  if (severity === 'critical') return 'destructive';
  if (severity === 'warning') return 'secondary';
  return 'outline';
}

function PriorityRow({ item, index }: { item: AiListItem; index: number }) {
  return (
    <div className="flex items-start gap-3">
      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
        {index + 1}
      </span>
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{item.title}</p>
        <p className="text-xs text-muted-foreground">{item.reason}</p>
        {item.action && (
          <p className="mt-0.5 text-xs font-medium text-primary">→ {item.action}</p>
        )}
      </div>
    </div>
  );
}

export function AiInsightsWidget() {
  const { data, isLoading, isError, error, refetch } = useAiInsights();
  const { openAssistant } = useAssistantStore();
  const queryClient = useQueryClient();
  const [runningChecks, setRunningChecks] = useState(false);
  const [checkMessage, setCheckMessage] = useState<string | null>(null);

  const runAutomationChecks = async () => {
    setRunningChecks(true);
    setCheckMessage(null);
    try {
      const res = await fetch('/api/ai/automations', { method: 'POST' });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(body?.error ?? 'Could not run checks');
      }
      setCheckMessage(
        body.summary ?? 'Automation checks complete.'
      );
      // Keep dashboard data fresh after checks.
      void queryClient.invalidateQueries({ queryKey: ['ai-insights'] });
    } catch (err) {
      setCheckMessage(err instanceof Error ? err.message : 'Could not run checks.');
    } finally {
      setRunningChecks(false);
    }
  };

  return (
    <Card className="flex flex-col">
      <CardHeader className="flex flex-row items-start justify-between gap-2">
        <div>
          <CardTitle className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" />
            AI Insights
          </CardTitle>
          <CardDescription>Today&apos;s focus, computed from your data</CardDescription>
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => void runAutomationChecks()}
          disabled={runningChecks}
          className="gap-1.5"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${runningChecks ? 'animate-spin' : ''}`} />
          Run checks
        </Button>
      </CardHeader>
      <CardContent className="flex-1">
        {isLoading ? (
          <div className="space-y-4">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-4 w-1/2" />
          </div>
        ) : isError ? (
          <ErrorState
            title="Couldn't load insights"
            message={error?.message || 'Something went wrong.'}
            onRetry={() => refetch()}
            className="py-6"
          />
        ) : !data || (data.priorities.length === 0 && data.attentionCount === 0) ? (
          <EmptyState
            icon={ListChecks}
            title="Nothing demanding attention"
            description="Add tasks, deadlines, or invoices and your daily priorities will appear here."
            className="py-6"
          />
        ) : (
          <div className="space-y-4">
            {data.priorities.length > 0 && (
              <div>
                <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  <ListChecks className="h-3.5 w-3.5" />
                  Today&apos;s priorities
                </div>
                <div className="mt-2 space-y-2.5">
                  {data.priorities.map((item, i) => (
                    <PriorityRow key={item.id} item={item} index={i} />
                  ))}
                </div>
              </div>
            )}

            {data.attentionCount > 0 && (
              <>
                <Separator />
                <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Needs attention
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {data.overdueInvoices.length > 0 && (
                    <Badge variant="destructive">
                      {data.overdueInvoices.length} overdue invoice
                      {data.overdueInvoices.length === 1 ? '' : 's'}
                    </Badge>
                  )}
                  {data.overdueTasks.length > 0 && (
                    <Badge variant="secondary">
                      {data.overdueTasks.length} overdue task
                      {data.overdueTasks.length === 1 ? '' : 's'}
                    </Badge>
                  )}
                  {data.atRiskProjects.length > 0 && (
                    <Badge variant="outline">
                      {data.atRiskProjects.length} at-risk project
                      {data.atRiskProjects.length === 1 ? '' : 's'}
                    </Badge>
                  )}
                </div>
              </>
            )}

            {data.suggestedAction && (
              <>
                <Separator />
                <div className="flex items-start gap-2 rounded-lg bg-primary/5 px-3 py-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <div className="min-w-0">
                    <p className="text-xs font-medium uppercase tracking-wide text-primary">
                      Suggested action
                    </p>
                    <p className="text-sm">{data.suggestedAction}</p>
                  </div>
                </div>
              </>
            )}

            {checkMessage && (
              <p className="flex items-start gap-1.5 rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">
                {runningChecks ? (
                  <Loader2 className="mt-0.5 h-3 w-3 animate-spin" />
                ) : (
                  <CheckCircle2 className="mt-0.5 h-3 w-3 text-emerald-500" />
                )}
                {checkMessage}
              </p>
            )}

            <Button
              variant="outline"
              size="sm"
              className="w-full gap-1.5"
              onClick={() =>
                openAssistant({
                  contextLabel: 'Dashboard insights',
                  seedQuestion: 'What should I work on today?',
                })
              }
            >
              Ask the assistant
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
