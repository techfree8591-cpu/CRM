'use client';

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { resolveAnalyticsRange } from '@/lib/analytics-date-range';
import { buildAnalyticsData, type AnalyticsData } from '@/lib/analytics-aggregate';
import {
  fetchAnalyticsInvoices,
  fetchAnalyticsExpenses,
  fetchAnalyticsTimeEntries,
  fetchAnalyticsTasks,
  fetchAnalyticsProjects,
  fetchAnalyticsOutstanding,
} from '@/queries/analytics';
import { useAnalyticsStore } from '@/stores/analytics-store';
import { useAuth } from '@/components/providers/auth-provider';

// Cache keys — range-dependent queries are keyed by the resolved
// window so switching date presets refetches exactly once.
export const analyticsKeys = {
  all: ['analytics'] as const,
  range: (windowKey: string) => ['analytics', 'range', windowKey] as const,
  tasks: ['analytics', 'tasks'] as const,
  projects: ['analytics', 'projects'] as const,
  outstanding: ['analytics', 'outstanding'] as const,
};

export interface UseAnalyticsResult {
  data: AnalyticsData | undefined;
  rangeLabel: string | null;
  currency: string;
  timeZone: string;
  isLoading: boolean;
  isError: boolean;
  error: Error | null;
  refetchAll: () => void;
}

export function useAnalytics(): UseAnalyticsResult {
  const { profile } = useAuth();
  const currency = profile?.currency || 'USD';
  const timeZone = profile?.timezone || 'UTC';

  const preset = useAnalyticsStore((s) => s.preset);
  const customStart = useAnalyticsStore((s) => s.customStart);
  const customEnd = useAnalyticsStore((s) => s.customEnd);

  const range = useMemo(
    () => resolveAnalyticsRange(preset, customStart || undefined, customEnd || undefined, timeZone),
    [preset, customStart, customEnd, timeZone]
  );
  // Memoize the effective window (incl. the invalid-custom fallback) so the
  // query keys and aggregation stay stable across renders — a fresh object
  // every render would retrigger all six queries in a loop.
  const resolved = useMemo(
    () => range ?? resolveAnalyticsRange('last_3_months', undefined, undefined, timeZone)!,
    [range, timeZone]
  );
  const windowKey = `${resolved.prevStart.toISOString()}|${resolved.start.toISOString()}|${resolved.end.toISOString()}`;

  const invoices = useQuery({
    queryKey: analyticsKeys.range(`${windowKey}:invoices`),
    queryFn: () => fetchAnalyticsInvoices(resolved),
    staleTime: 30 * 1000,
  });
  const expenses = useQuery({
    queryKey: analyticsKeys.range(`${windowKey}:expenses`),
    queryFn: () => fetchAnalyticsExpenses(resolved),
    staleTime: 30 * 1000,
  });
  const timeEntries = useQuery({
    queryKey: analyticsKeys.range(`${windowKey}:time`),
    queryFn: () => fetchAnalyticsTimeEntries(resolved),
    staleTime: 30 * 1000,
  });
  const tasks = useQuery({
    queryKey: analyticsKeys.tasks,
    queryFn: fetchAnalyticsTasks,
    staleTime: 60 * 1000,
  });
  const projects = useQuery({
    queryKey: analyticsKeys.projects,
    queryFn: fetchAnalyticsProjects,
    staleTime: 60 * 1000,
  });
  const outstanding = useQuery({
    queryKey: analyticsKeys.outstanding,
    queryFn: fetchAnalyticsOutstanding,
    staleTime: 30 * 1000,
  });

  const queries = [invoices, expenses, timeEntries, tasks, projects, outstanding];
  const isLoading = queries.some((q) => q.isLoading);
  const isError = queries.some((q) => q.isError);
  const error = queries.find((q) => q.error)?.error as Error | undefined;

  const data = useMemo(() => {
    if (isLoading || isError) return undefined;
    return buildAnalyticsData(
      {
        invoices: invoices.data ?? [],
        expenses: expenses.data ?? [],
        timeEntries: timeEntries.data ?? [],
        tasks: tasks.data ?? [],
        projects: projects.data ?? [],
        outstanding: outstanding.data ?? [],
      },
      resolved,
      timeZone
    );
    // All six .data references are in the deps so a background refetch
    // (which flips the data refs without changing isLoading) recomputes.
  }, [
    isLoading,
    isError,
    timeZone,
    resolved,
    invoices.data,
    expenses.data,
    timeEntries.data,
    tasks.data,
    projects.data,
    outstanding.data,
  ]);

  return {
    data,
    rangeLabel: resolved.label,
    currency,
    timeZone,
    isLoading,
    isError,
    error: error ?? null,
    refetchAll: () => {
      for (const q of queries) void q.refetch();
    },
  };
}
