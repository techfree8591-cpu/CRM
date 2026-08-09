'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  fetchTasks,
  fetchTask,
  createTaskRecord,
  updateTaskRecord,
  deleteTaskRecord,
  updateTaskStatus,
  updateTaskPriority,
  fetchTaskSubtasks,
  createSubtask,
  toggleSubtask,
  deleteSubtask,
  fetchTaskActivities,
  fetchTaskTimeEntries,
} from '@/queries/tasks';
import type { Task, Subtask } from '@/types/database';
import type { TaskFormData } from '@/validations/task';
import { dashboardKeys } from '@/hooks/use-dashboard';
import { calendarKeys } from '@/hooks/use-calendar';

// Query keys
export const taskKeys = {
  all: ['tasks'] as const,
  lists: () => [...taskKeys.all, 'list'] as const,
  list: (filters: Record<string, unknown>) => [...taskKeys.lists(), filters] as const,
  details: () => [...taskKeys.all, 'detail'] as const,
  detail: (id: string) => [...taskKeys.details(), id] as const,
  subtasks: (id: string) => [...taskKeys.detail(id), 'subtasks'] as const,
  activities: (id: string) => [...taskKeys.detail(id), 'activities'] as const,
  timeEntries: (id: string) => [...taskKeys.detail(id), 'time-entries'] as const,
};

// ---------------- Tasks ----------------

export function useTasks() {
  return useQuery({
    queryKey: taskKeys.lists(),
    queryFn: fetchTasks,
    staleTime: 30 * 1000,
  });
}

export function useTask(id: string | null) {
  return useQuery({
    queryKey: taskKeys.detail(id ?? ''),
    queryFn: () => fetchTask(id as string),
    enabled: !!id,
    staleTime: 30 * 1000,
  });
}

export function useCreateTask() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: TaskFormData) => createTaskRecord(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: taskKeys.lists() });
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
      queryClient.invalidateQueries({ queryKey: calendarKeys.deadlines });
    },
  });
}

export function useUpdateTask() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: TaskFormData }) =>
      updateTaskRecord(id, data),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: taskKeys.detail(variables.id) });
      queryClient.invalidateQueries({ queryKey: taskKeys.lists() });
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
      queryClient.invalidateQueries({ queryKey: calendarKeys.deadlines });
    },
  });
}

export function useDeleteTask() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (task: Task) => deleteTaskRecord(task),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: taskKeys.lists() });
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
      queryClient.invalidateQueries({ queryKey: calendarKeys.deadlines });
    },
  });
}

export function useUpdateTaskStatus() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: Task['status'] }) =>
      updateTaskStatus(id, status),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: taskKeys.detail(variables.id) });
      queryClient.invalidateQueries({ queryKey: taskKeys.lists() });
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
      queryClient.invalidateQueries({ queryKey: calendarKeys.deadlines });
    },
  });
}

export function useUpdateTaskPriority() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, priority }: { id: string; priority: Task['priority'] }) =>
      updateTaskPriority(id, priority),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: taskKeys.detail(variables.id) });
      queryClient.invalidateQueries({ queryKey: taskKeys.lists() });
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}

// ---------------- Subtasks ----------------

export function useTaskSubtasks(taskId: string | null) {
  return useQuery({
    queryKey: taskKeys.subtasks(taskId ?? ''),
    queryFn: () => fetchTaskSubtasks(taskId as string),
    enabled: !!taskId,
    staleTime: 30 * 1000,
  });
}

export function useCreateSubtask(taskId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (title: string) => createSubtask(taskId, title),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: taskKeys.subtasks(taskId) });
      queryClient.invalidateQueries({ queryKey: taskKeys.detail(taskId) });
      queryClient.invalidateQueries({ queryKey: taskKeys.lists() });
      queryClient.invalidateQueries({ queryKey: taskKeys.activities(taskId) });
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}

export function useToggleSubtask(taskId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (subtask: Subtask) => toggleSubtask(subtask),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: taskKeys.subtasks(taskId) });
      queryClient.invalidateQueries({ queryKey: taskKeys.detail(taskId) });
      queryClient.invalidateQueries({ queryKey: taskKeys.lists() });
      queryClient.invalidateQueries({ queryKey: taskKeys.activities(taskId) });
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}

export function useDeleteSubtask(taskId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (subtask: Subtask) => deleteSubtask(subtask),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: taskKeys.subtasks(taskId) });
      queryClient.invalidateQueries({ queryKey: taskKeys.detail(taskId) });
      queryClient.invalidateQueries({ queryKey: taskKeys.lists() });
      queryClient.invalidateQueries({ queryKey: taskKeys.activities(taskId) });
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}

// ---------------- Activity & time ----------------

export function useTaskActivities(taskId: string | null) {
  return useQuery({
    queryKey: taskKeys.activities(taskId ?? ''),
    queryFn: () => fetchTaskActivities(taskId as string),
    enabled: !!taskId,
    staleTime: 30 * 1000,
  });
}

export function useTaskTimeEntries(taskId: string | null) {
  return useQuery({
    queryKey: taskKeys.timeEntries(taskId ?? ''),
    queryFn: () => fetchTaskTimeEntries(taskId as string),
    enabled: !!taskId,
    staleTime: 60 * 1000,
  });
}
