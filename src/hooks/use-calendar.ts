'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  fetchCalendarEvents,
  fetchCalendarEvent,
  createCalendarEventRecord,
  updateCalendarEventRecord,
  deleteCalendarEventRecord,
  fetchCalendarDeadlines,
  syncRecurringEvents,
  fetchCalendarEventActivities,
} from '@/queries/calendar';
import type { CalendarEvent } from '@/types/database';
import type { CalendarEventFormData } from '@/validations/calendar';

// Query keys
export const calendarKeys = {
  all: ['calendar-events'] as const,
  list: () => [...calendarKeys.all, 'list'] as const,
  range: (start: string, end: string) => [...calendarKeys.list(), start, end] as const,
  detail: (id: string) => [...calendarKeys.all, 'detail', id] as const,
  deadlines: ['calendar-deadlines'] as const,
  activities: (id: string) => [...calendarKeys.all, 'activities', id] as const,
};

// ---------------- Events ----------------

export function useCalendarEvents(start: string, end: string) {
  return useQuery({
    queryKey: calendarKeys.range(start, end),
    queryFn: () => fetchCalendarEvents(start, end),
    enabled: !!start && !!end,
    staleTime: 30 * 1000,
  });
}

export function useCalendarEvent(id: string | null) {
  return useQuery({
    queryKey: calendarKeys.detail(id ?? ''),
    queryFn: () => fetchCalendarEvent(id as string),
    enabled: !!id,
    staleTime: 30 * 1000,
  });
}

export function useCreateCalendarEvent() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CalendarEventFormData) => createCalendarEventRecord(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: calendarKeys.all });
    },
  });
}

export function useUpdateCalendarEvent() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: CalendarEventFormData }) =>
      updateCalendarEventRecord(id, data),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: calendarKeys.detail(variables.id) });
      queryClient.invalidateQueries({ queryKey: calendarKeys.all });
    },
  });
}

export function useDeleteCalendarEvent() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (event: CalendarEvent) => deleteCalendarEventRecord(event),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: calendarKeys.all });
    },
  });
}

// ---------------- Deadlines overlay ----------------

export function useCalendarDeadlines() {
  return useQuery({
    queryKey: calendarKeys.deadlines,
    queryFn: fetchCalendarDeadlines,
    staleTime: 60 * 1000,
  });
}

// ---------------- Recurrence sync ----------------

export function useSyncRecurringEvents() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: syncRecurringEvents,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: calendarKeys.all });
    },
  });
}

// ---------------- Activity ----------------

export function useCalendarEventActivities(eventId: string | null) {
  return useQuery({
    queryKey: calendarKeys.activities(eventId ?? ''),
    queryFn: () => fetchCalendarEventActivities(eventId as string),
    enabled: !!eventId,
    staleTime: 30 * 1000,
  });
}
