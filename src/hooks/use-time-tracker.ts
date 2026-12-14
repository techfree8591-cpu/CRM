'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { subDays } from 'date-fns';
import { startOfDayInTimeZone } from '@/lib/timezone';
import {
  createTimeEntry,
  deleteTimeEntry,
  discardTimer,
  fetchActiveTimer,
  fetchRecentTimeActivity,
  fetchTimeEntries,
  fetchTimeEntryActivities,
  fetchTimeTotals,
  startTimer,
  stopTimer,
  updateTimeEntry,
} from '@/queries/time-tracker';
import type { TimeEntry, TimeEntryWithRelations } from '@/types/database';
import type {
  TimeEntryFormData,
  TimeEntrySearchParams,
  TimerStartFormData,
} from '@/validations/time-entry';
import { dashboardKeys } from '@/hooks/use-dashboard';
import { projectDetailKeys } from '@/hooks/use-project-detail';
import { taskKeys } from '@/hooks/use-tasks';

// ============================================================
// QUERY KEYS
// ============================================================

export const timeTrackerKeys = {
  all: ['time-tracker'] as const,
  active: ['time-tracker', 'active'] as const,
  entries: (params: TimeEntrySearchParams & { range: [string, string] }) =>
    ['time-tracker', 'entries', params] as const,
  totals: (timeZone: string) => ['time-tracker', 'totals', timeZone] as const,
  activities: (entryId: string) => ['time-tracker', 'activities', entryId] as const,
  recentActivity: ['time-tracker', 'recent-activity'] as const,
};

// ============================================================
// QUERIES
// ============================================================

export function useActiveTimer() {
  return useQuery({
    queryKey: timeTrackerKeys.active,
    queryFn: fetchActiveTimer,
    staleTime: 15 * 1000,
    refetchInterval: 30 * 1000,
  });
}

export function useTimeEntries(range: { start: string; end: string }, params: TimeEntrySearchParams) {
  return useQuery({
    queryKey: timeTrackerKeys.entries({ ...params, range: [range.start, range.end] }),
    queryFn: () => fetchTimeEntries({ ...params, start: range.start, end: range.end }),
    staleTime: 15 * 1000,
  });
}

export function useTimeTotals(timeZone: string) {
  return useQuery({
    queryKey: timeTrackerKeys.totals(timeZone),
    queryFn: () => fetchTimeTotals(timeZone),
    staleTime: 15 * 1000,
  });
}

/** Recent entries (last 90 days) — source for the breakdown and list. */
export function useRecentEntries(params: TimeEntrySearchParams, timeZone: string) {
  const end = startOfDayInTimeZone(new Date(), timeZone);
  const start = subDays(end, 90);
  return useTimeEntries(
    { start: start.toISOString(), end: end.toISOString() },
    params
  );
}

export function useTimeEntryActivities(entryId: string | null) {
  return useQuery({
    queryKey: timeTrackerKeys.activities(entryId ?? ''),
    queryFn: () => fetchTimeEntryActivities(entryId as string),
    enabled: !!entryId,
    staleTime: 30 * 1000,
  });
}

export function useRecentTimeActivity() {
  return useQuery({
    queryKey: timeTrackerKeys.recentActivity,
    queryFn: () => fetchRecentTimeActivity(10),
    staleTime: 30 * 1000,
  });
}

// ============================================================
// MUTATIONS — with cross-module invalidation so the dashboard,
// project detail, and task detail stay in sync with the tracker.
// ============================================================

function invalidateTimeTracker(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: ['time-tracker'] });
  queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
  // Billable hours feed the Finance "unbilled time" queue.
  queryClient.invalidateQueries({ queryKey: ['finance', 'unbilled-time'] });
}

function invalidateLinked(queryClient: ReturnType<typeof useQueryClient>, entry: TimeEntry | null | undefined) {
  if (entry?.project_id) {
    queryClient.invalidateQueries({ queryKey: projectDetailKeys.timeEntries(entry.project_id) });
  }
  if (entry?.task_id) {
    queryClient.invalidateQueries({ queryKey: taskKeys.timeEntries(entry.task_id) });
  }
}

export function useStartTimer() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: TimerStartFormData) => startTimer(input),
    onSuccess: (entry) => {
      invalidateTimeTracker(queryClient);
      invalidateLinked(queryClient, entry);
    },
  });
}

export function useStopTimer() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (entry: TimeEntryWithRelations | TimeEntry) => stopTimer(entry),
    onSuccess: (entry) => {
      invalidateTimeTracker(queryClient);
      invalidateLinked(queryClient, entry);
    },
  });
}

export function useDiscardTimer() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (entry: TimeEntryWithRelations | TimeEntry) => discardTimer(entry),
    onSuccess: (_, entry) => {
      invalidateTimeTracker(queryClient);
      invalidateLinked(queryClient, entry);
    },
  });
}

export function useCreateTimeEntry(timeZone: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: TimeEntryFormData) => createTimeEntry(input, timeZone),
    onSuccess: (entry) => {
      invalidateTimeTracker(queryClient);
      invalidateLinked(queryClient, entry);
    },
  });
}

export function useUpdateTimeEntry(timeZone: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: TimeEntryFormData }) =>
      updateTimeEntry(id, data, timeZone),
    onSuccess: (entry) => {
      invalidateTimeTracker(queryClient);
      invalidateLinked(queryClient, entry);
    },
  });
}

export function useDeleteTimeEntry() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (entry: TimeEntry) => deleteTimeEntry(entry),
    onSuccess: (_, entry) => {
      invalidateTimeTracker(queryClient);
      invalidateLinked(queryClient, entry);
    },
  });
}
