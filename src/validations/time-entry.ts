import { z } from 'zod';

// ============================================================
// TIME TRACKER VALIDATIONS
// ============================================================

/** Inputs for starting/stopping the live timer. */
export const timerStartSchema = z.object({
  project_id: z.string().optional().or(z.literal('')),
  task_id: z.string().optional().or(z.literal('')),
  description: z.string().max(500).optional().or(z.literal('')),
  is_billable: z.boolean(),
  hourly_rate: z.string().optional().or(z.literal('')),
});

export type TimerStartFormData = z.infer<typeof timerStartSchema>;

/** Manual time entry (date + start time + duration). */
export const timeEntrySchema = z
  .object({
    description: z.string().max(500).optional().or(z.literal('')),
    project_id: z.string().optional().or(z.literal('')),
    task_id: z.string().optional().or(z.literal('')),
    date: z.string().min(1, 'Date is required'),
    start_time: z.string().min(1, 'Start time is required'),
    duration_minutes: z.coerce
      .number({ invalid_type_error: 'Duration must be a number' })
      .int('Duration must be whole minutes')
      .min(1, 'Duration must be at least 1 minute')
      .max(1440, 'Duration cannot exceed 24 hours'),
    is_billable: z.boolean(),
    hourly_rate: z.string().optional().or(z.literal('')),
  })
  .superRefine((val, ctx) => {
    // A task implies its project, so task without project is allowed;
    // but a task must be a valid UUID shape when present.
    if (val.task_id && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val.task_id)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['task_id'],
        message: 'Invalid task selection',
      });
    }
  });

export type TimeEntryFormData = z.infer<typeof timeEntrySchema>;

export const timeEntrySearchSchema = z.object({
  query: z.string().optional(),
  project_id: z.string().optional(),
});

export type TimeEntrySearchParams = z.infer<typeof timeEntrySearchSchema>;
