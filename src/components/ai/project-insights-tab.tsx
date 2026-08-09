'use client';

import {
  AlertTriangle,
  CalendarClock,
  Clock,
  DollarSign,
  Gauge,
  Lightbulb,
  ListTodo,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useProjectDetail, useProjectInvoices, useProjectTimeEntries } from '@/hooks/use-project-detail';
import { useTasks } from '@/hooks/use-tasks';
import { useExpensesList } from '@/hooks/use-finance';
import { useAuth } from '@/components/providers/auth-provider';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { computeProjectInsight } from '@/lib/ai/project-insights';
import { dateKeyInTimeZone } from '@/lib/timezone';
import { formatCurrency, formatHours } from '@/lib/format';
import { useAssistantStore } from '@/stores/assistant-store';

interface ProjectInsightsTabProps {
  projectId: string;
}

function riskBadge(risk: string) {
  switch (risk) {
    case 'high':
      return <Badge variant="destructive">At risk</Badge>;
    case 'medium':
      return <Badge variant="secondary">Watch</Badge>;
    case 'low':
      return <Badge variant="outline">On track</Badge>;
    default:
      return <Badge variant="outline">No deadline</Badge>;
  }
}

export function ProjectInsightsTab({ projectId }: ProjectInsightsTabProps) {
  const { profile } = useAuth();
  const currency = profile?.currency || 'USD';
  const timezone = profile?.timezone || 'UTC';
  const { data: detail, isLoading: detailLoading, isError: detailError, refetch: refetchDetail } =
    useProjectDetail(projectId);
  const { data: invoices, isLoading: invoicesLoading } = useProjectInvoices(projectId);
  const { data: timeEntries, isLoading: timeLoading } = useProjectTimeEntries(projectId);
  const { data: allTasks, isLoading: tasksLoading } = useTasks();
  const { data: expenses, isLoading: expensesLoading } = useExpensesList({ project_id: projectId });
  const { openAssistant } = useAssistantStore();

  const isLoading = detailLoading || invoicesLoading || timeLoading || tasksLoading || expensesLoading;
  const isError = detailError;

  if (isLoading) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-14 w-full" />
        ))}
      </div>
    );
  }

  if (isError || !detail) {
    return (
      <ErrorState
        title="Couldn't load project insights"
        message="Something went wrong while loading this project's data."
        onRetry={() => refetchDetail()}
        className="py-8"
      />
    );
  }

  const projectTasks = (allTasks ?? []).filter((t) => t.project_id === projectId);

  const insight = computeProjectInsight({
    project: {
      id: detail.id,
      status: detail.status,
      progress: detail.progress,
      deadline: detail.deadline,
    },
    tasks: projectTasks.map((t) => ({
      id: t.id,
      title: t.title,
      status: t.status,
      due_date: t.due_date,
    })),
    time_entries: (timeEntries ?? []).map((e) => ({ duration_minutes: e.duration_minutes ?? 0 })),
    invoices: (invoices ?? []).map((i) => ({
      status: i.status,
      total: i.total,
      paid_at: i.paid_at,
    })),
    expenses: (expenses ?? []).map((e) => ({ amount: e.amount })),
    today_key: dateKeyInTimeZone(new Date(), timezone),
  });

  const stat = (
    icon: React.ReactNode,
    label: string,
    value: string,
    sub?: React.ReactNode
  ) => (
    <div className="rounded-lg border p-3">
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
        {icon}
        {label}
      </div>
      <p className="mt-1 text-lg font-semibold tabular-nums">{value}</p>
      {sub}
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
          <Sparkles className="h-3.5 w-3.5" />
          AI Insights
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() =>
            openAssistant({
              contextLabel: `Project: ${detail.name}`,
              seedQuestion: `How profitable is ${detail.name}?`,
            })
          }
        >
          Ask the assistant
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {stat(
          <Gauge className="h-3.5 w-3.5" />,
          'Progress',
          `${insight.progress}%`,
          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-primary transition-all"
              style={{ width: `${insight.progress}%` }}
            />
          </div>
        )}
        {stat(
          <ListTodo className="h-3.5 w-3.5" />,
          'Remaining tasks',
          String(insight.remaining_tasks_count),
          insight.overdue_tasks_count > 0 ? (
            <p className="mt-0.5 flex items-center gap-1 text-xs text-destructive">
              <AlertTriangle className="h-3 w-3" />
              {insight.overdue_tasks_count} overdue
            </p>
          ) : null
        )}
        {stat(
          <Clock className="h-3.5 w-3.5" />,
          'Tracked time',
          formatHours(insight.tracked_hours * 60)
        )}
        {stat(
          <CalendarClock className="h-3.5 w-3.5" />,
          'Deadline',
          insight.deadline ?? '—',
          insight.deadline ? riskBadge(insight.deadline_risk) : null
        )}
        {stat(
          <DollarSign className="h-3.5 w-3.5" />,
          'Revenue',
          formatCurrency(insight.revenue, currency)
        )}
        {stat(
          insight.profit !== null && insight.profit >= 0 ? (
            <TrendingUp className="h-3.5 w-3.5 text-emerald-500" />
          ) : (
            <TrendingDown className="h-3.5 w-3.5 text-destructive" />
          ),
          'Profit',
          insight.profit !== null ? formatCurrency(insight.profit, currency) : '—',
          insight.has_financial_data ? (
            <p className="mt-0.5 text-xs text-muted-foreground">
              Expenses: {formatCurrency(insight.expenses, currency)}
            </p>
          ) : (
            <p className="mt-0.5 text-xs text-muted-foreground">No financial data yet</p>
          )
        )}
      </div>

      <div className="rounded-lg border bg-card p-4">
        <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
          <Lightbulb className="h-3.5 w-3.5" />
          What the data says
        </div>
        <ul className="mt-2 space-y-1.5">
          {insight.insights.map((line, i) => (
            <li key={i} className="flex items-start gap-2 text-sm">
              <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-primary/60" />
              {line}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-[11px] text-muted-foreground">
          Facts are computed from your project data. No predictions are fabricated.
        </p>
      </div>
    </div>
  );
}
