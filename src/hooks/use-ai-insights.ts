'use client';

import { useQuery } from '@tanstack/react-query';
import { useTasks } from '@/hooks/use-tasks';
import { useProjects } from '@/hooks/use-projects';
import { useFinanceSummary } from '@/hooks/use-finance';
import { useCalendarEvents } from '@/hooks/use-calendar';
import { useAuth } from '@/components/providers/auth-provider';
import { computeDailyPriorities } from '@/lib/ai/priorities';
import { detectAtRiskProjects, detectOverdueInvoices, detectOverdueTasks } from '@/lib/ai/automations';
import { dateKeyInTimeZone, startOfDayInTimeZone } from '@/lib/timezone';
import type { AiListItem } from '@/lib/ai/types';

export interface AiInsightsData {
  priorities: AiListItem[];
  overdueInvoices: AiListItem[];
  overdueTasks: AiListItem[];
  atRiskProjects: AiListItem[];
  suggestedAction: string | null;
  attentionCount: number;
}

export interface UseAiInsightsResult {
  data: AiInsightsData | undefined;
  isLoading: boolean;
  isError: boolean;
  error: Error | null;
  refetch: () => void;
}

export function useAiInsights(): UseAiInsightsResult {
  const { profile } = useAuth();
  const timezone = profile?.timezone ?? 'UTC';
  const currency = profile?.currency ?? 'USD';

  const tasksQuery = useTasks();
  const projectsQuery = useProjects();
  const financeQuery = useFinanceSummary();

  const now = new Date();
  const todayKey = dateKeyInTimeZone(now, timezone);
  const dayStart = startOfDayInTimeZone(now, timezone);
  const rangeStart = dayStart.toISOString();
  const rangeEnd = new Date(dayStart.getTime() + 86_400_000).toISOString();
  const eventsQuery = useCalendarEvents(rangeStart, rangeEnd);

  const insightsQuery = useQuery({
    queryKey: ['ai-insights', todayKey, currency],
    enabled: !tasksQuery.isLoading && !projectsQuery.isLoading && !financeQuery.isLoading,
    queryFn: () => {
      const tasks =
        tasksQuery.data?.map((t) => ({
          id: t.id,
          title: t.title,
          status: t.status,
          priority: t.priority,
          due_date: t.due_date,
          project_name: t.project?.name ?? null,
        })) ?? [];

      const projects =
        projectsQuery.data?.map((p) => ({
          id: p.id,
          name: p.name,
          status: p.status,
          priority: p.priority,
          deadline: p.deadline,
          progress: p.progress,
        })) ?? [];

      // Overdue invoices are surfaced from the finance summary (count + total)
      // since the dashboard already loads it — no extra invoice fetch needed.
      const invoices =
        financeQuery.data && financeQuery.data.overdueCount > 0
          ? [
              {
                id: 'overdue-total',
                invoice_number: 'Overdue invoices',
                status: 'overdue' as const,
                due_date: todayKey,
                total: financeQuery.data.overdueTotal,
                client_name: null,
              },
            ]
          : [];

      const priorityInput = {
        today_key: todayKey,
        tasks,
        projects,
        invoices,
        events:
          eventsQuery.data?.map((e) => ({
            id: e.id,
            title: e.title,
            event_type: e.event_type,
            start_time: e.start_time,
          })) ?? [],
      };

      const automationInput = {
        today_key: todayKey,
        tasks,
        projects,
        invoices,
      };

      const overdueInvoices =
        financeQuery.data && financeQuery.data.overdueCount > 0
          ? detectOverdueInvoices(automationInput)
          : [];

      const overdueTasks = detectOverdueTasks(automationInput);
      const atRiskProjects = detectAtRiskProjects(automationInput);
      const priorities = computeDailyPriorities(priorityInput, 4);

      return {
        priorities,
        overdueInvoices,
        overdueTasks,
        atRiskProjects,
        suggestedAction: priorities.find((p) => p.action)?.action ?? null,
        attentionCount: overdueInvoices.length + overdueTasks.length + atRiskProjects.length,
      };
    },
    staleTime: 30 * 1000,
  });

  return {
    data: insightsQuery.data,
    isLoading: insightsQuery.isPending,
    isError: insightsQuery.isError,
    error: insightsQuery.error ?? null,
    refetch: () => void insightsQuery.refetch(),
  };
}
