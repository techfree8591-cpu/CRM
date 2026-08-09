import { z } from 'zod';

export const calendarEventSchema = z
  .object({
    title: z.string().min(1, 'Event title is required').max(200),
    description: z.string().max(2000).optional().or(z.literal('')),
    event_type: z.enum(['meeting', 'deadline', 'deep_work', 'reminder', 'other']),
    project_id: z.string().optional().or(z.literal('')),
    task_id: z.string().optional().or(z.literal('')),
    milestone_id: z.string().optional().or(z.literal('')),
    start_time: z
      .string()
      .min(1, 'Start time is required')
      .refine((v) => !isNaN(new Date(v).getTime()), 'Enter a valid start time'),
    end_time: z.string().optional().or(z.literal('')),
    all_day: z.boolean(),
    location: z.string().max(300).optional().or(z.literal('')),
    is_recurring: z.boolean(),
    recurring_interval: z.string().optional().or(z.literal('')),
    recurring_end_date: z.string().optional().or(z.literal('')),
  })
  // End time must be after start time when both are provided.
  .superRefine((val, ctx) => {
    if (val.all_day) return;
    if (!val.end_time) return;
    if (new Date(val.end_time) <= new Date(val.start_time)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['end_time'],
        message: 'End time must be after start time',
      });
    }
  });

export type CalendarEventFormData = z.infer<typeof calendarEventSchema>;

export const calendarEventSearchSchema = z.object({
  query: z.string().optional(),
  event_type: z.enum(['all', 'meeting', 'deadline', 'deep_work', 'reminder', 'other']),
});

export type CalendarEventSearchParams = z.infer<typeof calendarEventSearchSchema>;
