import { z } from 'zod';

export const projectFormSchema = z.object({
  name: z.string().min(1, 'Project name is required').max(100),
  description: z.string().max(2000).optional().or(z.literal('')),
  client_id: z.string().optional().or(z.literal('')),
  status: z.enum(['not_started', 'planning', 'in_progress', 'review', 'completed', 'cancelled']),
  priority: z.enum(['low', 'medium', 'high', 'urgent']),
  budget: z.string().optional().or(z.literal('')),
  hourly_rate: z.string().optional().or(z.literal('')),
  start_date: z.string().optional().or(z.literal('')),
  deadline: z.string().optional().or(z.literal('')),
  progress: z.number().min(0).max(100).default(0),
});

export type ProjectFormData = z.infer<typeof projectFormSchema>;

export const projectSearchSchema = z.object({
  query: z.string().optional(),
  status: z.enum(['all', 'not_started', 'planning', 'in_progress', 'review', 'completed', 'cancelled']),
  priority: z.enum(['all', 'low', 'medium', 'high', 'urgent']),
  client_id: z.string().optional(),
  sort: z.enum(['name', 'status', 'priority', 'deadline', 'created_at', 'progress']),
  order: z.enum(['asc', 'desc']),
});

export type ProjectSearchParams = z.infer<typeof projectSearchSchema>;

// ============================================================
// MILESTONES
// ============================================================

export const milestoneSchema = z.object({
  name: z.string().min(1, 'Milestone name is required').max(200),
  description: z.string().max(2000).optional().or(z.literal('')),
  due_date: z.string().optional().or(z.literal('')),
  status: z.enum(['pending', 'in_progress', 'completed']),
});

export type MilestoneFormData = z.infer<typeof milestoneSchema>;

// ============================================================
// PROJECT COMMENTS
// ============================================================

export const projectCommentSchema = z.object({
  content: z.string().min(1, 'Comment is required').max(2000),
});

export type ProjectCommentFormData = z.infer<typeof projectCommentSchema>;

// ============================================================
// PROJECT DEPENDENCIES
// ============================================================

export const projectDependencySchema = z.object({
  depends_on_project_id: z.string().min(1, 'Select a project'),
});

export type ProjectDependencyFormData = z.infer<typeof projectDependencySchema>;
