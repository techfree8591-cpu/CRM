import { z } from 'zod';

// ============================================================
// TASKS
// ============================================================

export const taskFormSchema = z.object({
  title: z.string().min(1, 'Task title is required').max(200),
  description: z.string().max(2000).optional().or(z.literal('')),
  project_id: z.string().optional().or(z.literal('')),
  milestone_id: z.string().optional().or(z.literal('')),
  status: z.enum(['todo', 'in_progress', 'review', 'done', 'cancelled']),
  priority: z.enum(['low', 'medium', 'high', 'urgent']),
  due_date: z.string().optional().or(z.literal('')),
  labels: z.string().max(500).optional().or(z.literal('')), // comma-separated
  is_recurring: z.boolean(),
  recurring_interval: z.string().optional().or(z.literal('')),
  estimated_minutes: z.string().optional().or(z.literal('')), // stored as number in DB
});

export type TaskFormData = z.infer<typeof taskFormSchema>;

export const taskSearchSchema = z.object({
  query: z.string().optional(),
  status: z.enum(['all', 'todo', 'in_progress', 'review', 'done', 'cancelled']),
  priority: z.enum(['all', 'low', 'medium', 'high', 'urgent']),
  project_id: z.string().optional(),
  sort: z.enum(['title', 'status', 'priority', 'due_date', 'created_at']),
  order: z.enum(['asc', 'desc']),
});

export type TaskSearchParams = z.infer<typeof taskSearchSchema>;

// ============================================================
// SUBTASKS
// ============================================================

export const subtaskSchema = z.object({
  title: z.string().min(1, 'Subtask title is required').max(200),
});

export type SubtaskFormData = z.infer<typeof subtaskSchema>;
