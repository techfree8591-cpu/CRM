import { z } from 'zod';

// ============================================================
// ANALYTICS VALIDATION SCHEMAS
//
// Date-range presets + custom range validation. The actual
// instant math happens in lib/analytics-date-range.ts using the
// user's profile timezone; these schemas only constrain the
// UI state shape and validate the custom range inputs.
// ============================================================

export const analyticsPresetSchema = z.enum([
  'today',
  'this_week',
  'this_month',
  'last_month',
  'last_3_months',
  'last_6_months',
  'this_year',
  'custom',
]);

export type AnalyticsPreset = z.infer<typeof analyticsPresetSchema>;

/** Display labels for the preset chips. */
export const ANALYTICS_PRESET_LABELS: Record<AnalyticsPreset, string> = {
  today: 'Today',
  this_week: 'This Week',
  this_month: 'This Month',
  last_month: 'Last Month',
  last_3_months: 'Last 3 Months',
  last_6_months: 'Last 6 Months',
  this_year: 'This Year',
  custom: 'Custom',
};

export const analyticsPresetOrder: AnalyticsPreset[] = [
  'today',
  'this_week',
  'this_month',
  'last_month',
  'last_3_months',
  'last_6_months',
  'this_year',
  'custom',
];

/** Custom-range inputs: two 'yyyy-MM-dd' wall-clock dates. */
export const customRangeSchema = z
  .object({
    customStart: z.string().optional(),
    customEnd: z.string().optional(),
  })
  .refine(
    (data) =>
      !data.customStart ||
      !data.customEnd ||
      data.customStart === '' ||
      data.customEnd === '' ||
      data.customStart <= data.customEnd,
    {
      message: 'Start date must be on or before the end date',
      path: ['customEnd'],
    }
  );

export type CustomRangeInput = z.infer<typeof customRangeSchema>;

/** Validate a 'yyyy-MM-dd' input string (empty allowed for unset fields). */
export function isValidDateKey(value: string | undefined): boolean {
  if (!value) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}
